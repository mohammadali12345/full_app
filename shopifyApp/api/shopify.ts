// app/api/shopify.ts

import { apiFetch } from "./http";
import { endpoints } from "@/config/endpoints";
import { logger } from "@/utils/logger";

const BACKEND_ERROR_MESSAGE =
    "Unable to reach the store right now. Please try again in a moment.";

async function callBackend<T>(label: string, fn: () => Promise<T>): Promise<T> {
    try {
        return await fn();
    } catch (error) {
        logger.error(`[shopify.api] ${label} failed`, error);
        throw new Error(BACKEND_ERROR_MESSAGE);
    }
}

// ───────────────────────────────────────────────────────────
// 🛍️ Fetch Products
// ───────────────────────────────────────────────────────────
export const fetchProducts = async () =>
    callBackend("fetchProducts", () =>
        apiFetch<any>(endpoints.shopify.products)
    );

// ───────────────────────────────────────────────────────────
// 🧾 Fetch Product by ID
// ───────────────────────────────────────────────────────────
export const fetchProductById = async (id: string) => {
    const encodedId = encodeURIComponent(id);
    return callBackend("fetchProductById", () =>
        apiFetch<any>(endpoints.shopify.productById(encodedId))
    );
};

// ───────────────────────────────────────────────────────────
// 🖼️ Fetch Banners (Admin)
// ───────────────────────────────────────────────────────────
export const fetchBanners = async () =>
    callBackend("fetchBanners", () => apiFetch<any>(endpoints.shopify.banners));

// ───────────────────────────────────────────────────────────
// 📚 Fetch Categories (Collections)
// ───────────────────────────────────────────────────────────
export const fetchCategories = async (productsPerCollection: number = 3, collectionsLimit: number = 6) =>
    callBackend("fetchCategories", () => apiFetch<any>(`${endpoints.shopify.categories}?products=${productsPerCollection}&collections=${collectionsLimit}`));

// ───────────────────────────────────────────────────────────
// 📦 Fetch All Collection Products (with pagination)
// ───────────────────────────────────────────────────────────
export const fetchAllCollectionProducts = async (limit: number = 30, after?: string) => {
    const url = `${endpoints.shopify.allCollectionProducts}${limit ? `?limit=${limit}` : ''}${after ? `&after=${encodeURIComponent(after)}` : ''}`;
    return callBackend("fetchAllCollectionProducts", () =>
        apiFetch<any>(url)
    );
};

// ───────────────────────────────────────────────────────────
// 🧭 Fetch Products by Category (Collection ID)
// ───────────────────────────────────────────────────────────
export const fetchProductsByCategory = async (categoryId: string) => {
    const encodedId = encodeURIComponent(categoryId);
    return callBackend("fetchProductsByCategory", () =>
        apiFetch<any>(endpoints.shopify.productsByCategory(encodedId))
    );
};

// ───────────────────────────────────────────────────────────
// 🏷️ Fetch Products by Collection Handle
// ───────────────────────────────────────────────────────────
export const fetchProductsByHandle = async (handle: string) => {
    const encodedHandle = encodeURIComponent(handle);
    return callBackend("fetchProductsByHandle", () =>
        apiFetch<any>(endpoints.shopify.productsByHandle(encodedHandle))
    );
};

// ───────────────────────────────────────────────────────────
// 🛒 Create Shopify Checkout
// ───────────────────────────────────────────────────────────
export async function createShopifyCheckout(
    items: { variantId: string; quantity: number }[],
    userEmail?: string | null // Optional: logged-in user's email for order matching
) {
    const validItems = items
        .map((item) => ({
            variantId: item.variantId,
            quantity: Number(item.quantity) || 1,
        }))
        .filter(
            (item) =>
                typeof item.variantId === "string" &&
                item.variantId.startsWith("gid://shopify/ProductVariant/") &&
                item.quantity > 0
        );

    if (!validItems.length) {
        throw new Error("No valid Shopify variants supplied for checkout.");
    }

    return callBackend("createShopifyCheckout", () =>
        apiFetch<{ webUrl: string }>(endpoints.shopify.checkout, {
            method: "POST",
            body: JSON.stringify({ 
                items: validItems,
                ...(userEmail ? { userEmail } : {}),
            }),
        })
    ).then((res) => res.webUrl);
}

// ───────────────────────────────────────────────────────────
// 🔎 Fetch Products With Filters
// ───────────────────────────────────────────────────────────
export async function fetchProductsWithFilters(handle: string, filters: any) {
    const encodedHandle = encodeURIComponent(handle);
    return callBackend("fetchProductsWithFilters", () =>
        apiFetch<any>(endpoints.shopify.productsWithFilters(encodedHandle), {
            method: "POST",
            body: JSON.stringify(filters),
        })
    );
}

// ───────────────────────────────────────────────────────────
// 🔍 Search products
// ───────────────────────────────────────────────────────────
export async function searchProducts(query: string) {
    return callBackend("searchProducts", () =>
        apiFetch<any>(endpoints.shopify.search(query))
    );
}
