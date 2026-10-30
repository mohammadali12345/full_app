"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const shopify_1 = require("../lib/shopify");
const validateBody_1 = require("../middleware/validateBody");
const bodies_1 = require("../validation/bodies");
const runtimeGuard_1 = require("../lib/runtimeGuard");
const prisma_1 = require("../lib/prisma");
const appUsers_1 = require("../lib/appUsers");
const SHOPIFY_DOMAIN = process.env.SHOPIFY_STORE_DOMAIN;
const API_VERSION = process.env.SHOPIFY_API_VERSION || "2023-10";
const ADMIN_TOKEN = process.env.SHOPIFY_ADMIN_TOKEN || "";
const ADMIN_API_URL = `https://${SHOPIFY_DOMAIN}/admin/api/${API_VERSION}`;
const r = (0, express_1.Router)();
const upstreamFail = (res, e) => res.status(502).json({ message: "Shopify upstream failed", error: String(e) });
function parseMoneyAmount(amount) {
    const n = typeof amount === "number" ? amount : parseFloat(String(amount ?? ""));
    return Number.isFinite(n) ? n : 0;
}
function formatMoney(amount, currencyCode = "USD") {
    const n = parseMoneyAmount(amount);
    return currencyCode === "USD" ? `$${n.toFixed(2)}` : `${n.toFixed(2)} ${currencyCode}`;
}
/** Sale fields from a single Shopify variant (price + compareAtPrice on same variant). */
function pricingFromVariantNode(vNode) {
    const amount = vNode?.price?.amount ?? "0.00";
    const currencyCode = vNode?.price?.currencyCode ?? "USD";
    const priceNum = parseMoneyAmount(amount);
    const compareRaw = vNode?.compareAtPrice?.amount;
    const compareNum = compareRaw != null ? parseMoneyAmount(compareRaw) : NaN;
    const hasCompare = compareRaw != null && Number.isFinite(compareNum) && compareNum > priceNum;
    return {
        priceAmount: amount,
        currencyCode,
        compareAtPriceAmount: hasCompare ? compareRaw : null,
        price: formatMoney(amount, currencyCode),
        compareAtPrice: hasCompare ? formatMoney(compareRaw, currencyCode) : null,
    };
}
function mapVariantNode(vNode, withTitle = true) {
    if (!vNode?.id)
        return null;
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
function listingPricingFromNode(node) {
    const vNode = node?.variants?.edges?.[0]?.node ?? null;
    return pricingFromVariantNode(vNode);
}
const PRODUCT_LIST_NODE_FIELDS = `
          id
          title
          description
          productType
          tags
          images(first: 1) { edges { node { url } } }
          variants(first: 1) { edges { node { id price { amount currencyCode } compareAtPrice { amount currencyCode } } } }
`;
r.get("/products", async (req, res) => {
    const productTypeRaw = typeof req.query.productType === "string" ? req.query.productType.trim() : "";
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
            const json = await (0, shopify_1.sf)(q, { search, first });
            return res.json(json);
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
        const json = await (0, shopify_1.sf)(q, { first });
        return res.json(json);
    }
    catch (e) {
        return upstreamFail(res, e);
    }
});
r.get("/search", async (req, res) => {
    const query = req.query.q;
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
          variants(first: 5) {
            edges {
              node {
                id
                title
                availableForSale
                price {
                  amount
                  currencyCode
                }
                compareAtPrice {
                  amount
                  currencyCode
                }
              }
            }
          }
        }
      }
    }
  }`;
    try {
        const json = await (0, shopify_1.sf)(searchQuery, { query });
        const products = json.products.edges.map((edge) => {
            const variantEdges = edge.node.variants?.edges ?? [];
            const variants = variantEdges
                .map((variantEdge) => mapVariantNode(variantEdge?.node))
                .filter(Boolean);
            const pricing = pricingFromVariantNode(variantEdges[0]?.node);
            return {
                id: edge.node.id,
                title: edge.node.title,
                description: edge.node.description,
                price: pricing.price,
                compareAtPrice: pricing.compareAtPrice,
                priceAmount: pricing.priceAmount,
                compareAtPriceAmount: pricing.compareAtPriceAmount,
                currencyCode: pricing.currencyCode,
                image: edge.node.images?.edges?.[0]?.node?.url ||
                    "https://via.placeholder.com/300",
                availableForSale: edge.node.availableForSale,
                variantId: variants[0]?.id ?? null,
                variants,
            };
        });
        return res.json(products);
    }
    catch (e) {
        return upstreamFail(res, e);
    }
});
function normalizeProductIdParam(raw) {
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
      images(first: 1) { edges { node { url } } }
      variants(first: 1) { edges { node { id price { amount currencyCode } compareAtPrice { amount currencyCode } availableForSale } } }
    }
  }`;
    try {
        const json = await (0, shopify_1.sf)(q, { productId });
        const list = json.productRecommendations ?? [];
        return res.json({ products: list });
    }
    catch (e) {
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
        const json = await (0, shopify_1.sf)(q, { id: productId });
        return res.json(json);
    }
    catch (e) {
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
            let json = null;
            try {
                json = text ? JSON.parse(text) : {};
            }
            catch {
                json = text;
            }
            if (r2.ok && Array.isArray(json?.files) && json.files.length > 0) {
                // Found files in store (logging removed for performance)
                // Filter for banner images specifically
                const bannerFiles = json.files.filter((file) => {
                    const filename = file.filename?.toLowerCase() || '';
                    const contentType = file.content_type || '';
                    return (contentType.startsWith('image/') &&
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
                            filename.includes('featured')));
                });
                if (bannerFiles.length > 0) {
                    return res.json(bannerFiles);
                }
            }
        }
        catch (fileError) {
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
        const collectionsResult = await (0, shopify_1.sf)(collectionsQuery);
        const collections = collectionsResult.collections.edges
            .filter((edge) => edge.node.products?.edges?.[0]?.node?.images?.edges?.[0]?.node?.url)
            .map((edge) => ({
            id: edge.node.id,
            url: edge.node.products.edges[0].node.images.edges[0].node.url,
            alt: edge.node.title,
            filename: `collection-${edge.node.title.toLowerCase().replace(/\s+/g, '-')}.jpg`,
            content_type: 'image/jpeg'
        }));
        // Return fallback banners (3 banners)
        return res.json(fallbackBanners);
    }
    catch (e) {
        return upstreamFail(res, e);
    }
});
r.get("/categories", async (req, res) => {
    // Allow query param to control products per collection (default 3 for fast loading)
    const productsPerCollection = parseInt(req.query.products) || 3;
    // Fetch ALL collections to match store structure
    const collectionsLimit = parseInt(req.query.collections) || 250; // Get all collections
    // Inline bound (1–250): avoids unused GraphQL variables if document/variables drift on deploy
    const productsFirstInQuery = Math.min(250, Math.max(1, Number.isFinite(productsPerCollection) ? productsPerCollection : 3));
    try {
        let allCollections = [];
        let hasNextPage = true;
        let cursor = null;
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
                  variants(first: 1) {
                    edges {
                      node {
                        id
                        title
                        price {
                          amount
                          currencyCode
                        }
                        compareAtPrice {
                          amount
                          currencyCode
                        }
                        availableForSale
                      }
                    }
                  }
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
            const variables = {
                collectionsFirst: 50,
                after: cursor,
            };
            const json = await (0, shopify_1.sf)(baseQuery, variables);
            // Process each collection and count all products
            const processedCollections = await Promise.all(json.collections?.edges?.map(async (e) => {
                const collection = e.node;
                // Count all products in this collection with pagination
                let totalProductCount = 0;
                let productCursor = null;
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
                        const productsData = await (0, shopify_1.sf)(productsQuery, {
                            collectionId: collection.id,
                            after: productCursor
                        });
                        const products = productsData.collection?.products?.edges || [];
                        totalProductCount += products.length;
                        hasMoreProducts = productsData.collection?.products?.pageInfo?.hasNextPage || false;
                        productCursor = productsData.collection?.products?.pageInfo?.endCursor || null;
                    }
                    catch (err) {
                        (0, runtimeGuard_1.safeError)("[shopify/categories] collection products page failed", err);
                        break;
                    }
                }
                // Get sample products (first few for preview) — flat array for mobile (not GraphQL edges shape)
                const sampleProducts = firstBatch.slice(0, productsPerCollection).map((p) => {
                    const v = p.node.variants?.edges?.[0]?.node;
                    const pricing = pricingFromVariantNode(v);
                    return {
                        id: p.node.id,
                        title: p.node.title,
                        image: p.node.images?.edges?.[0]?.node?.url || null,
                        price: pricing.price,
                        compareAtPrice: pricing.compareAtPrice,
                        priceAmount: pricing.priceAmount,
                        compareAtPriceAmount: pricing.compareAtPriceAmount,
                        currencyCode: pricing.currencyCode,
                        variantId: v?.id ?? null,
                        availableForSale: Boolean(p.node.availableForSale) && Boolean(v?.availableForSale ?? true),
                        variants: (p.node.variants?.edges ?? [])
                            .map((ve) => mapVariantNode(ve.node))
                            .filter(Boolean),
                    };
                });
                return {
                    ...collection,
                    products: sampleProducts,
                    _totalProducts: totalProductCount
                };
            }) || []);
            allCollections = [...allCollections, ...processedCollections];
            hasNextPage = json.collections?.pageInfo?.hasNextPage ?? false;
            cursor = json.collections?.pageInfo?.endCursor ?? null;
        }
        (0, runtimeGuard_1.devInfo)("[shopify/categories] ok", { count: allCollections.length });
        return res.json(allCollections);
    }
    catch (e) {
        (0, runtimeGuard_1.safeError)("[shopify/categories] failed", e);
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
            variants(first: 10) {
              edges {
                node {
                  id
                  title
                  availableForSale
                  price { amount currencyCode }
                  compareAtPrice { amount currencyCode }
                }
              }
            }
          }
        }
      }
    }
  }`;
    try {
        const json = await (0, shopify_1.sf)(q, { id: gid });
        const collection = json?.collection;
        const edges = collection?.products?.edges ?? [];
        const items = edges.map((edge) => {
            const node = edge?.node ?? {};
            const variantEdges = node.variants?.edges ?? [];
            const variants = variantEdges
                .map((variantEdge) => mapVariantNode(variantEdge?.node))
                .filter(Boolean);
            const primaryVariantNode = variantEdges[0]?.node ?? null;
            const pricing = pricingFromVariantNode(primaryVariantNode);
            const primaryVariant = variants[0] ?? null;
            return {
                id: node.id,
                title: node.title,
                price: pricing.price,
                compareAtPrice: pricing.compareAtPrice,
                priceAmount: pricing.priceAmount,
                compareAtPriceAmount: pricing.compareAtPriceAmount,
                currencyCode: pricing.currencyCode,
                image: node.images?.edges?.[0]?.node?.url ||
                    "https://via.placeholder.com/300",
                category: collection?.title || node.productType || "Collection",
                availableForSale: node.availableForSale && (primaryVariant?.availableForSale ?? true),
                variantId: primaryVariant?.id ?? null,
                tags: Array.isArray(node.tags)
                    ? node.tags.map((t) => String(t).toLowerCase())
                    : [],
                variants,
            };
        });
        return res.json(items);
    }
    catch (e) {
        return upstreamFail(res, e);
    }
});
r.get("/collections/all/products", async (req, res) => {
    // Support pagination: limit and after cursor
    const limit = Math.min(parseInt(req.query.limit) || 30, 50); // Default 30, max 50
    const after = req.query.after;
    const q = `query($first: Int!, $after: String) {
    products(first: $first, after: $after) {
      edges {
        node {
          id
          title
          productType
          tags
          images(first: 1) { edges { node { url } } }
          variants(first: 1) { edges { node { id price { amount currencyCode } compareAtPrice { amount currencyCode } availableForSale } } }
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
        const json = await (0, shopify_1.sf)(q, { first: limit, after: after || null });
        const edges = json?.products?.edges ?? [];
        const pageInfo = json?.products?.pageInfo;
        const items = edges.map((e) => {
            const node = e.node;
            const pricing = listingPricingFromNode(node);
            const variants = node.variants?.edges?.map((variantEdge) => mapVariantNode(variantEdge.node)).filter(Boolean) ??
                [];
            return {
                id: node.id,
                title: node.title,
                price: pricing.price,
                compareAtPrice: pricing.compareAtPrice,
                priceAmount: pricing.priceAmount,
                compareAtPriceAmount: pricing.compareAtPriceAmount,
                currencyCode: pricing.currencyCode,
                image: node.images?.edges?.[0]?.node?.url || "https://via.placeholder.com/300",
                variantId: node.variants?.edges?.[0]?.node?.id,
                category: node.productType || "Featured",
                tags: (node.tags || []).map((t) => t.toLowerCase()),
                availableForSale: node.availableForSale && node.variants?.edges?.[0]?.node?.availableForSale,
                rating: Math.floor(Math.random() * 5) + 1,
                variants,
            };
        });
        return res.json({
            products: items,
            pageInfo: {
                hasNextPage: pageInfo?.hasNextPage || false,
                endCursor: pageInfo?.endCursor || null
            }
        });
    }
    catch (e) {
        (0, runtimeGuard_1.safeError)("[shopify/products] failed", e);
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
            variants(first: 1) { edges { node { id price { amount currencyCode } compareAtPrice { amount currencyCode } availableForSale } } }
            availableForSale
          }
        }
      }
    }
  }`;
    try {
        const json = await (0, shopify_1.sf)(q, { handle });
        const collection = json?.collectionByHandle;
        const edges = collection?.products?.edges ?? [];
        const items = edges.map((e) => {
            const node = e.node;
            const pricing = listingPricingFromNode(node);
            return {
                id: node.id,
                title: node.title,
                price: pricing.price,
                compareAtPrice: pricing.compareAtPrice,
                priceAmount: pricing.priceAmount,
                compareAtPriceAmount: pricing.compareAtPriceAmount,
                currencyCode: pricing.currencyCode,
                image: node.images?.edges?.[0]?.node?.url || "https://via.placeholder.com/300",
                variantId: node.variants?.edges?.[0]?.node?.id,
                category: collection.title,
                tags: (node.tags || []).map((t) => t.toLowerCase()),
                availableForSale: node.availableForSale && node.variants?.edges?.[0]?.node?.availableForSale,
                rating: Math.floor(Math.random() * 5) + 1,
            };
        });
        return res.json(items);
    }
    catch (e) {
        (0, runtimeGuard_1.safeError)("[shopify/collections/:handle/products] failed", e);
        return upstreamFail(res, e);
    }
});
r.post("/collections/:handle/filters", (0, validateBody_1.validateBody)(bodies_1.collectionFiltersBody), async (req, res) => {
    const { handle } = req.params;
    const { priceRange, category, tags, rating } = req.body;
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
            variants(first: 1) { edges { node { id price { amount currencyCode } compareAtPrice { amount currencyCode } } } }
          }
        }
      }
    }
  }`;
    try {
        const json = await (0, shopify_1.sf)(q, { handle });
        const edges = json?.collectionByHandle?.products?.edges ?? [];
        const items = edges.map((e) => {
            const node = e.node;
            const pricing = listingPricingFromNode(node);
            return {
                id: node.id,
                title: node.title,
                price: pricing.price,
                compareAtPrice: pricing.compareAtPrice,
                priceAmount: pricing.priceAmount,
                compareAtPriceAmount: pricing.compareAtPriceAmount,
                currencyCode: pricing.currencyCode,
                imageUrl: node.images?.edges?.[0]?.node?.url,
                variantId: node.variants?.edges?.[0]?.node?.id,
                category: (node.productType || "").toLowerCase(),
                tags: (node.tags || []).map((t) => t.toLowerCase()),
                rating: Math.floor(Math.random() * 5) + 1,
            };
        });
        const filtered = items.filter((p) => {
            const price = parseFloat((p.price || "$0").replace("$", ""));
            if (price < priceRange[0] || price > priceRange[1])
                return false;
            if (category && p.category !== String(category).toLowerCase())
                return false;
            if (tags.length && !tags.some((t) => p.tags.includes(String(t).toLowerCase())))
                return false;
            if (rating > 0 && (p.rating || 0) < Number(rating))
                return false;
            return true;
        });
        return res.json(filtered);
    }
    catch (e) {
        return upstreamFail(res, e);
    }
});
r.post("/checkout", (0, validateBody_1.validateBody)(bodies_1.shopifyCheckoutBody), async (req, res) => {
    const { items, userEmail: bodyUserEmail } = req.body;
    const authUserId = req.userId;
    try {
        const lines = items
            .map((item) => ({
            merchandiseId: String(item.variantId),
            quantity: Number(item.quantity) || 1,
        }))
            .filter((line) => line.merchandiseId.startsWith("gid://shopify/ProductVariant/") &&
            line.quantity > 0);
        if (!lines.length) {
            (0, runtimeGuard_1.devInfo)("[shopify.checkout] no valid lines", { itemCount: items.length });
            return res
                .status(400)
                .json({ message: "Valid Shopify variant IDs are required." });
        }
        let resolvedUserEmail = typeof bodyUserEmail === "string" && bodyUserEmail.trim()
            ? bodyUserEmail.trim().toLowerCase()
            : null;
        if (authUserId) {
            const authUser = await prisma_1.prisma.user.findUnique({
                where: { id: authUserId },
                select: { email: true },
            });
            if (authUser?.email) {
                resolvedUserEmail = authUser.email.trim().toLowerCase();
            }
        }
        const attributes = [
            { key: appUsers_1.CART_ATTR_SOURCE, value: appUsers_1.FACE_SHINE_APP_SOURCE },
        ];
        if (resolvedUserEmail) {
            attributes.push({
                key: appUsers_1.CART_ATTR_APP_USER_EMAIL,
                value: resolvedUserEmail,
            });
        }
        const createCartMutation = `mutation cartCreate($lines: [CartLineInput!]!, $attributes: [AttributeInput!]) {
      cartCreate(input: { lines: $lines, attributes: $attributes }) {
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
        const result = await (0, shopify_1.sf)(createCartMutation, { lines, attributes });
        const cartCreate = result?.cartCreate;
        if (!cartCreate) {
            (0, runtimeGuard_1.safeError)("[shopify.checkout] cartCreate empty response");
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
            (0, runtimeGuard_1.safeError)("[shopify.checkout] cartCreate userErrors", new Error(String(errors.length)));
            const errorMessages = errors.map(e => e.message).join("; ");
            return res.status(400).json({
                message: "Cart creation failed",
                errors: errorMessages,
                detail: errors
            });
        }
        const checkoutUrl = cartCreate.cart?.checkoutUrl;
        if (!checkoutUrl) {
            (0, runtimeGuard_1.safeError)("[shopify.checkout] missing checkoutUrl");
            return res.status(502).json({
                message: "No checkout URL from Shopify",
                hint: "Check if SHOPIFY_STOREFRONT_TOKEN has 'unauthenticated_write_checkouts' scope",
                cartData: cartCreate.cart
            });
        }
        (0, runtimeGuard_1.devInfo)("[shopify.checkout] ok");
        return res.json({ webUrl: checkoutUrl });
    }
    catch (e) {
        (0, runtimeGuard_1.safeError)("[shopify.checkout] failed", e);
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
exports.default = r;
//# sourceMappingURL=shopify.js.map