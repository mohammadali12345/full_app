import { Router, type Response } from "express";
import { sf } from "../lib/shopify";
import { validateBody } from "../middleware/validateBody";
import { collectionFiltersBody, shopifyCartSummaryBody, shopifyCheckoutBody } from "../validation/bodies";
import { CART_SUMMARY_FIELDS, summarizeShopifyCart } from "../lib/cartSummary";
import { devInfo, safeError } from "../lib/runtimeGuard";
import { COMPACT_LISTING_VARIANT_FIELDS, LISTING_VARIANT_FIELDS, summarizeAvailability } from "../lib/productAvailability";
import { TtlCache } from "../lib/ttlCache";
import { prisma } from "../lib/prisma";
import {
  CART_ATTR_APP_USER_EMAIL,
  CART_ATTR_SOURCE,
  FACE_SHINE_APP_SOURCE,
} from "../lib/appUsers";

const SHOPIFY_DOMAIN = process.env.SHOPIFY_STORE_DOMAIN!;
const API_VERSION = process.env.SHOPIFY_API_VERSION || "2023-10";
const ADMIN_TOKEN = process.env.SHOPIFY_ADMIN_TOKEN || "";
const ADMIN_API_URL = `https://${SHOPIFY_DOMAIN}/admin/api/${API_VERSION}`;

const r = Router();

/** /shopify/categories walks every collection with up to 10 variants per product; cache it briefly
 * (stock changes show within 2 minutes). */
const categoriesCache = new TtlCache<unknown[]>(2 * 60 * 1000, 20);

/** Identical bag summaries within 30 s reuse the result instead of creating another Shopify cart. */
const cartSummaryCache = new TtlCache<unknown>(30 * 1000, 500);

const upstreamFail = (res: Response, e: any) =>
  res.status(502).json({ message: "Shopify upstream failed", error: String(e) });

function parseMoneyAmount(amount: string | number | null | undefined): number {
  const n = typeof amount === "number" ? amount : parseFloat(String(amount ?? ""));
  return Number.isFinite(n) ? n : 0;
}

function formatMoney(
  amount: string | number | null | undefined,
  currencyCode = "USD"
): string {
  const n = parseMoneyAmount(amount);
  return currencyCode === "USD" ? `$${n.toFixed(2)}` : `${n.toFixed(2)} ${currencyCode}`;
}

/** Sale fields from a single Shopify variant (price + compareAtPrice on same variant). */
function pricingFromVariantNode(
  vNode: {
    price?: { amount?: string; currencyCode?: string };
    compareAtPrice?: { amount?: string; currencyCode?: string } | null;
  } | null
  | undefined
) {
  const amount = vNode?.price?.amount ?? "0.00";
  const currencyCode = vNode?.price?.currencyCode ?? "USD";
  const priceNum = parseMoneyAmount(amount);
  const compareRaw = vNode?.compareAtPrice?.amount;
  const compareNum = compareRaw != null ? parseMoneyAmount(compareRaw) : NaN;
  const hasCompare =
    compareRaw != null && Number.isFinite(compareNum) && compareNum > priceNum;
  return {
    priceAmount: amount,
    currencyCode,
    compareAtPriceAmount: hasCompare ? compareRaw : null,
    price: formatMoney(amount, currencyCode),
    compareAtPrice: hasCompare ? formatMoney(compareRaw, currencyCode) : null,
  };
}

function mapVariantNode(vNode: any, withTitle = true) {
  if (!vNode?.id) return null;
  const pricing = pricingFromVariantNode(vNode);
  return {
    id: vNode.id,
    ...(withTitle ? { title: vNode.title || "Default Title" } : {}),
    availableForSale: vNode.availableForSale,
    price: { amount: pricing.priceAmount, currencyCode: pricing.currencyCode },
    compareAtPrice: pricing.compareAtPriceAmount
      ? { amount: pricing.compareAtPriceAmount, currencyCode: pricing.currencyCode }
      : null,
  };
}

/**
 * Availability, price and quick-add variant for a product card (see lib/productAvailability.ts):
 * a product is available when ANY variant can be bought; price and variantId come from the cheapest
 * purchasable variant. Field names are unchanged for the published app; the last three are additive.
 */
function listingFieldsFromNode(node: any) {
  const summary = summarizeAvailability(node ?? {});
  const pricing = pricingFromVariantNode(summary.priceVariant as any);
  return {
    price: pricing.price,
    compareAtPrice: pricing.compareAtPrice,
    priceAmount: pricing.priceAmount,
    compareAtPriceAmount: pricing.compareAtPriceAmount,
    currencyCode: pricing.currencyCode,
    availableForSale: summary.availableForSale,
    variantId: summary.defaultVariant?.id ?? null,
    priceVaries: summary.priceVaries,
    variantCount: summary.variantCount,
    availableVariantCount: summary.availableVariantCount,
  };
}

/** Same items, with the given id first. Published app builds read variants[0] in some screens. */
function defaultFirst<T>(items: T[], idOf: (t: T) => string | null | undefined, firstId: string | null): T[] {
  if (!firstId) return items;
  const i = items.findIndex((t) => idOf(t) === firstId);
  if (i <= 0) return items;
  return [items[i]!, ...items.slice(0, i), ...items.slice(i + 1)];
}

/** Raw Storefront product node passed through to the app: purchasable default variant first. */
function withDefaultVariantFirst(node: any) {
  const edges = node?.variants?.edges;
  if (!Array.isArray(edges)) return node;
  const summary = summarizeAvailability(node);
  const ordered = defaultFirst(edges, (e: any) => e?.node?.id, summary.defaultVariant?.id ?? null);
  return { ...node, variants: { ...node.variants, edges: ordered } };
}

const PRODUCT_LIST_NODE_FIELDS = `
          id
          title
          description
          productType
          tags
          availableForSale
          images(first: 1) { edges { node { url } } }
          ${LISTING_VARIANT_FIELDS}
`;

/** Raw `products.edges` response with each product's purchasable default variant first. */
function orderRawProductEdges(json: any) {
  const edges = json?.products?.edges;
  if (!Array.isArray(edges)) return json;
  return {
    ...json,
    products: { ...json.products, edges: edges.map((e: any) => ({ ...e, node: withDefaultVariantFirst(e?.node) })) },
  };
}

r.get("/products", async (req, res) => {
  const productTypeRaw =
    typeof req.query.productType === "string" ? req.query.productType.trim() : "";
  const limitParsed = parseInt(String(req.query.limit ?? ""), 10);
  const first = Number.isFinite(limitParsed)
    ? Math.min(50, Math.max(1, limitParsed))
    : productTypeRaw
      ? 24
      : 20;

  try {
    if (productTypeRaw) {
      const q = `query ($search: String!, $first: Int!) {
        products(first: $first, query: $search) {
          edges {
            node {
${PRODUCT_LIST_NODE_FIELDS}
            }
          }
        }
      }`;
      const escaped = productTypeRaw.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
      const search = `product_type:"${escaped}"`;
      const json = await sf<any>(q, { search, first });
      return res.json(orderRawProductEdges(json));
    }

    const q = `query ($first: Int!) {
      products(first: $first) {
        edges {
          node {
${PRODUCT_LIST_NODE_FIELDS}
          }
        }
      }
    }`;
    const json = await sf<any>(q, { first });
    return res.json(orderRawProductEdges(json));
  } catch (e) {
    return upstreamFail(res, e);
  }
});

r.get("/search", async (req, res) => {
  const query = req.query.q as string;
  if (!query) {
    return res.status(400).json({ message: "Search query is required" });
  }

  const searchQuery = `query SearchProducts($query: String!) {
    products(first: 20, query: $query) {
      edges {
        node {
          id
          title
          description
          availableForSale
          images(first: 1) {
            edges {
              node {
                url
              }
            }
          }
          priceRange {
            minVariantPrice {
              amount
              currencyCode
            }
          }
          ${LISTING_VARIANT_FIELDS}
        }
      }
    }
  }`;

  try {
    const json = await sf<any>(searchQuery, { query });
    const products = json.products.edges.map((edge: any) => {
      const variantEdges = edge.node.variants?.edges ?? [];
      const variants = variantEdges
        .map((variantEdge: any) => mapVariantNode(variantEdge?.node))
        .filter(Boolean);
      const listing = listingFieldsFromNode(edge.node);

      return {
        id: edge.node.id,
        title: edge.node.title,
        description: edge.node.description,
        ...listing,
        image:
          edge.node.images?.edges?.[0]?.node?.url ||
          "https://via.placeholder.com/300",
        variants: defaultFirst(variants, (v: any) => v?.id, listing.variantId),
      };
    });
    return res.json(products);
  } catch (e) {
    return upstreamFail(res, e);
  }
});

function normalizeProductIdParam(raw: string) {
  let productId = decodeURIComponent(raw);
  if (!productId.startsWith("gid://")) {
    productId = `gid://shopify/Product/${productId}`;
  }
  return productId;
}

r.get("/products/:id/recommendations", async (req, res) => {
  const productId = normalizeProductIdParam(req.params.id);
  const q = `query ($productId: ID!) {
    productRecommendations(productId: $productId) {
      id
      title
      productType
      tags
      availableForSale
      images(first: 1) { edges { node { url } } }
      ${LISTING_VARIANT_FIELDS}
    }
  }`;
  try {
    const json = await sf<any>(q, { productId });
    const list = (json.productRecommendations ?? []).map(withDefaultVariantFirst);
    return res.json({ products: list });
  } catch (e) {
    return upstreamFail(res, e);
  }
});

r.get("/products/:id", async (req, res) => {
  const productId = normalizeProductIdParam(req.params.id);

  const q = `query ($id: ID!) {
    product(id: $id) {
      id
      title
      description
      productType
      tags
      images(first: 10) { edges { node { url } } }
      variants(first: 25) { edges { node { id title price { amount currencyCode } compareAtPrice { amount currencyCode } availableForSale selectedOptions { name value } } } }
      priceRange {
        minVariantPrice {
          amount
          currencyCode
        }
        maxVariantPrice {
          amount
          currencyCode
        }
      }
      options {
        id
        name
        values
      }
      collections(first: 20) {
        edges {
          node {
            id
            handle
            title
          }
        }
      }
    }
  }`;
  try {
    const json = await sf<any>(q, { id: productId });
    return res.json(json);
  } catch (e) {
    return upstreamFail(res, e);
  }
});

r.get("/banners", async (_req, res) => {
  try {
    if (!ADMIN_TOKEN) {
      return res.status(500).json({ message: "Missing SHOPIFY_ADMIN_TOKEN" });
    }

    // Try to get banner files from theme assets first
    try {
      // First try to get all files to see what's available
      const r2 = await fetch(`${ADMIN_API_URL}/files.json?fields=id,filename,url,content_type,alt&limit=100`, {
        headers: {
          "Content-Type": "application/json",
          "X-Shopify-Access-Token": ADMIN_TOKEN,
        },
      });
      const text = await r2.text();
      let json: any = null;
      try { json = text ? JSON.parse(text) : {}; } catch { json = text; }

      if (r2.ok && Array.isArray(json?.files) && json.files.length > 0) {
        // Found files in store (logging removed for performance)

        // Filter for banner images specifically
        const bannerFiles = json.files.filter((file: any) => {
          const filename = file.filename?.toLowerCase() || '';
          const contentType = file.content_type || '';
          return (
            contentType.startsWith('image/') &&
            (filename.includes('banner') ||
              filename.includes('hero') ||
              filename.includes('promo') ||
              filename.includes('slide') ||
              filename.includes('carousel') ||
              filename.includes('ksecret') ||
              filename.includes('celimax') ||
              filename.includes('faceshine') ||
              filename.includes('homepage') ||
              filename.includes('main') ||
              filename.includes('featured'))
          );
        });

        if (bannerFiles.length > 0) {
          return res.json(bannerFiles);
        }
      }
    } catch (fileError) {
      // Files API failed, will use fallback banners
    }

    // Fallback: Use known banner URLs (log only once, not on every request)
    // Note: Consider uploading banner images to your store for better customization

    const fallbackBanners = [
      {
        id: "banner-ksecret",
        url: "https://cdn.shopify.com/s/files/1/0086/5271/8161/files/ksecret_korean_skincare_lebanon.png?v=1756120829",
        alt: "K-Secret Korean Skincare Lebanon",
        filename: "ksecret_korean_skincare_lebanon.png",
        content_type: "image/png"
      },
      {
        id: "banner-celimax",
        url: "https://faceshine.me/cdn/shop/files/celimax_Banner_prettieshk_1800x600_1350x450_6949ff4f-58ed-4154-84fe-81b7aa3ea36b.webp?v=1753127954&width=2000",
        alt: "Celimax Banner",
        filename: "celimax_Banner_prettieshk.webp",
        content_type: "image/webp"
      },
      {
        id: "banner-faceshine",
        url: "https://cdn.shopify.com/s/files/1/0086/5271/8161/files/Faceshine_Website_Banner_2023_900_x_650_px_1880_x_720_px_2.jpg?v=1728712007",
        alt: "FaceShine Website Banner",
        filename: "Faceshine_Website_Banner_2023.jpg",
        content_type: "image/jpeg"
      }
    ];

    // Fallback: Use collections with their first product image as banners
    const collectionsQuery = `query {
      collections(first: 5) {
        edges {
          node {
            id
            title
            description
            products(first: 1) {
              edges {
                node {
                  images(first: 1) {
                    edges {
                      node {
                        url
                        altText
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }`;

    const collectionsResult = await sf<any>(collectionsQuery);
    const collections = collectionsResult.collections.edges
      .filter((edge: any) => edge.node.products?.edges?.[0]?.node?.images?.edges?.[0]?.node?.url)
      .map((edge: any) => ({
        id: edge.node.id,
        url: edge.node.products.edges[0].node.images.edges[0].node.url,
        alt: edge.node.title,
        filename: `collection-${edge.node.title.toLowerCase().replace(/\s+/g, '-')}.jpg`,
        content_type: 'image/jpeg'
      }));

    // Return fallback banners (3 banners)
    return res.json(fallbackBanners);
  } catch (e) {
    return upstreamFail(res, e);
  }
});

r.get("/categories", async (req, res) => {
  const cacheKey = req.originalUrl;
  const cached = categoriesCache.get(cacheKey);
  if (cached) return res.json(cached);
  // Allow query param to control products per collection (default 3 for fast loading)
  const productsPerCollection = parseInt(req.query.products as string) || 3;
  // Fetch ALL collections to match store structure
  const collectionsLimit = parseInt(req.query.collections as string) || 250; // Get all collections
  // Inline bound (1–250): avoids unused GraphQL variables if document/variables drift on deploy
  const productsFirstInQuery = Math.min(
    250,
    Math.max(1, Number.isFinite(productsPerCollection) ? productsPerCollection : 3)
  );

  try {
    let allCollections: any[] = [];
    let hasNextPage = true;
    let cursor: string | null = null;

    // Base query structure ($productsFirst removed — literal is validated above)
    const baseQuery = `query ($collectionsFirst: Int!, $after: String) {
      collections(first: $collectionsFirst, after: $after, sortKey: TITLE) {
        edges {
          node {
            id
            title
            handle
            description
            image {
              url
              altText
            }
            products(first: ${productsFirstInQuery}) { 
              edges { 
                node { 
                  id 
                  title 
                  images(first: 1) {
                    edges {
                      node {
                        url
                        altText
                      }
                    }
                  }
                  priceRange {
                    minVariantPrice {
                      amount
                      currencyCode
                    }
                  }
                  availableForSale
                  ${COMPACT_LISTING_VARIANT_FIELDS}
                } 
              }
              pageInfo {
                hasNextPage
                endCursor
              }
            }
          }
        }
        pageInfo {
          hasNextPage
          endCursor
        }
      }
    }`;

    // Fetch all collections with pagination
    while (hasNextPage) {
      const variables: Record<string, unknown> = {
        collectionsFirst: 50,
        after: cursor,
      };

      const json = await sf<any>(baseQuery, variables);

      // Process each collection and count all products
      const processedCollections = await Promise.all(
        json.collections?.edges?.map(async (e: any) => {
          const collection = e.node;

          // Count all products in this collection with pagination
          let totalProductCount = 0;
          let productCursor: string | null = null;
          let hasMoreProducts = true;

          // First batch is already fetched
          const firstBatch = collection.products?.edges || [];
          totalProductCount += firstBatch.length;
          hasMoreProducts = collection.products?.pageInfo?.hasNextPage || false;
          productCursor = collection.products?.pageInfo?.endCursor || null;

          // Fetch remaining products if there are more
          while (hasMoreProducts && productCursor) {
            const productsQuery = `query ($collectionId: ID!, $after: String) {
              collection(id: $collectionId) {
                products(first: 250, after: $after) {
                  edges {
                    node {
                      id
                    }
                  }
                  pageInfo {
                    hasNextPage
                    endCursor
                  }
                }
              }
            }`;

            try {
              const productsData = await sf<any>(productsQuery, {
                collectionId: collection.id,
                after: productCursor
              });

              const products = productsData.collection?.products?.edges || [];
              totalProductCount += products.length;
              hasMoreProducts = productsData.collection?.products?.pageInfo?.hasNextPage || false;
              productCursor = productsData.collection?.products?.pageInfo?.endCursor || null;
            } catch (err) {
              safeError("[shopify/categories] collection products page failed", err);
              break;
            }
          }

          // Get sample products (first few for preview) — flat array for mobile (not GraphQL edges shape)
          const sampleProducts = firstBatch.slice(0, productsPerCollection).map((p: any) => {
            const listing = listingFieldsFromNode(p.node);
            return {
              id: p.node.id,
              title: p.node.title,
              image: p.node.images?.edges?.[0]?.node?.url || null,
              ...listing,
              variants: defaultFirst(
                (p.node.variants?.edges ?? []).map((ve: any) => mapVariantNode(ve.node)).filter(Boolean),
                (v: any) => v?.id,
                listing.variantId
              ),
            };
          });

          return {
            ...collection,
            products: sampleProducts,
            _totalProducts: totalProductCount
          };
        }) || []
      );

      allCollections = [...allCollections, ...processedCollections];

      hasNextPage = json.collections?.pageInfo?.hasNextPage ?? false;
      cursor = json.collections?.pageInfo?.endCursor ?? null;
    }

    devInfo("[shopify/categories] ok", { count: allCollections.length });
    categoriesCache.set(cacheKey, allCollections);
    return res.json(allCollections);
  } catch (e) {
    safeError("[shopify/categories] failed", e);
    return upstreamFail(res, e);
  }
});

r.get("/categories/:id/products", async (req, res) => {
  const categoryId = String(req.params.id);
  const gid = categoryId.startsWith("gid://")
    ? categoryId
    : `gid://shopify/Collection/${categoryId}`;

  const q = `query ($id: ID!) {
    collection(id: $id) {
      title
      products(first: 50) {
        edges {
          node {
            id
            title
            productType
            tags
            availableForSale
            priceRange { minVariantPrice { amount currencyCode } }
            images(first: 1) { edges { node { url } } }
            ${LISTING_VARIANT_FIELDS}
          }
        }
      }
    }
  }`;

  try {
    const json = await sf<any>(q, { id: gid });
    const collection = json?.collection;
    const edges = collection?.products?.edges ?? [];

    const items = edges.map((edge: any) => {
      const node = edge?.node ?? {};
      const variantEdges = node.variants?.edges ?? [];
      const variants = variantEdges
        .map((variantEdge: any) => mapVariantNode(variantEdge?.node))
        .filter(Boolean);

      const listing = listingFieldsFromNode(node);

      return {
        id: node.id,
        title: node.title,
        ...listing,
        image:
          node.images?.edges?.[0]?.node?.url ||
          "https://via.placeholder.com/300",
        category: collection?.title || node.productType || "Collection",
        tags: Array.isArray(node.tags)
          ? node.tags.map((t: string) => String(t).toLowerCase())
          : [],
        variants: defaultFirst(variants, (v: any) => v?.id, listing.variantId),
      };
    });

    return res.json(items);
  } catch (e) {
    return upstreamFail(res, e);
  }
});

r.get("/collections/all/products", async (req, res) => {
  // Support pagination: limit and after cursor
  const limit = Math.min(parseInt(req.query.limit as string) || 30, 50); // Default 30, max 50
  const after = req.query.after as string | undefined;

  const q = `query($first: Int!, $after: String) {
    products(first: $first, after: $after) {
      edges {
        node {
          id
          title
          productType
          tags
          images(first: 1) { edges { node { url } } }
          ${LISTING_VARIANT_FIELDS}
          availableForSale
        }
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }`;
  try {
    const json = await sf<any>(q, { first: limit, after: after || null });
    const edges = json?.products?.edges ?? [];
    const pageInfo = json?.products?.pageInfo;
    const items = edges.map((e: any) => {
      const node = e.node;
      const listing = listingFieldsFromNode(node);
      const variants =
        node.variants?.edges?.map((variantEdge: any) => mapVariantNode(variantEdge.node)).filter(Boolean) ??
        [];
      return {
        id: node.id,
        title: node.title,
        ...listing,
        image: node.images?.edges?.[0]?.node?.url || "https://via.placeholder.com/300",
        category: node.productType || "Featured",
        tags: (node.tags || []).map((t: string) => t.toLowerCase()),
        rating: Math.floor(Math.random() * 5) + 1,
        variants: defaultFirst(variants, (v: any) => v?.id, listing.variantId),
      };
    });
    return res.json({
      products: items,
      pageInfo: {
        hasNextPage: pageInfo?.hasNextPage || false,
        endCursor: pageInfo?.endCursor || null
      }
    });
  } catch (e) {
    safeError("[shopify/products] failed", e);
    return upstreamFail(res, e);
  }
});

r.get("/collections/:handle/products", async (req, res) => {
  const { handle } = req.params;
  const q = `query($handle: String!) {
    collectionByHandle(handle: $handle) {
      title
      products(first: 100) {
        edges {
          node {
            id
            title
            productType
            tags
            images(first: 1) { edges { node { url } } }
            ${LISTING_VARIANT_FIELDS}
            availableForSale
          }
        }
      }
    }
  }`;
  try {
    const json = await sf<any>(q, { handle });
    const collection = json?.collectionByHandle;
    const edges = collection?.products?.edges ?? [];
    const items = edges.map((e: any) => {
      const node = e.node;
      return {
        id: node.id,
        title: node.title,
        ...listingFieldsFromNode(node),
        image: node.images?.edges?.[0]?.node?.url || "https://via.placeholder.com/300",
        category: collection.title,
        tags: (node.tags || []).map((t: string) => t.toLowerCase()),
        rating: Math.floor(Math.random() * 5) + 1,
      };
    });
    return res.json(items);
  } catch (e) {
    safeError("[shopify/collections/:handle/products] failed", e);
    return upstreamFail(res, e);
  }
});

r.post("/collections/:handle/filters", validateBody(collectionFiltersBody), async (req, res) => {
  const { handle } = req.params;
  const { priceRange, category, tags, rating } = req.body as {
    priceRange: [number, number];
    category?: string;
    tags: string[];
    rating: number;
  };
  const q = `query($handle: String!) {
    collectionByHandle(handle: $handle) {
      products(first: 100) {
        edges {
          node {
            id
            title
            productType
            tags
            images(first: 1) { edges { node { url } } }
            availableForSale
            ${LISTING_VARIANT_FIELDS}
          }
        }
      }
    }
  }`;
  try {
    const json = await sf<any>(q, { handle });
    const edges = json?.collectionByHandle?.products?.edges ?? [];
    const items = edges.map((e: any) => {
      const node = e.node;
      return {
        id: node.id,
        title: node.title,
        ...listingFieldsFromNode(node),
        imageUrl: node.images?.edges?.[0]?.node?.url,
        category: (node.productType || "").toLowerCase(),
        tags: (node.tags || []).map((t: string) => t.toLowerCase()),
        rating: Math.floor(Math.random() * 5) + 1,
      };
    });
    const filtered = items.filter((p: any) => {
      const price = parseFloat((p.price || "$0").replace("$", ""));
      if (price < priceRange[0] || price > priceRange[1]) return false;
      if (category && p.category !== String(category).toLowerCase()) return false;
      if (tags.length && !tags.some((t: string) => p.tags.includes(String(t).toLowerCase()))) return false;
      if (rating > 0 && (p.rating || 0) < Number(rating)) return false;
      return true;
    });
    return res.json(filtered);
  } catch (e) {
    return upstreamFail(res, e);
  }
});

/** Variant ids Shopify reports as not purchasable (or deleted). Empty when the lookup itself fails. */
async function findUnavailableVariants(variantIds: string[]): Promise<string[]> {
  const ids = [...new Set(variantIds)];
  try {
    const data = await sf<{ nodes: Array<{ id?: string; availableForSale?: boolean } | null> }>(
      `query CheckoutVariantAvailability($ids: [ID!]!) {
        nodes(ids: $ids) { ... on ProductVariant { id availableForSale } }
      }`,
      { ids }
    );
    const byId = new Map((data.nodes ?? []).filter(Boolean).map((n) => [n!.id, n!.availableForSale === true]));
    return ids.filter((id) => byId.get(id) !== true);
  } catch (err) {
    safeError("[shopify.checkout] availability pre-check failed; continuing", err);
    return [];
  }
}

/**
 * POST /shopify/cart/summary — Shopify-calculated subtotal, discounts and total for the bag, plus
 * which variants can no longer be bought. Creates a Storefront cart (not an order) so Shopify applies
 * its own automatic discounts and the optional code. Shipping and taxes are left to checkout.
 */
r.post("/cart/summary", validateBody(shopifyCartSummaryBody), async (req, res) => {
  const { items, discountCode } = req.body as {
    items: { variantId: string; quantity: number }[];
    discountCode: string | null;
  };
  const merged = new Map<string, number>();
  for (const it of items) {
    const id = String(it.variantId);
    if (!id.startsWith("gid://shopify/ProductVariant/")) continue;
    merged.set(id, (merged.get(id) ?? 0) + (Number(it.quantity) || 1));
  }
  if (!merged.size) return res.status(400).json({ message: "Valid Shopify variant IDs are required." });

  const cacheKey = JSON.stringify([[...merged.entries()].sort(), discountCode?.toLowerCase() ?? null]);
  const cached = cartSummaryCache.get(cacheKey);
  if (cached) return res.json(cached);

  try {
    const unavailable = await findUnavailableVariants([...merged.keys()]);
    const lines = [...merged.entries()]
      .filter(([id]) => !unavailable.includes(id))
      .map(([merchandiseId, quantity]) => ({ merchandiseId, quantity }));

    let cart: any = null;
    const warnings: string[] = [];
    if (lines.length) {
      const result = await sf<any>(
        `mutation CartSummary($lines: [CartLineInput!]!, $discountCodes: [String!]) {
          cartCreate(input: { lines: $lines, discountCodes: $discountCodes }) {
            cart { ${CART_SUMMARY_FIELDS} }
            userErrors { field message }
            warnings { code message }
          }
        }`,
        { lines, discountCodes: discountCode ? [discountCode] : [] }
      );
      const payload = result?.cartCreate;
      for (const e of payload?.userErrors ?? []) if (e?.message) warnings.push(String(e.message));
      for (const w of payload?.warnings ?? []) if (w?.message) warnings.push(String(w.message));
      cart = payload?.cart ?? null;
      if (!cart) {
        safeError("[shopify.cart/summary] no cart", new Error(warnings.join("; ").slice(0, 200)));
        return res.status(502).json({ message: "Could not calculate the bag total. Prices are confirmed at checkout." });
      }
    }
    const summary = summarizeShopifyCart(cart, unavailable, discountCode, warnings);
    cartSummaryCache.set(cacheKey, summary);
    return res.json(summary);
  } catch (e) {
    safeError("[shopify.cart/summary] failed", e);
    return res.status(502).json({ message: "Could not calculate the bag total. Prices are confirmed at checkout." });
  }
});

r.post("/checkout", validateBody(shopifyCheckoutBody), async (req, res) => {
  const { items, userEmail: bodyUserEmail, discountCode } = req.body as {
    items: { variantId: string; quantity: number }[];
    userEmail: string | null;
    discountCode?: string | null;
  };
  const authUserId = (req as { userId?: string }).userId;

  try {
    const lines = items
      .map((item) => ({
        merchandiseId: String(item.variantId),
        quantity: Number(item.quantity) || 1,
      }))
      .filter(
        (line) =>
          line.merchandiseId.startsWith("gid://shopify/ProductVariant/") &&
          line.quantity > 0
      );

    if (!lines.length) {
      devInfo("[shopify.checkout] no valid lines", { itemCount: items.length });
      return res
        .status(400)
        .json({ message: "Valid Shopify variant IDs are required." });
    }

    // Re-check availability right before creating the cart; Shopify checkout stays the final authority.
    // 422 (not 409): the published app shows the server message for 422 but maps every 409 to
    // "This email is already registered".
    const unavailable = await findUnavailableVariants(lines.map((l) => l.merchandiseId));
    if (unavailable.length) {
      return res.status(422).json({
        code: "ITEMS_UNAVAILABLE",
        message:
          unavailable.length === 1
            ? "One item in your bag is no longer available. Please remove it to continue."
            : "Some items in your bag are no longer available. Please remove them to continue.",
        unavailableVariantIds: unavailable,
      });
    }

    let resolvedUserEmail: string | null =
      typeof bodyUserEmail === "string" && bodyUserEmail.trim()
        ? bodyUserEmail.trim().toLowerCase()
        : null;
    if (authUserId) {
      const authUser = await prisma.user.findUnique({
        where: { id: authUserId },
        select: { email: true },
      });
      if (authUser?.email) {
        resolvedUserEmail = authUser.email.trim().toLowerCase();
      }
    }

    const attributes: { key: string; value: string }[] = [
      { key: CART_ATTR_SOURCE, value: FACE_SHINE_APP_SOURCE },
    ];
    if (resolvedUserEmail) {
      attributes.push({
        key: CART_ATTR_APP_USER_EMAIL,
        value: resolvedUserEmail,
      });
    }

    const createCartMutation = `mutation cartCreate($lines: [CartLineInput!]!, $attributes: [AttributeInput!], $discountCodes: [String!]) {
      cartCreate(input: { lines: $lines, attributes: $attributes, discountCodes: $discountCodes }) {
        cart {
          id
          checkoutUrl
        }
        userErrors {
          field
          message
        }
      }
    }`;

    const result = await sf<{
      cartCreate: {
        cart?: { id?: string | null; checkoutUrl?: string | null } | null;
        userErrors?: Array<{ field?: string[] | null; message: string }>;
      } | null;
    }>(createCartMutation, { lines, attributes, discountCodes: discountCode ? [discountCode] : [] });

    const cartCreate = result?.cartCreate;
    if (!cartCreate) {
      safeError("[shopify.checkout] cartCreate empty response");
      return res
        .status(502)
        .json({
          message: "Invalid response from Shopify",
          detail: result,
          hint: "Check if SHOPIFY_STOREFRONT_TOKEN has 'unauthenticated_write_checkouts' scope"
        });
    }

    const errors = cartCreate.userErrors ?? [];

    if (errors.length) {
      safeError("[shopify.checkout] cartCreate userErrors", new Error(String(errors.length)));
      const errorMessages = errors.map(e => e.message).join("; ");
      return res.status(400).json({
        message: "Cart creation failed",
        errors: errorMessages,
        detail: errors
      });
    }

    const checkoutUrl = cartCreate.cart?.checkoutUrl;
    if (!checkoutUrl) {
      safeError("[shopify.checkout] missing checkoutUrl");
      return res.status(502).json({
        message: "No checkout URL from Shopify",
        hint: "Check if SHOPIFY_STOREFRONT_TOKEN has 'unauthenticated_write_checkouts' scope",
        cartData: cartCreate.cart
      });
    }

    devInfo("[shopify.checkout] ok");
    return res.json({ webUrl: checkoutUrl });
  } catch (e: any) {
    safeError("[shopify.checkout] failed", e);
    const errorMessage = e?.message || String(e);
    const isPermissionError = errorMessage.includes("Access denied") ||
      errorMessage.includes("unauthenticated_write_checkouts") ||
      errorMessage.includes("permission");

    if (isPermissionError) {
      return res.status(403).json({
        message: "Checkout permission denied",
        error: "The Storefront API token is missing 'unauthenticated_write_checkouts' scope. Please regenerate the token with this scope enabled.",
        hint: "Go to Shopify Admin → Apps → Private apps → Your app → API credentials → Regenerate Storefront API token with 'unauthenticated_write_checkouts' scope"
      });
    }

    return upstreamFail(res, e);
  }
});

export default r;
