// One rule for variant availability, card prices and quick add (matches backend lib/productAvailability.ts):
// - a product can be bought when any variant can be bought (Shopify's availableForSale);
// - when purchasable variants have different prices the card shows "From $<lowest>" and quick add opens
//   the product page so the customer picks the size (never a silent guess);
// - otherwise quick add uses the backend's variantId when it is purchasable, else the first purchasable one.

export type VariantLike = {
  id?: string | null;
  title?: string | null;
  availableForSale?: boolean | null;
  price?: { amount?: string | number | null; currencyCode?: string | null } | string | number | null;
};

type ProductLike = {
  id?: string;
  availableForSale?: boolean | null;
  variantId?: string | null;
  variants?: unknown;
};

export function variantsOf(product: ProductLike | null | undefined): VariantLike[] {
  const v = product?.variants as any;
  const list: any[] = Array.isArray(v) ? v : Array.isArray(v?.edges) ? v.edges.map((e: any) => e?.node) : [];
  return list.filter((x): x is VariantLike => Boolean(x && x.id));
}

export function variantAmount(v: VariantLike | null | undefined): number {
  const p: any = v?.price;
  const raw = p && typeof p === 'object' ? p.amount : p;
  const n = typeof raw === 'number' ? raw : parseFloat(String(raw ?? '').replace(/[^0-9.\-]/g, ''));
  return Number.isFinite(n) ? n : NaN;
}

function currencyOf(v: VariantLike | null | undefined): string {
  const p: any = v?.price;
  return (p && typeof p === 'object' && p.currencyCode) || 'USD';
}

/** Variants that can be bought. When no variant carries a flag, all are treated as candidates. */
export function purchasableVariants(product: ProductLike | null | undefined): VariantLike[] {
  const vs = variantsOf(product);
  const known = vs.some((v) => typeof v.availableForSale === 'boolean');
  return known ? vs.filter((v) => v.availableForSale === true) : vs;
}

export type PriceRange = { min: number; max: number; currencyCode: string; varies: boolean } | null;

/** Lowest/highest purchasable price; null when no priced variant is known. */
export function priceRangeOf(product: ProductLike | null | undefined): PriceRange {
  const pool = purchasableVariants(product).filter((v) => Number.isFinite(variantAmount(v)));
  if (!pool.length) return null;
  let min = pool[0]!;
  let max = pool[0]!;
  for (const v of pool) {
    if (variantAmount(v) < variantAmount(min)) min = v;
    if (variantAmount(v) > variantAmount(max)) max = v;
  }
  const lo = variantAmount(min);
  const hi = variantAmount(max);
  return { min: lo, max: hi, currencyCode: currencyOf(min), varies: Math.abs(hi - lo) > 0.004 };
}

export type QuickAddDecision =
  | { action: 'add'; variantId: string | null; priceAmount: number | null; currencyCode: string }
  | { action: 'choose' }
  | { action: 'sold_out' };

export function decideQuickAdd(product: ProductLike | null | undefined): QuickAddDecision {
  if (product?.availableForSale === false) return { action: 'sold_out' };
  const vs = variantsOf(product);
  if (!vs.length) return { action: 'add', variantId: product?.variantId ?? null, priceAmount: null, currencyCode: 'USD' };

  const known = vs.some((v) => typeof v.availableForSale === 'boolean');
  const pool = purchasableVariants(product);
  if (known && pool.length === 0) {
    // Shopify says the product can be bought, but not via the variants we have: let the customer pick.
    return product?.availableForSale === true ? { action: 'choose' } : { action: 'sold_out' };
  }
  if (priceRangeOf(product)?.varies) return { action: 'choose' };

  const preferred = pool.find((v) => v.id === product?.variantId) ?? pool[0]!;
  const amount = variantAmount(preferred);
  return {
    action: 'add',
    variantId: String(preferred.id),
    priceAmount: Number.isFinite(amount) ? amount : null,
    currencyCode: currencyOf(preferred),
  };
}

/** Product page: variant to select first (requested one if purchasable, else first purchasable, else first). */
export function initialVariant<T extends VariantLike>(variants: T[], preferredId?: string | null): T | null {
  if (!variants.length) return null;
  const preferred = preferredId ? variants.find((v) => v.id === preferredId) : undefined;
  if (preferred && preferred.availableForSale !== false) return preferred;
  return variants.find((v) => v.availableForSale !== false) ?? variants[0] ?? null;
}

/**
 * Product page option chips: can this value be bought together with the other current choices?
 * `variants` need selectedOptions [{ name, value }].
 */
export function isOptionValuePurchasable(
  variants: Array<VariantLike & { selectedOptions?: Array<{ name: string; value: string }> | null }>,
  selected: Record<string, string>,
  optionName: string,
  value: string
): boolean {
  const want = { ...selected, [optionName]: value };
  const matches = variants.filter((v) =>
    Object.entries(want).every(([n, val]) => (v.selectedOptions ?? []).some((o) => o.name === n && o.value === val))
  );
  if (matches.length) return matches.some((v) => v.availableForSale !== false);
  // No exact combination: purchasable if any variant with this value can be bought.
  return variants.some(
    (v) => v.availableForSale !== false && (v.selectedOptions ?? []).some((o) => o.name === optionName && o.value === value)
  );
}
