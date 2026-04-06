/**
 * Canonical Shopify product id for wishlist keys and API calls.
 */
export function normalizeShopifyProductGid(id: string | undefined | null): string {
  if (id == null || typeof id !== 'string') return '';
  const t = id.trim();
  if (!t) return '';
  if (t.startsWith('gid://shopify/Product/')) return t;
  if (t.startsWith('gid://')) return t;
  if (/^\d+$/.test(t)) return `gid://shopify/Product/${t}`;
  return t;
}
