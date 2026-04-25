"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const prisma_1 = require("../lib/prisma");
const auth_1 = require("../middleware/auth");
const shopify_1 = require("../lib/shopify");
const r = (0, express_1.Router)();
function normalizeProductGid(gid) {
    const t = gid.trim();
    if (!t)
        return t;
    if (t.startsWith("gid://shopify/Product/"))
        return t;
    if (t.startsWith("gid://"))
        return t;
    if (/^\d+$/.test(t))
        return `gid://shopify/Product/${t}`;
    return t;
}
// Get user's wishlist
r.get("/", auth_1.auth, async (req, res) => {
    try {
        const userId = req.userId;
        if (!userId) {
            return res.status(401).json({ error: "Unauthorized" });
        }
        const wishlistItems = await prisma_1.prisma.wishlistItem.findMany({
            where: { userId },
            orderBy: { addedAt: 'desc' }
        });
        // Fetch product details from Shopify for each wishlist item
        const productsWithDetails = await Promise.all(wishlistItems.map(async (item) => {
            try {
                const query = `
            query GetProduct($id: ID!) {
              product(id: $id) {
                id
                title
                handle
                images(first: 3) {
                  edges {
                    node {
                      id
                      url
                      altText
                    }
                  }
                }
                variants(first: 1) {
                  edges {
                    node {
                      id
                      price {
                        amount
                        currencyCode
                      }
                      availableForSale
                    }
                  }
                }
                priceRange {
                  minVariantPrice {
                    amount
                    currencyCode
                  }
                }
              }
            }
          `;
                const data = await (0, shopify_1.sf)(query, { id: item.productGid });
                if (data.product) {
                    return {
                        id: item.id,
                        productGid: item.productGid,
                        title: data.product.title,
                        handle: data.product.handle,
                        imageUrl: data.product.images.edges[0]?.node.url || item.imageUrl,
                        price: data.product.variants.edges[0]?.node.price.amount || item.price,
                        currencyCode: data.product.variants.edges[0]?.node.price.currencyCode,
                        availableForSale: data.product.variants.edges[0]?.node.availableForSale,
                        addedAt: item.addedAt
                    };
                }
            }
            catch (err) {
                console.error("[wishlist] product fetch failed", { productGid: item.productGid });
            }
            // Return cached data if Shopify fetch fails
            return {
                id: item.id,
                productGid: item.productGid,
                title: item.title,
                imageUrl: item.imageUrl,
                price: item.price,
                addedAt: item.addedAt
            };
        }));
        res.json({ wishlist: productsWithDetails });
    }
    catch (err) {
        console.error("[/wishlist] failed");
        res.status(500).json({ error: "Failed to fetch wishlist" });
    }
});
// Add item to wishlist
r.post("/add", auth_1.auth, async (req, res) => {
    try {
        const userId = req.userId;
        const { productGid, title, imageUrl, price } = req.body;
        if (!userId) {
            return res.status(401).json({ error: "Unauthorized" });
        }
        if (!productGid || typeof productGid !== "string") {
            return res.status(400).json({ error: "Product ID is required" });
        }
        const canonicalGid = normalizeProductGid(productGid);
        // Check if item already exists in wishlist
        const existingItem = await prisma_1.prisma.wishlistItem.findUnique({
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
                const data = await (0, shopify_1.sf)(query, { id: canonicalGid });
                if (data.product) {
                    productTitle = productTitle || data.product.title;
                    productImageUrl = productImageUrl || data.product.images.edges[0]?.node.url;
                    productPrice = productPrice || data.product.variants.edges[0]?.node.price.amount;
                }
            }
            catch (err) {
                console.error("[wishlist/add] product details failed", { productGid });
            }
        }
        const wishlistItem = await prisma_1.prisma.wishlistItem.create({
            data: {
                userId,
                productGid: canonicalGid,
                title: productTitle,
                imageUrl: productImageUrl,
                price: productPrice
            }
        });
        res.json({
            message: "Item added to wishlist",
            item: wishlistItem
        });
    }
    catch (err) {
        console.error("[/wishlist/add] failed");
        res.status(500).json({ error: "Failed to add item to wishlist" });
    }
});
// Remove by JSON body (avoids path-encoding issues with gid://… in some clients/proxies)
r.post("/remove", auth_1.auth, async (req, res) => {
    try {
        const userId = req.userId;
        const raw = req.body?.productGid;
        const productGid = typeof raw === "string" ? normalizeProductGid(raw) : "";
        if (!userId) {
            return res.status(401).json({ error: "Unauthorized" });
        }
        if (!productGid) {
            return res.status(400).json({ error: "Product ID is required" });
        }
        const deletedItem = await prisma_1.prisma.wishlistItem.deleteMany({
            where: { userId, productGid }
        });
        if (deletedItem.count === 0) {
            return res.status(404).json({ error: "Item not found in wishlist" });
        }
        res.json({ message: "Item removed from wishlist" });
    }
    catch (err) {
        console.error("[/wishlist/remove POST] failed");
        res.status(500).json({ error: "Failed to remove item from wishlist" });
    }
});
// Remove item from wishlist
r.delete("/remove/:productGid", auth_1.auth, async (req, res) => {
    try {
        const userId = req.userId;
        const productGid = normalizeProductGid(req.params.productGid || "");
        if (!userId) {
            return res.status(401).json({ error: "Unauthorized" });
        }
        if (!productGid) {
            return res.status(400).json({ error: "Product ID is required" });
        }
        const deletedItem = await prisma_1.prisma.wishlistItem.deleteMany({
            where: {
                userId,
                productGid
            }
        });
        if (deletedItem.count === 0) {
            return res.status(404).json({ error: "Item not found in wishlist" });
        }
        res.json({ message: "Item removed from wishlist" });
    }
    catch (err) {
        console.error("[/wishlist/remove/:productGid] failed");
        res.status(500).json({ error: "Failed to remove item from wishlist" });
    }
});
// Check if item is in wishlist
r.get("/check/:productGid", auth_1.auth, async (req, res) => {
    try {
        const userId = req.userId;
        const productGid = normalizeProductGid(req.params.productGid || "");
        if (!userId) {
            return res.status(401).json({ error: "Unauthorized" });
        }
        if (!productGid) {
            return res.status(400).json({ error: "Product ID is required" });
        }
        const item = await prisma_1.prisma.wishlistItem.findUnique({
            where: {
                userId_productGid: {
                    userId,
                    productGid
                }
            }
        });
        res.json({ inWishlist: !!item });
    }
    catch (err) {
        console.error("[/wishlist/check/:productGid] failed");
        res.status(500).json({ error: "Failed to check wishlist status" });
    }
});
// Bulk sync local wishlist items to server (for guest-to-user merge)
r.post("/sync", auth_1.auth, async (req, res) => {
    try {
        const userId = req.userId;
        const { items } = req.body;
        if (!userId) {
            return res.status(401).json({ error: "Unauthorized" });
        }
        if (!Array.isArray(items)) {
            return res.status(400).json({ error: "items array is required" });
        }
        const syncedItems = [];
        const errors = [];
        for (const item of items) {
            if (!item.productGid) {
                errors.push({ productGid: item.productGid, error: "Product ID is required" });
                continue;
            }
            const canonicalGid = normalizeProductGid(item.productGid);
            try {
                // Check if already exists
                const existing = await prisma_1.prisma.wishlistItem.findUnique({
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
                        const data = await (0, shopify_1.sf)(query, { id: canonicalGid });
                        if (data.product) {
                            productTitle = productTitle || data.product.title;
                            productImageUrl = productImageUrl || data.product.images.edges[0]?.node.url;
                            productPrice = productPrice || data.product.variants.edges[0]?.node.price.amount;
                        }
                    }
                    catch (err) {
                        console.error("[wishlist/sync] product details failed", { productGid: item.productGid });
                    }
                }
                const wishlistItem = await prisma_1.prisma.wishlistItem.create({
                    data: {
                        userId,
                        productGid: canonicalGid,
                        title: productTitle || null,
                        imageUrl: productImageUrl || null,
                        price: productPrice || null
                    }
                });
                syncedItems.push(wishlistItem);
            }
            catch (err) {
                console.error("[wishlist/sync] item sync failed", { productGid: item.productGid });
                errors.push({ productGid: item.productGid, error: err.message || "Failed to sync" });
            }
        }
        res.json({
            message: `Synced ${syncedItems.length} items`,
            synced: syncedItems,
            errors: errors.length > 0 ? errors : undefined
        });
    }
    catch (err) {
        console.error("[/wishlist/sync] failed");
        res.status(500).json({ error: "Failed to sync wishlist" });
    }
});
exports.default = r;
//# sourceMappingURL=wishlist.js.map