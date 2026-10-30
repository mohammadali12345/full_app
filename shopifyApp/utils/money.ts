import type { StyleProp, TextStyle } from 'react-native';

export type MoneyInput = {
  price?: string;
  compareAtPrice?: string | null;
  priceAmount?: string | number | null;
  compareAtPriceAmount?: string | number | null;
  currencyCode?: string;
  variants?: unknown;
};

export function parseMoneyAmount(amount: string | number | null | undefined): number {
  if (amount === null || amount === undefined) return NaN;
  const n = typeof amount === 'number' ? amount : parseFloat(String(amount).replace(/[^0-9.-]/g, ''));
  return Number.isFinite(n) ? n : NaN;
}

/** Format a numeric amount with exactly two decimal places (USD-style prefix when currency is USD). */
export function formatMoney(
  amount: string | number | null | undefined,
  currencyCode = 'USD'
): string {
  const n = parseMoneyAmount(amount);
  const safe = Number.isFinite(n) ? n : 0;
  return currencyCode === 'USD'
    ? `$${safe.toFixed(2)}`
    : `${safe.toFixed(2)} ${currencyCode}`;
}

export type ShopifyMoney = {
  amount?: string | number | null;
  currencyCode?: string | null;
} | null | undefined;

/** Format Shopify `{ amount, currencyCode }` money for display (2 decimals, preserves currency). */
export function formatShopifyMoney(money: ShopifyMoney): string {
  const currencyCode = money?.currencyCode ?? 'USD';
  if (money?.amount == null || money.amount === '') {
    return formatMoney(0, currencyCode);
  }
  return formatMoney(money.amount, currencyCode);
}

/** Order line item unit price from `price` or fallback `variant.price`. */
export function formatOrderLineItemPrice(item: {
  price?: ShopifyMoney;
  variant?: { price?: ShopifyMoney };
}): string {
  const primary = item?.price;
  const money =
    primary?.amount != null && String(primary.amount).trim() !== ''
      ? primary
      : item?.variant?.price;
  return formatShopifyMoney(money);
}

/** Re-format an existing price string (e.g. "$22" → "$22.00"). */
export function formatMoneyFromString(price: string | undefined | null): string {
  if (!price?.trim()) return '$0.00';
  const currencyMatch = price.match(/\b([A-Z]{3})\b/);
  const currency = currencyMatch?.[1] ?? 'USD';
  const amount = parseMoneyAmount(price);
  if (!Number.isFinite(amount)) return price;
  return formatMoney(amount, currency);
}

function variantNodeFromProduct(input: MoneyInput): any | null {
  const v = input.variants as any;
  if (Array.isArray(v) && v.length > 0) return v[0];
  if (v?.edges?.[0]?.node) return v.edges[0].node;
  return null;
}

function pricingFromVariantNode(vNode: any, currencyFallback = 'USD') {
  const amount = vNode?.price?.amount ?? vNode?.price;
  const currencyCode = vNode?.price?.currencyCode ?? currencyFallback;
  const priceNum = parseMoneyAmount(amount);
  const compareRaw = vNode?.compareAtPrice?.amount ?? null;
  const compareNum = compareRaw != null ? parseMoneyAmount(compareRaw) : NaN;
  const hasCompare =
    compareRaw != null && Number.isFinite(compareNum) && compareNum > priceNum;
  return {
    current: formatMoney(priceNum, currencyCode),
    compareAt: hasCompare ? formatMoney(compareRaw, currencyCode) : null,
  };
}

/** Resolve display prices from API product rows or GraphQL-shaped nodes. */
export function resolveProductDisplayPrices(input: MoneyInput): {
  current: string;
  compareAt: string | null;
} {
  if (input.compareAtPrice?.trim()) {
    return {
      current: formatMoneyFromString(input.price ?? '$0.00'),
      compareAt: formatMoneyFromString(input.compareAtPrice),
    };
  }

  const currency = input.currencyCode ?? 'USD';
  const priceNum = parseMoneyAmount(input.priceAmount ?? input.price);
  const compareNum = parseMoneyAmount(input.compareAtPriceAmount);
  if (Number.isFinite(priceNum)) {
    const hasCompare =
      input.compareAtPriceAmount != null &&
      Number.isFinite(compareNum) &&
      compareNum > priceNum;
    return {
      current: formatMoney(priceNum, currency),
      compareAt: hasCompare ? formatMoney(compareNum, currency) : null,
    };
  }

  const vNode = variantNodeFromProduct(input);
  if (vNode) return pricingFromVariantNode(vNode, currency);

  return {
    current: formatMoneyFromString(input.price ?? '$0.00'),
    compareAt: null,
  };
}

export type ProductPriceSize = 'xs' | 'sm' | 'md' | 'lg';

/** Normalize listing API rows to formatted price + optional compare-at fields. */
export function enrichListingProductFromApi(item: any): MoneyInput & { price: string } {
  const currencyCode = item?.currencyCode ?? 'USD';
  if (item?.priceAmount != null || item?.compareAtPriceAmount != null || item?.compareAtPrice) {
    const resolved = resolveProductDisplayPrices({
      price: item.price,
      compareAtPrice: item.compareAtPrice,
      priceAmount: item.priceAmount,
      compareAtPriceAmount: item.compareAtPriceAmount,
      currencyCode,
      variants: item.variants,
    });
    return {
      price: resolved.current,
      compareAtPrice: resolved.compareAt,
      priceAmount: item.priceAmount,
      compareAtPriceAmount: item.compareAtPriceAmount,
      currencyCode,
      variants: item.variants,
    };
  }

  const v0 = variantNodeFromProduct(item);
  const resolved = resolveProductDisplayPrices({
    price: item?.price,
    currencyCode,
    variants: v0 ? [v0] : item?.variants,
  });
  return {
    price: resolved.current,
    compareAtPrice: resolved.compareAt,
    currencyCode,
    variants: item?.variants,
  };
}

export function productPriceTextStyles(size: ProductPriceSize): {
  compare: StyleProp<TextStyle>;
  current: StyleProp<TextStyle>;
} {
  const sizes = {
    xs: { compare: 11, current: 12 },
    sm: { compare: 12, current: 13 },
    md: { compare: 13, current: 16 },
    lg: { compare: 15, current: 22 },
  } as const;
  const s = sizes[size];
  return {
    compare: {
      fontSize: s.compare,
      fontWeight: '500',
      color: '#9CA3AF',
      textDecorationLine: 'line-through',
      marginRight: 6,
    },
    current: {
      fontSize: s.current,
      fontWeight: '700',
      color: '#111827',
    },
  };
}
