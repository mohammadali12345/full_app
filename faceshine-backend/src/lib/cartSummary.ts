// Shopify-calculated bag summary. Shopify stays the source of truth: prices, automatic discounts
// (percentage, fixed, collection, Buy X Get Y) and discount codes come from a Storefront cart.
// Nothing here calculates a discount; it only adds up and labels what Shopify returned.

type Money = { amount?: string | number | null; currencyCode?: string | null } | null | undefined;

const num = (m: Money) => {
  const n = typeof m?.amount === "number" ? m.amount : parseFloat(String(m?.amount ?? ""));
  return Number.isFinite(n) ? n : 0;
};
const round = (n: number) => Math.round(n * 100) / 100;
const str = (n: number) => round(n).toFixed(2);

export const CART_SUMMARY_FIELDS = `
  id
  checkoutUrl
  cost {
    subtotalAmount { amount currencyCode }
    totalAmount { amount currencyCode }
    totalAmountEstimated
  }
  discountCodes { code applicable }
  lines(first: 100) {
    edges {
      node {
        quantity
        merchandise {
          ... on ProductVariant {
            id
            title
            availableForSale
            product { title }
          }
        }
        cost {
          amountPerQuantity { amount currencyCode }
          compareAtAmountPerQuantity { amount currencyCode }
          subtotalAmount { amount currencyCode }
          totalAmount { amount currencyCode }
        }
        discountAllocations {
          discountedAmount { amount currencyCode }
          ... on CartAutomaticDiscountAllocation { title }
          ... on CartCodeDiscountAllocation { code }
        }
      }
    }
  }
`;

export type CartSummary = {
  currencyCode: string;
  /** Sum of Shopify line prices before discounts. */
  subtotal: string;
  /** Discounts Shopify applied, labelled with the automatic discount title or the code. */
  discounts: Array<{ label: string; amount: string }>;
  discountTotal: string;
  /** Shopify's own total (before shipping; taxes may be estimated). */
  total: string;
  totalIsEstimated: boolean;
  discountCode: { code: string; applicable: boolean } | null;
  lines: Array<{
    variantId: string;
    title: string;
    quantity: number;
    unitPrice: string;
    compareAtUnitPrice: string | null;
    lineSubtotal: string;
    lineTotal: string;
    available: boolean;
  }>;
  unavailableVariantIds: string[];
  warnings: string[];
  checkoutNote: string;
};

export const CHECKOUT_NOTE =
  "Shipping, taxes and free-shipping offers are calculated at checkout. Shopify confirms the final total there.";

/** Pure mapping from a Storefront cart (+ variants refused before cart creation) to the app summary. */
export function summarizeShopifyCart(
  cart: any,
  unavailableVariantIds: string[] = [],
  requestedCode: string | null = null,
  warnings: string[] = []
): CartSummary {
  const lineNodes: any[] = (cart?.lines?.edges ?? []).map((e: any) => e?.node).filter(Boolean);
  const currencyCode =
    cart?.cost?.totalAmount?.currencyCode || lineNodes[0]?.cost?.totalAmount?.currencyCode || "USD";

  const labelled = new Map<string, number>();
  let gross = 0;
  const lines = lineNodes.map((n) => {
    gross += num(n.cost?.subtotalAmount);
    for (const a of n.discountAllocations ?? []) {
      const label = a?.title || (a?.code ? `Code ${String(a.code).toUpperCase()}` : "Discount");
      labelled.set(label, (labelled.get(label) ?? 0) + num(a?.discountedAmount));
    }
    const compare = n.cost?.compareAtAmountPerQuantity;
    return {
      variantId: String(n.merchandise?.id ?? ""),
      title: [n.merchandise?.product?.title, n.merchandise?.title !== "Default Title" ? n.merchandise?.title : null]
        .filter(Boolean)
        .join(" - "),
      quantity: Number(n.quantity) || 0,
      unitPrice: str(num(n.cost?.amountPerQuantity)),
      compareAtUnitPrice: compare && num(compare) > num(n.cost?.amountPerQuantity) ? str(num(compare)) : null,
      lineSubtotal: str(num(n.cost?.subtotalAmount)),
      lineTotal: str(num(n.cost?.totalAmount)),
      available: n.merchandise?.availableForSale !== false,
    };
  });

  const total = lineNodes.length ? num(cart?.cost?.totalAmount) : 0;
  const labelledSum = [...labelled.values()].reduce((a, b) => a + b, 0);
  // Shopify's total already includes every discount. If it is below the gross subtotal by more than the
  // labelled line discounts, the rest is an order-level discount Shopify did not itemise in this API version.
  const impliedDiscount = gross - total;
  const discounts = [...labelled.entries()].map(([label, amount]) => ({ label, amount: str(amount) }));
  if (impliedDiscount - labelledSum > 0.009) {
    discounts.push({ label: "Order discount", amount: str(impliedDiscount - labelledSum) });
  }
  const discountTotal = Math.max(labelledSum, impliedDiscount > 0 ? impliedDiscount : 0);

  const code = requestedCode
    ? (cart?.discountCodes ?? []).find((d: any) => String(d?.code).toLowerCase() === requestedCode.toLowerCase()) ?? {
        code: requestedCode,
        applicable: false,
      }
    : null;

  return {
    currencyCode,
    subtotal: str(gross),
    discounts,
    discountTotal: str(discountTotal),
    total: str(total),
    totalIsEstimated: Boolean(cart?.cost?.totalAmountEstimated),
    discountCode: code ? { code: String(code.code), applicable: Boolean(code.applicable) } : null,
    lines,
    unavailableVariantIds,
    warnings,
    checkoutNote: CHECKOUT_NOTE,
  };
}
