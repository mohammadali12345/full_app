// app/api/shopify.ts

import { apiFetch } from "./http";
import { endpoints } from "@/config/endpoints";

// ───────────────────────────────────────────────────────────
// Backend toggle (default = false so nothing breaks)
// Set EXPO_PUBLIC_USE_BACKEND=true to try backend first.
// If backend fails, we fall back to direct Shopify requests.
// ───────────────────────────────────────────────────────────
const USE_BACKEND =
    (process.env.EXPO_PUBLIC_USE_BACKEND ?? "false").toLowerCase() === "true";

async function tryBackend<T>(call: () => Promise<T>): Promise<{ ok: true; data: T } | { ok: false }> {
    if (!USE_BACKEND) return { ok: false };
    try {
        const data = await call();
        return { ok: true, data };
    } catch (err) {
        console.warn("[shopify.ts] backend call failed, falling back to Shopify:", err);
        return { ok: false };
    }
}

// ───────────────────────────────────────────────────────────
// Original constants (unchanged)
// ───────────────────────────────────────────────────────────
const SHOPIFY_DOMAIN = "faceshine.me";
const STOREFRONT_ACCESS_TOKEN = "5afd8fecf191e6bf7fa6e240d09e82a7";
const ADMIN_API_ACCESS_TOKEN = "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";
const API_VERSION = "2023-10";

const STOREFRONT_API_URL = `https://${SHOPIFY_DOMAIN}/api/${API_VERSION}/graphql.json`;
const ADMIN_API_URL = `https://${SHOPIFY_DOMAIN}/admin/api/${API_VERSION}`;

// ───────────────────────────────────────────────────────────
// 🛍️ Fetch Products
// ───────────────────────────────────────────────────────────
export const fetchProducts = async () => {
    // 1) Try backend (if enabled)
    const b = await tryBackend(() => apiFetch<any>(endpoints.shopify.products));
    if (b.ok) return b.data;

    // 2) Fallback: direct Shopify
    const query = `
    {
        products(first: 20) {
        edges {
            node {
            id
            title
            description
            images(first: 1) {
                edges { node { url } }
            }
            variants(first: 1) {
                edges { node { id price { amount currencyCode } availableForSale } }
            }
            }
        }
        }
    }`;

    const res = await fetch(STOREFRONT_API_URL, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "X-Shopify-Storefront-Access-Token": STOREFRONT_ACCESS_TOKEN,
        },
        body: JSON.stringify({ query }),
    });

    const json = await res.json();
    return json; // keep your original return shape
};

// ───────────────────────────────────────────────────────────
// 🧾 Fetch Product by ID
// ───────────────────────────────────────────────────────────
export const fetchProductById = async (id: string) => {
    // Ensure the ID is properly encoded for URL
    const encodedId = encodeURIComponent(id);
    const b = await tryBackend(() => apiFetch<any>(endpoints.shopify.productById(encodedId)));
    if (b.ok) return b.data;

    const query = `
    query ($id: ID!) {
        product(id: $id) {
        id
        title
        description
        productType
        tags
        images(first: 10) { edges { node { url } } }
        variants(first: 10) { edges { node { id title price { amount currencyCode } availableForSale } } }
        }
    }`;

    const res = await fetch(STOREFRONT_API_URL, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "X-Shopify-Storefront-Access-Token": STOREFRONT_ACCESS_TOKEN,
        },
        body: JSON.stringify({ query, variables: { id } }),
    });

    return await res.json();
};

// ───────────────────────────────────────────────────────────
// 🖼️ Fetch Banners (Admin)
// ───────────────────────────────────────────────────────────
export const fetchBanners = async () => {
    const b = await tryBackend(() => apiFetch<any>(endpoints.shopify.banners));
    if (b.ok) return b.data;

    const res = await fetch(`${ADMIN_API_URL}/files.json`, {
        headers: {
            "Content-Type": "application/json",
            "X-Shopify-Access-Token": ADMIN_API_ACCESS_TOKEN,
        },
    });

    const json = await res.json();
    return json.files;
};

// ───────────────────────────────────────────────────────────
// 📚 Fetch Categories (Collections)
// ───────────────────────────────────────────────────────────
export const fetchCategories = async () => {
    const b = await tryBackend(() => apiFetch<any>(endpoints.shopify.categories));
    if (b.ok) return b.data;

    const query = `
    {
        collections(first: 10) {
        edges {
            node {
            id
            title
            handle
            products(first: 3) {
                edges { node { id title } }
            }
            }
        }
        }
    }`;

    try {
        const res = await fetch(STOREFRONT_API_URL, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "X-Shopify-Storefront-Access-Token": STOREFRONT_ACCESS_TOKEN,
            },
            body: JSON.stringify({ query }),
        });

        const json = await res.json();
        return json.data.collections.edges.map((edge: any) => edge.node);
    } catch (error) {
        console.error("Error fetching categories:", error);
        return [];
    }
};

// ───────────────────────────────────────────────────────────
// 🧭 Fetch Products by Category (Collection ID)
// ───────────────────────────────────────────────────────────
export const fetchProductsByCategory = async (categoryId: string) => {
    const b = await tryBackend(() =>
        apiFetch<any>(endpoints.shopify.productsByCategory(categoryId))
    );
    if (b.ok) return b.data;

    const query = `
    {
        collection(id: "gid://shopify/Collection/${categoryId}") {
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
        const res = await fetch(`https://${SHOPIFY_DOMAIN}/api/2023-10/graphql.json`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "X-Shopify-Storefront-Access-Token": STOREFRONT_ACCESS_TOKEN,
            },
            body: JSON.stringify({ query }),
        });

        const json = await res.json();
        console.log("Products By Category Response:", json);

        if (json && json.data && json.data.collection) {
            return json.data.collection.products.edges.map((edge: any) => edge.node);
        } else {
            console.error("No products found for this category:", json);
            return [];
        }
    } catch (error) {
        console.error("Error fetching products for category:", error);
        return [];
    }
};

// ───────────────────────────────────────────────────────────
// 🏷️ Fetch Products by Collection Handle
// (keeps your transformed return shape)
// ───────────────────────────────────────────────────────────
export const fetchProductsByHandle = async (handle: string) => {
    const b = await tryBackend(() =>
        apiFetch<any>(endpoints.shopify.productsByHandle(handle))
    );
    if (b.ok) return b.data;

    const query = `
    query {
        collectionByHandle(handle: "${handle}") {
        products(first: 10) {
            edges {
            node {
                id
                title
                images(first: 1) { edges { node { url } } }
                variants(first: 1) {
                edges {
                    node {
                    id
                    price { amount currencyCode }
                    }
                }
                }
            }
            }
        }
        }
    }`;

    try {
        const res = await fetch(STOREFRONT_API_URL, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "X-Shopify-Storefront-Access-Token": STOREFRONT_ACCESS_TOKEN,
            },
            body: JSON.stringify({ query }),
        });

        const json = await res.json();

        if (json.data.collectionByHandle) {
            return json.data.collectionByHandle.products.edges.map((edge: any) => ({
                id: edge.node.id,
                title: edge.node.title,
                price: `$${edge.node.variants.edges[0].node.price.amount}`,
                imageUrl: edge.node.images.edges[0]?.node.url || "https://via.placeholder.com/150",
                variantId: edge.node.variants.edges[0]?.node.id || "",
            }));
        } else {
            return [];
        }
    } catch (error) {
        console.error("Error fetching products by handle:", error);
        return [];
    }
};

// ───────────────────────────────────────────────────────────
// 🛒 Create Shopify Checkout
// ───────────────────────────────────────────────────────────
export async function createShopifyCheckout(
    items: { variantId: string; quantity: number }[]
) {
    const b = await tryBackend(() =>
        apiFetch<{ webUrl: string }>(endpoints.shopify.checkout, {
            method: "POST",
            body: JSON.stringify({ items }),
        })
    );
    if (b.ok) return b.data.webUrl;

    // Fallback: Use Shopify Cart API directly
    const lineItems = items
        .map(
            (item) => `
        { merchandiseId: "${item.variantId}", quantity: ${item.quantity} }
        `
        )
        .join(",");

    const query = `
    mutation {
        cartCreate(input: { lines: [${lineItems}] }) {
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

    const response = await fetch(`https://${SHOPIFY_DOMAIN}/api/${API_VERSION}/graphql.json`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "X-Shopify-Storefront-Access-Token": STOREFRONT_ACCESS_TOKEN,
        },
        body: JSON.stringify({ query }),
    });

    const json = await response.json();

    console.log("Shopify raw response:", JSON.stringify(json, null, 2));

    if (json.errors || json.data?.cartCreate?.userErrors?.length) {
        throw new Error(JSON.stringify(json.errors || json.data.cartCreate.userErrors));
    }

    return json.data.cartCreate.cart.checkoutUrl;
}

// ───────────────────────────────────────────────────────────
// 🔎 Fetch Products With Filters
// (keeps your local filtering logic)
// ───────────────────────────────────────────────────────────
export async function fetchProductsWithFilters(handle: string, filters: any) {
    const b = await tryBackend(() =>
        apiFetch<any>(endpoints.shopify.productsWithFilters(handle), {
            method: "POST",
            body: JSON.stringify(filters),
        })
    );
    if (b.ok) return b.data;

    const query = `
    query {
        collectionByHandle(handle: "${handle}") {
        products(first: 100) {
            edges {
            node {
                id
                title
                productType
                tags
                images(first: 1) { edges { node { url } } }
                variants(first: 1) { edges { node { id price { amount currencyCode } availableForSale } } }
            }
            }
        }
        }
    }`;

    const res = await fetch(`https://${SHOPIFY_DOMAIN}/api/${API_VERSION}/graphql.json`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "X-Shopify-Storefront-Access-Token": STOREFRONT_ACCESS_TOKEN,
        },
        body: JSON.stringify({ query }),
    });

    const json = await res.json();
    const products =
        json.data.collectionByHandle?.products.edges.map((edge: any) => ({
            id: edge.node.id,
            title: edge.node.title,
            category: edge.node.productType?.toLowerCase() || "",
            tags: edge.node.tags.map((t: string) => t.toLowerCase()),
            price: `$${edge.node.variants.edges[0]?.node.price.amount || "0.00"}`,
            rating: Math.floor(Math.random() * 5) + 1,
            imageUrl: edge.node.images.edges[0]?.node.url,
            variantId: edge.node.variants.edges[0]?.node.id, // ✅ Include variant ID
            availableForSale: edge.node.variants.edges[0]?.node.availableForSale, // ✅ Include availability
            variants: edge.node.variants.edges.map((v: any) => ({ // ✅ Include variants array
                id: v.node.id,
                title: v.node.title || 'Default',
                price: v.node.price,
                availableForSale: v.node.availableForSale
            }))
        })) || [];

    return products.filter((p: any) => {
        const price = parseFloat(p.price.replace("$", ""));
        if (price < filters.priceRange[0] || price > filters.priceRange[1]) return false;
        if (filters.category && p.category !== filters.category) return false;
        if (filters.tags.length && !filters.tags.some((tag: string) => p.tags.includes(tag)))
            return false;
        if (filters.rating > 0 && p.rating < filters.rating) return false;
        return true;
    });
}
