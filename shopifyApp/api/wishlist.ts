import { apiFetch } from "./http";
import { endpoints } from "@/config/endpoints";

export interface WishlistItem {
    id: string;
    productGid: string;
    title?: string;
    imageUrl?: string;
    price?: string;
    currencyCode?: string;
    availableForSale?: boolean;
    addedAt: string;
}

export interface WishlistResponse {
    wishlist: WishlistItem[];
}

export async function getWishlist(): Promise<WishlistResponse> {
    return apiFetch<WishlistResponse>(endpoints.wishlist.list);
}

export async function addToWishlist(params: {
    productGid: string;
    title?: string;
    imageUrl?: string;
    price?: string;
}): Promise<{ message: string; item: WishlistItem }> {
    return apiFetch<{ message: string; item: WishlistItem }>(endpoints.wishlist.add, {
        method: "POST",
        body: JSON.stringify(params),
    });
}

export async function removeFromWishlist(productGid: string): Promise<{ message: string }> {
    return apiFetch<{ message: string }>(endpoints.wishlist.remove, {
        method: "POST",
        body: JSON.stringify({ productGid }),
    });
}

export async function checkWishlistStatus(productGid: string): Promise<{ inWishlist: boolean }> {
    return apiFetch<{ inWishlist: boolean }>(endpoints.wishlist.check(productGid));
}

export async function syncWishlist(items: Array<{ productGid: string; title?: string; imageUrl?: string; price?: string }>): Promise<{ message: string; synced: WishlistItem[]; errors?: Array<{ productGid: string; error: string }> }> {
    return apiFetch<{ message: string; synced: WishlistItem[]; errors?: Array<{ productGid: string; error: string }> }>(endpoints.wishlist.sync, {
        method: "POST",
        body: JSON.stringify({ items }),
    });
}