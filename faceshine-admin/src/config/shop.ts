import { shopifyNumericId } from "../ui/format";

/** Shopify store handle used for "Open in Shopify" links (admin.shopify.com/store/<handle>). */
export const SHOPIFY_STORE_HANDLE = (import.meta.env.VITE_SHOPIFY_STORE_HANDLE as string | undefined) || "face-shine1";

export function shopifyAdminUrl(kind: "products" | "orders" | "collections" | "customers", gid?: string | null) {
  const base = `https://admin.shopify.com/store/${SHOPIFY_STORE_HANDLE}/${kind}`;
  const id = shopifyNumericId(gid);
  return id ? `${base}/${id}` : base;
}
