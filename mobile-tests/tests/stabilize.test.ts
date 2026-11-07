import { describe, expect, it, vi } from "vitest";
import {
  decideQuickAdd,
  initialVariant,
  isOptionValuePurchasable,
  priceRangeOf,
  purchasableVariants,
} from "@/utils/variantPricing";
import { localEstimate, summaryItems, summaryKey, summaryLineFor, unavailableIdsFromError } from "@/utils/cartPricing";
import { buildDefaultOptionSelection } from "@/utils/productDetailHelpers";

vi.mock("@/api/shopify", () => ({ fetchProductById: vi.fn() }));
vi.mock("@/utils/logger", () => ({ logger: { error: vi.fn(), warn: vi.fn(), debug: vi.fn(), log: vi.fn() } }));

const V = (id: string) => `gid://shopify/ProductVariant/${id}`;
const v = (id: string, amount: string, availableForSale?: boolean) => ({
  id: V(id),
  title: id,
  availableForSale,
  price: { amount, currencyCode: "USD" },
});

describe("decideQuickAdd (cards)", () => {
  it("reported bug: 100 ml sold out, 30 ml in stock -> adds 30 ml at its price", () => {
    const d = decideQuickAdd({ availableForSale: true, variantId: V("30ml"), variants: [v("100ml", "25.00", false), v("30ml", "10.00", true)] });
    expect(d).toEqual({ action: "add", variantId: V("30ml"), priceAmount: 10, currencyCode: "USD" });
  });

  it("never adds a sold-out variant even if the listing's variantId points at one", () => {
    const d = decideQuickAdd({ availableForSale: true, variantId: V("100ml"), variants: [v("100ml", "25.00", false), v("30ml", "25.00", true)] });
    expect(d).toMatchObject({ action: "add", variantId: V("30ml") });
  });

  it("in-stock sizes with different prices -> opens the product page to choose", () => {
    expect(decideQuickAdd({ availableForSale: true, variants: [v("50ml", "20.00", true), v("10ml", "3.50", true)] })).toEqual({ action: "choose" });
  });

  it("everything sold out -> sold_out; product flag false -> sold_out", () => {
    expect(decideQuickAdd({ availableForSale: false, variants: [v("a", "5", true)] })).toEqual({ action: "sold_out" });
    expect(decideQuickAdd({ variants: [v("a", "5", false), v("b", "6", false)] })).toEqual({ action: "sold_out" });
  });

  it("product available but no fetched variant is -> choose on the product page", () => {
    expect(decideQuickAdd({ availableForSale: true, variants: [v("a", "5", false)] })).toEqual({ action: "choose" });
  });

  it("no variant data (older endpoints) -> keeps the listing's variantId", () => {
    expect(decideQuickAdd({ availableForSale: true, variantId: V("x") })).toMatchObject({ action: "add", variantId: V("x") });
  });

  it("accepts GraphQL edges and string prices", () => {
    const d = decideQuickAdd({ availableForSale: true, variants: { edges: [{ node: { id: V("e"), availableForSale: true, price: "$12.00" } }] } });
    expect(d).toMatchObject({ action: "add", variantId: V("e"), priceAmount: 12 });
  });
});

describe("priceRangeOf (From $X)", () => {
  it("uses only purchasable sizes", () => {
    expect(priceRangeOf({ variants: [v("a", "5.00", false), v("b", "12.00", true), v("c", "20.00", true)] })).toMatchObject({ min: 12, max: 20, varies: true });
  });
  it("same price for all in-stock sizes -> no From label", () => {
    expect(priceRangeOf({ variants: [v("a", "29.00", true), v("b", "29.00", true), v("c", "21.00", false)] })?.varies).toBe(false);
  });
  it("no flags -> all variants count", () => {
    expect(purchasableVariants({ variants: [v("a", "1"), v("b", "2")] })).toHaveLength(2);
  });
});

describe("product page", () => {
  const product = {
    options: [{ name: "Size", values: ["30 ml", "50 ml", "100 ml"] }],
    variants: {
      edges: [
        { node: { ...v("30", "10", false), selectedOptions: [{ name: "Size", value: "30 ml" }] } },
        { node: { ...v("50", "16", true), selectedOptions: [{ name: "Size", value: "50 ml" }] } },
        { node: { ...v("100", "23", true), selectedOptions: [{ name: "Size", value: "100 ml" }] } },
      ],
    },
  };
  const nodes = product.variants.edges.map((e) => e.node);

  it("opens on the first in-stock size, not the sold-out first one", () => {
    expect(buildDefaultOptionSelection(product)).toEqual({ Size: "50 ml" });
    expect(initialVariant(nodes)?.id).toBe(V("50"));
    expect(initialVariant(nodes, V("100"))?.id).toBe(V("100"));
    expect(initialVariant(nodes, V("30"))?.id).toBe(V("50"));
  });

  it("marks sold-out option values", () => {
    expect(isOptionValuePurchasable(nodes, { Size: "50 ml" }, "Size", "30 ml")).toBe(false);
    expect(isOptionValuePurchasable(nodes, { Size: "50 ml" }, "Size", "100 ml")).toBe(true);
  });

  it("two options: a colour is sold out only in the chosen size", () => {
    const two = [
      { ...v("s-red", "9", false), selectedOptions: [{ name: "Size", value: "S" }, { name: "Color", value: "Red" }] },
      { ...v("m-red", "9", true), selectedOptions: [{ name: "Size", value: "M" }, { name: "Color", value: "Red" }] },
    ];
    expect(isOptionValuePurchasable(two, { Size: "S", Color: "Red" }, "Color", "Red")).toBe(false);
    expect(isOptionValuePurchasable(two, { Size: "M", Color: "Red" }, "Color", "Red")).toBe(true);
  });
});

describe("cart pricing helpers", () => {
  const bag = [
    { variantId: V("a"), quantity: 2, price: "$10.00" },
    { variantId: "bad", quantity: 1, price: "$5.00" },
    { variantId: V("b"), quantity: 1.7, price: "$3.50" },
  ];

  it("only valid variant lines are sent to Shopify", () => {
    expect(summaryItems(bag)).toEqual([{ variantId: V("a"), quantity: 2 }, { variantId: V("b"), quantity: 1 }]);
  });

  it("summary key ignores order and code case, changes with quantity or code", () => {
    const k1 = summaryKey(bag, "Spring");
    expect(summaryKey([...bag].reverse(), "spring")).toBe(k1);
    expect(summaryKey([{ ...bag[0]!, quantity: 3 }, bag[2]!], "spring")).not.toBe(k1);
    expect(summaryKey(bag, null)).not.toBe(k1);
  });

  it("local estimate is only a fallback sum of the app's prices", () => {
    expect(localEstimate(bag)).toBeCloseTo(10 * 2 + 5 + 3.5 * 1.7);
  });

  it("recognises the checkout 'sold out' error (422, and 409 for safety) and nothing else", () => {
    const ids = [V("a")];
    expect(unavailableIdsFromError({ status: 422, details: { code: "ITEMS_UNAVAILABLE", unavailableVariantIds: ids } })).toEqual(ids);
    expect(unavailableIdsFromError({ status: 409, details: { code: "ITEMS_UNAVAILABLE", unavailableVariantIds: ids } })).toEqual(ids);
    expect(unavailableIdsFromError({ status: 409, details: { error: "Email already registered" } })).toBeNull();
    expect(unavailableIdsFromError({ status: 500 })).toBeNull();
    expect(unavailableIdsFromError(new Error("x"))).toBeNull();
  });

  it("finds Shopify's line for a variant", () => {
    const summary: any = { lines: [{ variantId: V("a"), unitPrice: "9.00" }] };
    expect(summaryLineFor(summary, V("a"))?.unitPrice).toBe("9.00");
    expect(summaryLineFor(null, V("a"))).toBeNull();
  });
});

describe("variantResolver prefers purchasable variants", () => {
  it("skips a sold-out candidate and falls back to an in-stock one", async () => {
    const { resolveVariantId } = await import("@/utils/variantResolver");
    expect(await resolveVariantId("p", V("sold"), [v("sold", "1", false), v("ok", "1", true)])).toBe(V("ok"));
    expect(await resolveVariantId("p", V("ok"), [v("sold", "1", false), v("ok", "1", true)])).toBe(V("ok"));
  });

  it("when fetching the product, ignores sold-out variants", async () => {
    const { fetchProductById } = await import("@/api/shopify");
    (fetchProductById as any).mockResolvedValueOnce({ product: { variants: { edges: [{ node: { id: V("x"), availableForSale: false } }, { node: { id: V("y"), availableForSale: true } }] } } });
    const { resolveVariantId } = await import("@/utils/variantResolver");
    expect(await resolveVariantId("p", null, [])).toBe(V("y"));
  });
});
