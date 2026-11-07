// Bag pricing helpers. Shopify calculates prices and discounts (backend POST /shopify/cart/summary);
// these helpers only read that answer, build requests and recognise the "sold out" checkout error.

export type CartSummaryLine = {
  variantId: string;
  title: string;
  quantity: number;
  unitPrice: string;
  compareAtUnitPrice: string | null;
  lineSubtotal: string;
  lineTotal: string;
  available: boolean;
};

export type CartSummary = {
  currencyCode: string;
  subtotal: string;
  discounts: Array<{ label: string; amount: string }>;
  discountTotal: string;
  total: string;
  totalIsEstimated: boolean;
  discountCode: { code: string; applicable: boolean } | null;
  lines: CartSummaryLine[];
  unavailableVariantIds: string[];
  warnings: string[];
  checkoutNote: string;
};

type BagLine = { variantId: string; quantity: number; price?: string };

/** Lines the backend can price: valid Shopify variant ids with a positive quantity. */
export function summaryItems(cart: BagLine[]): Array<{ variantId: string; quantity: number }> {
  return cart
    .filter((l) => typeof l.variantId === 'string' && l.variantId.startsWith('gid://shopify/ProductVariant/'))
    .map((l) => ({ variantId: l.variantId, quantity: Math.max(1, Math.floor(Number(l.quantity)) || 1) }));
}

/** Stable key: refresh the Shopify summary only when lines, quantities or the code change. */
export function summaryKey(cart: BagLine[], code: string | null): string {
  const items = summaryItems(cart)
    .map((l) => `${l.variantId}x${l.quantity}`)
    .sort()
    .join('|');
  return `${items}#${(code ?? '').trim().toLowerCase()}`;
}

/** Fallback when Shopify cannot be reached: the app's own unit prices (clearly labelled as estimated). */
export function localEstimate(cart: BagLine[]): number {
  return cart.reduce((sum, l) => {
    const n = parseFloat(String(l.price ?? '').replace(/[^0-9.\-]/g, ''));
    return sum + (Number.isFinite(n) ? n : 0) * (Number(l.quantity) || 0);
  }, 0);
}

/**
 * Variant ids refused at checkout because they can no longer be bought.
 * Backend answers 422 { code: "ITEMS_UNAVAILABLE", unavailableVariantIds } (409 accepted for safety).
 */
export function unavailableIdsFromError(error: unknown): string[] | null {
  const e = error as { status?: number; details?: any } | null;
  if (!e || (e.status !== 422 && e.status !== 409)) return null;
  const d = e.details;
  if (!d || d.code !== 'ITEMS_UNAVAILABLE') return null;
  return Array.isArray(d.unavailableVariantIds) ? d.unavailableVariantIds.map(String) : [];
}

export function summaryLineFor(summary: CartSummary | null, variantId: string): CartSummaryLine | null {
  return summary?.lines.find((l) => l.variantId === variantId) ?? null;
}
