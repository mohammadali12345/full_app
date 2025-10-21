import { Router, type Request, type Response } from "express";
import { sf } from "../lib/shopify";
import { auth } from "../middleware/auth";

const r = Router();

// Get all products from Shopify
r.get("/", async (req: Request, res: Response) => {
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

    const first = parseInt(req.query.first as string) || 20;
    const after = req.query.after as string;

    const data = await sf(query, { first, after });

    res.json({
      products: data.products.edges.map((edge: any) => ({
        id: edge.node.id,
        title: edge.node.title,
        description: edge.node.description,
        handle: edge.node.handle,
        images: edge.node.images.edges.map((img: any) => ({
          id: img.node.id,
          url: img.node.url,
          altText: img.node.altText
        })),
        variants: edge.node.variants.edges.map((variant: any) => ({
          id: variant.node.id,
          title: variant.node.title,
          price: variant.node.price,
          availableForSale: variant.node.availableForSale
        })),
        priceRange: edge.node.priceRange
      })),
      pageInfo: data.products.pageInfo
    });
  } catch (err) {
    console.error("[/products] error:", err);
    console.error("Error details:", err instanceof Error ? err.message : err);
    res.status(500).json({
      error: "Failed to fetch products",
      details: err instanceof Error ? err.message : "Unknown error"
    });
  }
});

// Get single product by ID
r.get("/:id", async (req: Request, res: Response) => {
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

    const data = await sf(query, { id: productId });

    if (!data.product) {
      return res.status(404).json({ error: "Product not found" });
    }

    res.json({
      id: data.product.id,
      title: data.product.title,
      description: data.product.description,
      handle: data.product.handle,
      images: data.product.images.edges.map((img: any) => ({
        id: img.node.id,
        url: img.node.url,
        altText: img.node.altText
      })),
      variants: data.product.variants.edges.map((variant: any) => ({
        id: variant.node.id,
        title: variant.node.title,
        price: variant.node.price,
        availableForSale: variant.node.availableForSale,
        selectedOptions: variant.node.selectedOptions
      })),
      priceRange: data.product.priceRange,
      options: data.product.options
    });
  } catch (err) {
    console.error("[/products/:id] error:", err);
    res.status(500).json({ error: "Failed to fetch product" });
  }
});

// Search products
r.get("/search/:query", async (req: Request, res: Response) => {
  try {
    const searchQuery = req.params.query;
    const first = parseInt(req.query.first as string) || 20;
    const after = req.query.after as string;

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

    const data = await sf(query, { query: searchQuery, first, after });

    res.json({
      products: data.products.edges.map((edge: any) => ({
        id: edge.node.id,
        title: edge.node.title,
        description: edge.node.description,
        handle: edge.node.handle,
        images: edge.node.images.edges.map((img: any) => ({
          id: img.node.id,
          url: img.node.url,
          altText: img.node.altText
        })),
        variants: edge.node.variants.edges.map((variant: any) => ({
          id: variant.node.id,
          price: variant.node.price,
          availableForSale: variant.node.availableForSale
        })),
        priceRange: edge.node.priceRange
      })),
      pageInfo: data.products.pageInfo
    });
  } catch (err) {
    console.error("[/products/search/:query] error:", err);
    res.status(500).json({ error: "Failed to search products" });
  }
});

export default r;
