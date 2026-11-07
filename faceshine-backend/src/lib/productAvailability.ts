// One availability + pricing rule for every product listing (home, search, collections, wishlist…).
// The mobile app has the same rule in shopifyApp/utils/productAvailability.ts; keep them in sync.
//
// Rules
// - A product is available when Shopify says at least one variant is purchasable. Shopify's
//   availableForSale already accounts for inventory policy ("continue selling when out of stock"),
//   so inventory quantities are never used here.
// - The listing price and the default variant (used by quick add-to-cart) come from the FIRST purchasable
//   variant in the merchant's order, so products whose first variant is in stock behave exactly as before;
//   only a sold-out first variant is skipped. The button adds what the price shows.
//   (The published app has no "From $X" label, so the cheapest price alone could mislead; minPrice,
//   maxPrice and priceVaries are still returned for a future "From" label.)
// - Prices of unavailable variants are used only when nothing is purchasable.
// - When the fetched variants are all unavailable but Shopify says the product is available (more
//   variants than fetched), there is no default and the app opens the product page.

export type Money = { amount?: string | number | null; currencyCode?: string | null } | null | undefined;

export type VariantLike = {
  id?: string | null;
  title?: string | null;
  availableForSale?: boolean | null;
  price?: Money;
  compareAtPrice?: Money;
};

export type ProductLike = {
  availableForSale?: boolean | null;
  variants?: { edges?: Array<{ node?: VariantLike | null } | null> | null } | VariantLike[] | null;
};

export type AvailabilitySummary = {
  availableForSale: boolean;
  defaultVariant: VariantLike | null;
  /** Variant whose price (and compare-at price) the listing shows. */
  priceVariant: VariantLike | null;
  /** Lowest purchasable price (or lowest overall when nothing is purchasable); for a future "From $X". */
  minPrice: { amount: string; currencyCode: string } | null;
  maxPrice: { amount: string; currencyCode: string } | null;
  /** True when purchasable variants have different prices: show "From $X". */
  priceVaries: boolean;
  variantCount: number;
  availableVariantCount: number;
};

function amountOf(m: Money): number {
  const n = typeof m?.amount === "number" ? m.amount : parseFloat(String(m?.amount ?? ""));
  return Number.isFinite(n) ? n : NaN;
}

export function variantsOf(product: ProductLike): VariantLike[] {
  const v = product.variants;
  const list = Array.isArray(v) ? v : (v?.edges ?? []).map((e) => e?.node ?? null);
  return list.filter((x): x is VariantLike => Boolean(x && x.id));
}

export function summarizeAvailability(product: ProductLike): AvailabilitySummary {
  const variants = variantsOf(product);
  const purchasable = variants.filter((v) => v.availableForSale === true);
  const anyVariantFlag = variants.some((v) => typeof v.availableForSale === "boolean");

  // Product-level flag is Shopify's "any variant purchasable" and covers variants beyond the fetched page.
  const availableForSale =
    typeof product.availableForSale === "boolean"
      ? product.availableForSale
      : anyVariantFlag
        ? purchasable.length > 0
        : false; // no data at all: never claim it can be bought

  const priced = (purchasable.length ? purchasable : variants).filter((v) => Number.isFinite(amountOf(v.price)));
  let cheapest: VariantLike | null = null;
  let maxV: VariantLike | null = null;
  for (const v of priced) {
    if (!cheapest || amountOf(v.price) < amountOf(cheapest.price)) cheapest = v;
    if (!maxV || amountOf(v.price) > amountOf(maxV.price)) maxV = v;
  }
  const money = (v: VariantLike | null) =>
    v ? { amount: String(v.price?.amount ?? "0"), currencyCode: v.price?.currencyCode || "USD" } : null;

  const firstPurchasable = purchasable[0] ?? null;
  const defaultVariant = availableForSale
    ? purchasable.length
      ? firstPurchasable
      : variants.length === 0 || !anyVariantFlag
        ? (variants[0] ?? null) // only product-level data: keep the old behaviour
        : null
    : (variants[0] ?? null);

  return {
    availableForSale,
    defaultVariant,
    priceVariant: firstPurchasable ?? variants[0] ?? null,
    minPrice: money(cheapest),
    maxPrice: money(maxV),
    priceVaries: Boolean(cheapest && maxV && amountOf(cheapest.price) !== amountOf(maxV.price)),
    variantCount: variants.length,
    availableVariantCount: purchasable.length,
  };
}

/** Smaller variant page for queries that fan out over many collections (product flag still covers the rest). */
export const COMPACT_LISTING_VARIANT_FIELDS = `variants(first: 10) { edges { node { id title availableForSale price { amount currencyCode } compareAtPrice { amount currencyCode } } } }`;

/** Variant connection fields every listing query must request so the rule above has its inputs. */
export const LISTING_VARIANT_FIELDS = `variants(first: 20) { edges { node { id title availableForSale price { amount currencyCode } compareAtPrice { amount currencyCode } } } }`;
