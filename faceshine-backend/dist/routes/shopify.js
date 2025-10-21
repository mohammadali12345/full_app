"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const shopify_1 = require("../lib/shopify");
const SHOPIFY_DOMAIN = process.env.SHOPIFY_STORE_DOMAIN;
const API_VERSION = process.env.SHOPIFY_API_VERSION || "2023-10";
const ADMIN_TOKEN = process.env.SHOPIFY_ADMIN_TOKEN || "";
const ADMIN_API_URL = `https://${SHOPIFY_DOMAIN}/admin/api/${API_VERSION}`;
const r = (0, express_1.Router)();
const upstreamFail = (res, e) => res.status(502).json({ message: "Shopify upstream failed", error: String(e) });
r.get("/products", async (_req, res) => {
    const q = `{
    products(first: 20) {
      edges {
        node {
          id
          title
          description
          images(first: 1) { edges { node { url } } }
          variants(first: 1) { edges { node { id price { amount currencyCode } } } }
        }
      }
    }
  }`;
    try {
        const json = await (0, shopify_1.sf)(q);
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
    const searchQuery = `{
    products(first: 20, query: "${query}") {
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
        }
      }
    }
  }`;
    try {
        const json = await (0, shopify_1.sf)(searchQuery);
        const products = json.products.edges.map((edge) => ({
            id: edge.node.id,
            title: edge.node.title,
            description: edge.node.description,
            price: `$${edge.node.priceRange?.minVariantPrice?.amount || '0.00'}`,
            image: edge.node.images?.edges?.[0]?.node?.url || 'https://via.placeholder.com/300',
            availableForSale: edge.node.availableForSale
        }));
        return res.json(products);
    }
    catch (e) {
        return upstreamFail(res, e);
    }
});
r.get("/products/:id", async (req, res) => {
    const q = `query ($id: ID!) {
    product(id: $id) {
      id
      title
      description
      productType
      tags
      images(first: 10) { edges { node { url } } }
      variants(first: 10) { edges { node { title price { amount currencyCode } } } }
    }
  }`;
    try {
        const json = await (0, shopify_1.sf)(q, { id: req.params.id });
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
        const r2 = await fetch(`${ADMIN_API_URL}/files.json`, {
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
        if (!r2.ok)
            return upstreamFail(res, json);
        const files = Array.isArray(json?.files) ? json.files : [];
        return res.json(files);
    }
    catch (e) {
        return upstreamFail(res, e);
    }
});
r.get("/categories", async (_req, res) => {
    const q = `query {
      collections(first: 10) {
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
            products(first: 10) { 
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
                } 
              } 
            }
          }
        }
      }
    }`;
    try {
        const json = await (0, shopify_1.sf)(q);
        const nodes = json.collections?.edges?.map((e) => e.node) ?? [];
        return res.json(nodes);
    }
    catch (e) {
        console.error("Collections error:", e);
        return upstreamFail(res, e);
    }
});
r.get("/categories/:id/products", async (req, res) => {
    const categoryId = String(req.params.id);
    const gid = categoryId.startsWith("gid://") ? categoryId : `gid://shopify/Collection/${categoryId}`;
    const q = `{
    collection(id: "${gid}") {
      products(first: 10) {
        edges {
          node {
            id
            title
            priceRange { minVariantPrice { amount currencyCode } }
          }
        }
      }
    }
  }`;
    try {
        const json = await (0, shopify_1.sf)(q);
        const items = json?.data?.collection?.products?.edges?.map((e) => e.node) ?? [];
        return res.json(items);
    }
    catch (e) {
        return upstreamFail(res, e);
    }
});
r.get("/collections/all/products", async (_req, res) => {
    const q = `query {
    products(first: 100) {
      edges {
        node {
          id
          title
          productType
          tags
          images(first: 1) { edges { node { url } } }
          variants(first: 1) { edges { node { id price { amount currencyCode } availableForSale } } }
          availableForSale
        }
      }
    }
  }`;
    try {
        const json = await (0, shopify_1.sf)(q);
        const edges = json?.products?.edges ?? [];
        const items = edges.map((e) => ({
            id: e.node.id,
            title: e.node.title,
            price: `$${e.node.variants?.edges?.[0]?.node?.price?.amount ?? "0.00"}`,
            image: e.node.images?.edges?.[0]?.node?.url || 'https://via.placeholder.com/300',
            variantId: e.node.variants?.edges?.[0]?.node?.id,
            category: e.node.productType || 'Featured',
            tags: (e.node.tags || []).map((t) => t.toLowerCase()),
            availableForSale: e.node.availableForSale && e.node.variants?.edges?.[0]?.node?.availableForSale,
            rating: Math.floor(Math.random() * 5) + 1,
        }));
        return res.json(items);
    }
    catch (e) {
        console.error("All products error:", e);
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
            variants(first: 1) { edges { node { id price { amount currencyCode } availableForSale } } }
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
        const items = edges.map((e) => ({
            id: e.node.id,
            title: e.node.title,
            price: `$${e.node.variants?.edges?.[0]?.node?.price?.amount ?? "0.00"}`,
            image: e.node.images?.edges?.[0]?.node?.url || 'https://via.placeholder.com/300',
            variantId: e.node.variants?.edges?.[0]?.node?.id,
            category: collection.title,
            tags: (e.node.tags || []).map((t) => t.toLowerCase()),
            availableForSale: e.node.availableForSale && e.node.variants?.edges?.[0]?.node?.availableForSale,
            rating: Math.floor(Math.random() * 5) + 1,
        }));
        return res.json(items);
    }
    catch (e) {
        console.error("Collection products error:", e);
        return upstreamFail(res, e);
    }
});
r.post("/collections/:handle/filters", async (req, res) => {
    const { handle } = req.params;
    const { priceRange = [0, 999999], category, tags = [], rating = 0 } = req.body || {};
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
            variants(first: 1) { edges { node { id price { amount currencyCode } } } }
          }
        }
      }
    }
  }`;
    try {
        const json = await (0, shopify_1.sf)(q, { handle });
        const edges = json?.data?.collectionByHandle?.products?.edges ?? [];
        const items = edges.map((e) => ({
            id: e.node.id,
            title: e.node.title,
            price: `$${e.node.variants?.edges?.[0]?.node?.price?.amount ?? "0.00"}`,
            imageUrl: e.node.images?.edges?.[0]?.node?.url,
            variantId: e.node.variants?.edges?.[0]?.node?.id,
            category: (e.node.productType || "").toLowerCase(),
            tags: (e.node.tags || []).map((t) => t.toLowerCase()),
            rating: Math.floor(Math.random() * 5) + 1,
        }));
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
r.post("/checkout", async (req, res) => {
    const items = (req.body?.items ?? []);
    if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ message: "items[] required" });
    }
    try {
        // Create cart using Shopify Storefront API
        const lineItemsStr = items
            .map(i => `{ merchandiseId: "${i.variantId}", quantity: ${Number(i.quantity) || 1} }`)
            .join(",");
        const createCartQuery = `mutation {
      cartCreate(input: { lines: [${lineItemsStr}] }) {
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
        const json = await (0, shopify_1.sf)(createCartQuery);
        const errors = json?.data?.cartCreate?.userErrors ?? [];
        if (errors.length) {
            console.error("Cart creation errors:", errors);
            return res.status(400).json({ message: "cart creation error", errors });
        }
        const checkoutUrl = json?.data?.cartCreate?.cart?.checkoutUrl;
        if (!checkoutUrl) {
            return res.status(502).json({ message: "No checkout URL from Shopify" });
        }
        return res.json({ webUrl: checkoutUrl });
    }
    catch (e) {
        console.error("Checkout error:", e);
        return upstreamFail(res, e);
    }
});
exports.default = r;
//# sourceMappingURL=shopify.js.map