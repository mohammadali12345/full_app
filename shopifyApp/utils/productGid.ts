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

/** Numeric product id for matching when list/API use slightly different GID strings. */
export function shopifyProductNumericId(id: string | undefined | null): string {
  const n = normalizeShopifyProductGid(id);
  if (!n) return '';
  const m = n.match(/\/Product\/(\d+)\s*$/i);
  return m ? m[1] : n;
}

export function sameShopifyProductId(
  a: string | undefined | null,
  b: string | undefined | null
): boolean {
  const na = shopifyProductNumericId(a);
  const nb = shopifyProductNumericId(b);
  if (na && nb && na === nb) return true;
  const ga = normalizeShopifyProductGid(a);
  const gb = normalizeShopifyProductGid(b);
  return ga !== '' && gb !== '' && ga === gb;
}
