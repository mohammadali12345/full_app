"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const shopify_1 = require("../lib/shopify");
const r = (0, express_1.Router)();
// Get all products from Shopify
r.get("/", async (req, res) => {
    try {
        const query = `
      query GetProducts($first: Int!, $after: String) {
        products(first: $first, after: $after) {
          edges {
            node {
              id
              title
              description
              handle
              images(first: 5) {
                edges {
                  node {
                    id
                    url
                    altText
                  }
                }
              }
              variants(first: 10) {
                edges {
                  node {
                    id
                    title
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
                maxVariantPrice {
                  amount
                  currencyCode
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
    `;
        const first = parseInt(req.query.first) || 20;
        const after = req.query.after;
        const data = await (0, shopify_1.sf)(query, { first, after });
        res.json({
            products: data.products.edges.map((edge) => ({
                id: edge.node.id,
                title: edge.node.title,
                description: edge.node.description,
                handle: edge.node.handle,
                images: edge.node.images.edges.map((img) => ({
                    id: img.node.id,
                    url: img.node.url,
                    altText: img.node.altText
                })),
                variants: edge.node.variants.edges.map((variant) => ({
                    id: variant.node.id,
                    title: variant.node.title,
                    price: variant.node.price,
                    availableForSale: variant.node.availableForSale
                })),
                priceRange: edge.node.priceRange
            })),
            pageInfo: data.products.pageInfo
        });
    }
    catch (err) {
        console.error("[/products] error:", err);
        console.error("Error details:", err instanceof Error ? err.message : err);
        res.status(500).json({
            error: "Failed to fetch products",
            details: err instanceof Error ? err.message : "Unknown error"
        });
    }
});
// Get single product by ID
r.get("/:id", async (req, res) => {
    try {
        const productId = req.params.id;
        const query = `
      query GetProduct($id: ID!) {
        product(id: $id) {
          id
          title
          description
          handle
          images(first: 10) {
            edges {
              node {
                id
                url
                altText
              }
            }
          }
          variants(first: 20) {
            edges {
              node {
                id
                title
                price {
                  amount
                  currencyCode
                }
                availableForSale
                selectedOptions {
                  name
                  value
                }
              }
            }
          }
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
        }
      }
    `;
        const data = await (0, shopify_1.sf)(query, { id: productId });
        if (!data.product) {
            return res.status(404).json({ error: "Product not found" });
        }
        res.json({
            id: data.product.id,
            title: data.product.title,
            description: data.product.description,
            handle: data.product.handle,
            images: data.product.images.edges.map((img) => ({
                id: img.node.id,
                url: img.node.url,
                altText: img.node.altText
            })),
            variants: data.product.variants.edges.map((variant) => ({
                id: variant.node.id,
                title: variant.node.title,
                price: variant.node.price,
                availableForSale: variant.node.availableForSale,
                selectedOptions: variant.node.selectedOptions
            })),
            priceRange: data.product.priceRange,
            options: data.product.options
        });
    }
    catch (err) {
        console.error("[/products/:id] error:", err);
        res.status(500).json({ error: "Failed to fetch product" });
    }
});
// Search products
r.get("/search/:query", async (req, res) => {
    try {
        const searchQuery = req.params.query;
        const first = parseInt(req.query.first) || 20;
        const after = req.query.after;
        const query = `
      query SearchProducts($query: String!, $first: Int!, $after: String) {
        products(first: $first, after: $after, query: $query) {
          edges {
            node {
              id
              title
              description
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
          pageInfo {
            hasNextPage
            endCursor
          }
        }
      }
    `;
        const data = await (0, shopify_1.sf)(query, { query: searchQuery, first, after });
        res.json({
            products: data.products.edges.map((edge) => ({
                id: edge.node.id,
                title: edge.node.title,
                description: edge.node.description,
                handle: edge.node.handle,
                images: edge.node.images.edges.map((img) => ({
                    id: img.node.id,
                    url: img.node.url,
                    altText: img.node.altText
                })),
                variants: edge.node.variants.edges.map((variant) => ({
                    id: variant.node.id,
                    price: variant.node.price,
                    availableForSale: variant.node.availableForSale
                })),
                priceRange: edge.node.priceRange
            })),
            pageInfo: data.products.pageInfo
        });
    }
    catch (err) {
        console.error("[/products/search/:query] error:", err);
        res.status(500).json({ error: "Failed to search products" });
    }
});
exports.default = r;
//# sourceMappingURL=products.js.map