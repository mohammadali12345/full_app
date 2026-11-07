import { Router, type Request, type Response } from "express";
import { prisma } from "../lib/prisma";
import { auth } from "../middleware/auth";
import { sf } from "../lib/shopify";
import { safeError } from "../lib/runtimeGuard";
import { LISTING_VARIANT_FIELDS, summarizeAvailability } from "../lib/productAvailability";
import { validateBody } from "../middleware/validateBody";
import { wishlistRemoveBody, wishlistSyncBody, wishlistUpsertBody } from "../validation/bodies";

const r = Router();

function normalizeProductGid(gid: string): string {
  const t = gid.trim();
  if (!t) return t;
  if (t.startsWith("gid://shopify/Product/")) return t;
  if (t.startsWith("gid://")) return t;
  if (/^\d+$/.test(t)) return `gid://shopify/Product/${t}`;
  return t;
}

async function fetchWishlistProducts(gids: string[]): Promise<Map<string, any>> {
  const out = new Map<string, any>();
  const ids = [...new Set(gids.filter((g) => g.startsWith("gid://shopify/Product/")))];
  for (let i = 0; i < ids.length; i += 100) {
    const batch = ids.slice(i, i + 100);
    try {
      const data = await sf<{ nodes: any[] }>(
        `query WishlistProducts($ids: [ID!]!) {
          nodes(ids: $ids) {
            ... on Product {
              id
              title
              handle
              availableForSale
              images(first: 1) { edges { node { url } } }
              ${LISTING_VARIANT_FIELDS}
            }
          }
        }`,
        { ids: batch }
      );
      for (const n of data.nodes ?? []) if (n?.id) out.set(n.id, n);
    } catch (err) {
      safeError("[wishlist] product batch fetch failed", err);
    }
  }
  return out;
}

// Get user's wishlist
r.get("/", auth, async (req: Request, res: Response) => {
  try {
    const userId = req.userId;

    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const wishlistItems = await prisma.wishlistItem.findMany({
      where: { userId },
      orderBy: { addedAt: 'desc' }
    });

    // One Storefront call for the whole wishlist (was one call per item).
    const live = await fetchWishlistProducts(wishlistItems.map((i) => i.productGid));

    const productsWithDetails = wishlistItems.map((item) => {
      const product = live.get(item.productGid);
      if (!product) {
        // Shopify unavailable or product removed: cached data only, availability unknown.
        return {
          id: item.id,
          productGid: item.productGid,
          title: item.title,
          imageUrl: item.imageUrl,
          price: item.price,
          addedAt: item.addedAt,
        };
      }
      const summary = summarizeAvailability(product);
      return {
        id: item.id,
        productGid: item.productGid,
        title: product.title,
        handle: product.handle,
        imageUrl: product.images?.edges?.[0]?.node?.url || item.imageUrl,
        price: summary.priceVariant?.price?.amount != null ? String(summary.priceVariant.price.amount) : item.price,
        currencyCode: summary.priceVariant?.price?.currencyCode ?? undefined,
        priceVaries: summary.priceVaries,
        availableForSale: summary.availableForSale,
        variantId: summary.defaultVariant?.id ?? null,
        addedAt: item.addedAt,
      };
    });

    res.json({ wishlist: productsWithDetails });
  } catch (err) {
    console.error("[/wishlist] failed");
    res.status(500).json({ error: "Failed to fetch wishlist" });
  }
});

// Add item to wishlist
r.post("/add", auth, validateBody(wishlistUpsertBody), async (req: Request, res: Response) => {
  try {
    const userId = req.userId;
    const { productGid, title, imageUrl, price } = req.body as {
      productGid: string;
      title?: string;
      imageUrl?: string;
      price?: string;
    };

    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const canonicalGid = normalizeProductGid(productGid);

    // Check if item already exists in wishlist
    const existingItem = await prisma.wishlistItem.findUnique({
      where: {
        userId_productGid: {
          userId,
          productGid: canonicalGid
        }
      }
    });

    if (existingItem) {
      return res.status(409).json({ error: "Item already in wishlist" });
    }

    // Fetch product details from Shopify if not provided
    let productTitle = title;
    let productImageUrl = imageUrl;
    let productPrice = price;

    if (!productTitle || !productImageUrl || !productPrice) {
      try {
        const query = `
          query GetProduct($id: ID!) {
            product(id: $id) {
              title
              images(first: 1) {
                edges {
                  node {
                    url
                  }
                }
              }
              variants(first: 1) {
                edges {
                  node {
                    price {
                      amount
                    }
                  }
                }
              }
            }
          }
        `;

        const data = await sf(query, { id: canonicalGid });

        if (data.product) {
          productTitle = productTitle || data.product.title;
          productImageUrl = productImageUrl || data.product.images.edges[0]?.node.url;
          productPrice = productPrice || data.product.variants.edges[0]?.node.price.amount;
        }
      } catch (err) {
        console.error("[wishlist/add] product details failed", { productGid });
      }
    }

    const wishlistItem = await prisma.wishlistItem.create({
      data: {
        userId,
        productGid: canonicalGid,
        title: productTitle ?? null,
        imageUrl: productImageUrl ?? null,
        price: productPrice ?? null,
      }
    });

    res.json({
      message: "Item added to wishlist",
      item: wishlistItem
    });
  } catch (err) {
    console.error("[/wishlist/add] failed");
    res.status(500).json({ error: "Failed to add item to wishlist" });
  }
});

// Remove by JSON body (avoids path-encoding issues with gid://… in some clients/proxies)
r.post("/remove", auth, validateBody(wishlistRemoveBody), async (req: Request, res: Response) => {
  try {
    const userId = req.userId;
    const { productGid: rawGid } = req.body as { productGid: string };
    const productGid = normalizeProductGid(rawGid);

    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const deletedItem = await prisma.wishlistItem.deleteMany({
      where: { userId, productGid }
    });

    if (deletedItem.count === 0) {
      return res.status(404).json({ error: "Item not found in wishlist" });
    }

    res.json({ message: "Item removed from wishlist" });
  } catch (err) {
    console.error("[/wishlist/remove POST] failed");
    res.status(500).json({ error: "Failed to remove item from wishlist" });
  }
});

// Remove item from wishlist
r.delete("/remove/:productGid", auth, async (req: Request, res: Response) => {
  try {
    const userId = req.userId;
    const productGid = normalizeProductGid(req.params.productGid || "");

    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    if (!productGid) {
      return res.status(400).json({ error: "Product ID is required" });
    }

    const deletedItem = await prisma.wishlistItem.deleteMany({
      where: {
        userId,
        productGid
      }
    });

    if (deletedItem.count === 0) {
      return res.status(404).json({ error: "Item not found in wishlist" });
    }

    res.json({ message: "Item removed from wishlist" });
  } catch (err) {
    console.error("[/wishlist/remove/:productGid] failed");
    res.status(500).json({ error: "Failed to remove item from wishlist" });
  }
});

// Check if item is in wishlist
r.get("/check/:productGid", auth, async (req: Request, res: Response) => {
  try {
    const userId = req.userId;
    const productGid = normalizeProductGid(req.params.productGid || "");

    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    if (!productGid) {
      return res.status(400).json({ error: "Product ID is required" });
    }

    const item = await prisma.wishlistItem.findUnique({
      where: {
        userId_productGid: {
          userId,
          productGid
        }
      }
    });

    res.json({ inWishlist: !!item });
  } catch (err) {
    console.error("[/wishlist/check/:productGid] failed");
    res.status(500).json({ error: "Failed to check wishlist status" });
  }
});

// Bulk sync local wishlist items to server (for guest-to-user merge)
r.post("/sync", auth, validateBody(wishlistSyncBody), async (req: Request, res: Response) => {
  try {
    const userId = req.userId;
    const { items } = req.body as {
      items: Array<{ productGid: string; title?: string; imageUrl?: string; price?: string }>;
    };

    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const syncedItems = [];
    const errors = [];

    for (const item of items) {
      const canonicalGid = normalizeProductGid(item.productGid);

      try {
        // Check if already exists
        const existing = await prisma.wishlistItem.findUnique({
          where: {
            userId_productGid: {
              userId,
              productGid: canonicalGid
            }
          }
        });

        if (existing) {
          syncedItems.push(existing);
          continue;
        }

        // Fetch product details if not provided
        let productTitle = item.title;
        let productImageUrl = item.imageUrl;
        let productPrice = item.price;

        if (!productTitle || !productImageUrl || !productPrice) {
          try {
            const query = `
              query GetProduct($id: ID!) {
                product(id: $id) {
                  title
                  images(first: 1) {
                    edges {
                      node {
                        url
                      }
                    }
                  }
                  variants(first: 1) {
                    edges {
                      node {
                        price {
                          amount
                        }
                      }
                    }
                  }
                }
              }
            `;

            const data = await sf(query, { id: canonicalGid });
            if (data.product) {
              productTitle = productTitle || data.product.title;
              productImageUrl = productImageUrl || data.product.images.edges[0]?.node.url;
              productPrice = productPrice || data.product.variants.edges[0]?.node.price.amount;
            }
          } catch (err) {
            console.error("[wishlist/sync] product details failed", { productGid: item.productGid });
          }
        }

        const wishlistItem = await prisma.wishlistItem.create({
          data: {
            userId,
            productGid: canonicalGid,
            title: productTitle || null,
            imageUrl: productImageUrl || null,
            price: productPrice || null
          }
        });

        syncedItems.push(wishlistItem);
      } catch (err: any) {
        console.error("[wishlist/sync] item sync failed", { productGid: item.productGid });
        errors.push({ productGid: item.productGid, error: err.message || "Failed to sync" });
      }
    }

    res.json({
      message: `Synced ${syncedItems.length} items`,
      synced: syncedItems,
      errors: errors.length > 0 ? errors : undefined
    });
  } catch (err) {
    console.error("[/wishlist/sync] failed");
    res.status(500).json({ error: "Failed to sync wishlist" });
  }
});

export default r;
