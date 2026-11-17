import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import express from "express";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { summarizeAvailability } from "../src/lib/productAvailability";
import { createFakePrisma } from "./helpers/fakePrisma";

const v = (id: string, amount: string, availableForSale: boolean | undefined, compareAt?: string) => ({
  id: `gid://shopify/ProductVariant/${id}`,
  title: id,
  availableForSale,
  price: { amount, currencyCode: "USD" },
  compareAtPrice: compareAt ? { amount: compareAt, currencyCode: "USD" } : null,
});
const edges = (...nodes: object[]) => ({ edges: nodes.map((node) => ({ node })) });
const VID = (id: string) => `gid://shopify/ProductVariant/${id}`;

describe("summarizeAvailability", () => {
  it("the reported bug: 100ml sold out + 30ml in stock is available at $10, quick add picks 30ml", () => {
    const s = summarizeAvailability({ availableForSale: true, variants: edges(v("100ml", "25.00", false), v("30ml", "10.00", true)) });
    expect(s.availableForSale).toBe(true);
    expect(s.defaultVariant?.id).toBe(VID("30ml"));
    expect(s.minPrice).toEqual({ amount: "10.00", currencyCode: "USD" });
    expect(s.priceVaries).toBe(false);
    expect(s.availableVariantCount).toBe(1);
  });

  it("never uses a sold-out variant's price; skips to the first purchasable one", () => {
    const s = summarizeAvailability({
      availableForSale: true,
      variants: edges(v("a", "5.00", false), v("b", "12.00", true), v("c", "20.00", true)),
    });
    expect(s.minPrice?.amount).toBe("12.00");
    expect(s.maxPrice?.amount).toBe("20.00");
    expect(s.priceVaries).toBe(true);
    expect(s.defaultVariant?.id).toBe(VID("b"));
  });

  it("keeps the merchant's first variant when it is in stock, even if a cheaper size exists (no 'From' label in the published app)", () => {
    // Real shape: Pore + Dark Spot Sunscreen 50 ml $20 first, 10 ml $3.50 second, both in stock.
    const s = summarizeAvailability({ availableForSale: true, variants: edges(v("50ml", "20.00", true), v("10ml", "3.50", true)) });
    expect(s.defaultVariant?.id).toBe(VID("50ml"));
    expect(s.priceVariant?.id).toBe(VID("50ml"));
    expect(s.minPrice?.amount).toBe("3.50"); // kept for a future "From $X"
    expect(s.priceVaries).toBe(true);
  });

  it("is sold out only when every variant is unavailable", () => {
    const s = summarizeAvailability({ availableForSale: false, variants: edges(v("a", "25", false), v("b", "10", false)) });
    expect(s.availableForSale).toBe(false);
    expect(s.minPrice?.amount).toBe("10");
  });

  it("trusts Shopify for 'continue selling when out of stock' variants", () => {
    const s = summarizeAvailability({ availableForSale: true, variants: edges(v("backorder", "15", true)) });
    expect(s.availableForSale).toBe(true);
    expect(s.defaultVariant?.id).toBe(VID("backorder"));
  });

  it("single-variant products are unchanged", () => {
    expect(summarizeAvailability({ availableForSale: true, variants: edges(v("only", "9", true)) })).toMatchObject({
      availableForSale: true,
      priceVaries: false,
      variantCount: 1,
    });
  });

  it("uses the product flag when more variants exist than were fetched", () => {
    const s = summarizeAvailability({ availableForSale: true, variants: edges(v("a", "9", false)) });
    expect(s.availableForSale).toBe(true);
    expect(s.defaultVariant).toBeNull();
  });

  it("falls back to variant data when the product flag is missing, and never claims availability without data", () => {
    expect(summarizeAvailability({ variants: edges(v("a", "9", false), v("b", "8", true)) }).availableForSale).toBe(true);
    expect(summarizeAvailability({ variants: [v("a", "9", false)] }).availableForSale).toBe(false);
    expect(summarizeAvailability({}).availableForSale).toBe(false);
  });

  // Shapes of the 5 live products the old rule showed as "Out of Stock" (2026-11-07).
  it.each([
    ["Centella Tone Brightening", [v("30", "10.0", false), v("50", "18.0", false), v("100", "21.5", true)], "100", "21.5"],
    ["Centella Poremizing", [v("30", "10.0", false), v("50", "16.0", true), v("100", "23.0", true)], "50", "16.0"],
    ["Noni Energy", [v("10", "6.0", false), v("30", "24.0", false), v("50", "24.0", true)], "50", "24.0"],
    ["Collagen Jelly", [v("50", "19.0", false), v("110", "22.5", true)], "110", "22.5"],
    ["Blanc Cover Stick", [v("Light", "29.0", false), v("Medium", "29.0", false), v("Deep", "21.0", true)], "Deep", "21.0"],
  ])("real product %s: available, priced and quick-added from the in-stock variant", (_n, variants, id, amount) => {
    const s = summarizeAvailability({ availableForSale: true, variants: edges(...(variants as object[])) });
    expect(s.availableForSale).toBe(true);
    expect(s.defaultVariant?.id).toBe(VID(id as string));
    expect(s.minPrice?.amount).toBe(amount);
  });
});

// ---- route level ----
const fake = createFakePrisma();
vi.mock("../src/lib/prisma", () => ({ prisma: fake }));
const sf = vi.fn();
vi.mock("../src/lib/shopify", () => ({ sf: (...a: unknown[]) => sf(...a), adminGraphQL: vi.fn() }));

let server: Server;
let base = "";
let sign: (sub: string, jti: string) => string;
beforeAll(async () => {
  ({ sign } = await import("../src/lib/jwt"));
  const { default: shopify } = await import("../src/routes/shopify");
  const { default: wishlist } = await import("../src/routes/wishlist");
  const app = express();
  app.use(express.json());
  app.use("/shopify", shopify);
  app.use("/wishlist", wishlist);
  server = app.listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));
beforeEach(() => {
  sf.mockReset();
  fake.__db.users.length = 0;
  fake.__db.sessions.length = 0;
  fake.__db.wishlist.length = 0;
});

const product = (id = "1") => ({
  id: `gid://shopify/Product/${id}`,
  title: "Glow Serum",
  description: "d",
  productType: "Serum",
  tags: ["New"],
  availableForSale: true,
  images: { edges: [{ node: { url: "https://cdn/img.jpg" } }] },
  variants: edges(v("100ml", "25.00", false, "30.00"), v("30ml", "10.00", true, "12.00")),
});
const get = async (path: string) => (await fetch(`${base}${path}`)).json();

/** Fields the published app (OTA f51f9841) reads from listing items. */
const LEGACY = ["id", "title", "price", "compareAtPrice", "priceAmount", "compareAtPriceAmount", "currencyCode", "availableForSale", "variantId"];

describe("listing endpoints", () => {
  it("collection products: available, in-stock price and sale price, in-stock quick-add variant", async () => {
    sf.mockResolvedValue({ collectionByHandle: { title: "Serums", products: { edges: [{ node: product() }] } } });
    const [item] = await get("/shopify/collections/serums/products");
    expect(item).toMatchObject({
      availableForSale: true,
      price: "$10.00",
      compareAtPrice: "$12.00",
      priceAmount: "10.00",
      variantId: VID("30ml"),
      availableVariantCount: 1,
      category: "Serums",
      tags: ["new"],
      image: "https://cdn/img.jpg",
    });
    for (const k of [...LEGACY, "image", "category", "tags", "rating"]) expect(item).toHaveProperty(k);
    expect(String(sf.mock.calls[0]![0])).toContain("variants(first: 20)");
  });

  it("all-products paging: same rule, legacy fields, in-stock variant first in variants[]", async () => {
    sf.mockResolvedValue({ products: { edges: [{ node: product() }], pageInfo: { hasNextPage: false, endCursor: null } } });
    const body = await get("/shopify/collections/all/products");
    const item = body.products[0];
    expect(item).toMatchObject({ availableForSale: true, variantId: VID("30ml"), price: "$10.00" });
    for (const k of [...LEGACY, "image", "category", "tags", "rating", "variants"]) expect(item).toHaveProperty(k);
    expect(item.variants.map((x: any) => x.id)).toEqual([VID("30ml"), VID("100ml")]);
    expect(body.pageInfo).toEqual({ hasNextPage: false, endCursor: null });
  });

  it("search: published app reads variants[0], so the purchasable variant comes first", async () => {
    sf.mockResolvedValue({ products: { edges: [{ node: product() }] } });
    const [item] = await get("/shopify/search?q=glow");
    expect(item).toMatchObject({ availableForSale: true, price: "$10.00", variantId: VID("30ml") });
    expect(item.variants[0]).toMatchObject({ id: VID("30ml"), availableForSale: true });
    expect(item.variants).toHaveLength(2);
    for (const k of [...LEGACY, "description", "image", "variants"]) expect(item).toHaveProperty(k);
  });

  it("category products: same rule and order", async () => {
    sf.mockResolvedValue({ collection: { title: "Serums", products: { edges: [{ node: product() }] } } });
    const [item] = await get("/shopify/categories/123/products");
    expect(item).toMatchObject({ availableForSale: true, variantId: VID("30ml"), category: "Serums" });
    expect(item.variants[0].id).toBe(VID("30ml"));
  });

  it("raw /products passthrough keeps the Storefront shape with the purchasable variant first", async () => {
    sf.mockResolvedValue({ products: { edges: [{ node: product() }] } });
    const body = await get("/shopify/products");
    const node = body.products.edges[0].node;
    expect(node.availableForSale).toBe(true);
    expect(node.variants.edges.map((e: any) => e.node.id)).toEqual([VID("30ml"), VID("100ml")]);
    expect(String(sf.mock.calls[0]![0])).toContain("availableForSale");
  });

  it("recommendations: raw list, purchasable variant first", async () => {
    sf.mockResolvedValue({ productRecommendations: [product("2")] });
    const body = await get("/shopify/products/2/recommendations");
    expect(body.products[0].variants.edges[0].node.id).toBe(VID("30ml"));
  });

  it("filters: price filter uses the purchasable price", async () => {
    sf.mockResolvedValue({ collectionByHandle: { products: { edges: [{ node: product() }] } } });
    const res = await fetch(`${base}/shopify/collections/serums/filters`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ priceRange: [0, 15], tags: [], rating: 0 }),
    });
    const items = await res.json();
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ price: "$10.00", variantId: VID("30ml"), imageUrl: "https://cdn/img.jpg" });
  });

  it("single-variant and fully sold-out products are unchanged", async () => {
    const single = { ...product("3"), variants: edges(v("only", "9.00", true)) };
    const sold = { ...product("4"), availableForSale: false, variants: edges(v("a", "25.00", false), v("b", "10.00", false)) };
    sf.mockResolvedValue({ collectionByHandle: { title: "X", products: { edges: [{ node: single }, { node: sold }] } } });
    const [a, b] = await get("/shopify/collections/x/products");
    expect(a).toMatchObject({ availableForSale: true, price: "$9.00", variantId: VID("only") });
    expect(b).toMatchObject({ availableForSale: false });
  });

  it("categories are cached for 2 minutes per URL", async () => {
    sf.mockResolvedValue({
      collections: {
        edges: [{ node: { id: "c1", title: "C", handle: "c", products: { edges: [{ node: product() }], pageInfo: { hasNextPage: false } } } }],
        pageInfo: { hasNextPage: false, endCursor: null },
      },
    });
    const first = await get("/shopify/categories?products=3");
    const calls = sf.mock.calls.length;
    const second = await get("/shopify/categories?products=3");
    expect(second).toEqual(first);
    expect(sf.mock.calls.length).toBe(calls);
    expect(first[0].products[0]).toMatchObject({ availableForSale: true, variantId: VID("30ml") });
    expect(String(sf.mock.calls[0]![0])).toContain("variants(first: 10)");
  });
});

describe("checkout availability re-check", () => {
  const checkout = (variantId: string, extra: Record<string, unknown> = {}) =>
    fetch(`${base}/shopify/checkout`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items: [{ variantId, quantity: 1 }], ...extra }),
    });

  it("sold-out item: 422 ITEMS_UNAVAILABLE with a readable message, and no cart is created", async () => {
    sf.mockResolvedValueOnce({ nodes: [{ id: VID("100ml"), availableForSale: false }] });
    const res = await checkout(VID("100ml"));
    expect(res.status).toBe(422); // the published app maps every 409 to "email already registered"
    expect(await res.json()).toEqual({
      code: "ITEMS_UNAVAILABLE",
      message: "One item in your bag is no longer available. Please remove it to continue.",
      unavailableVariantIds: [VID("100ml")],
    });
    expect(sf).toHaveBeenCalledTimes(1);
  });

  it("deleted variant (null node) counts as unavailable", async () => {
    sf.mockResolvedValueOnce({ nodes: [null] });
    expect((await checkout(VID("gone"))).status).toBe(422);
  });

  it("available items continue to Shopify checkout unchanged (guest email attribute kept)", async () => {
    sf.mockResolvedValueOnce({ nodes: [{ id: VID("30ml"), availableForSale: true }] }).mockResolvedValueOnce({
      cartCreate: { cart: { id: "c", checkoutUrl: "https://shop/checkouts/c" }, userErrors: [] },
    });
    const res = await checkout(VID("30ml"), { userEmail: "Guest@Example.com" });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ webUrl: "https://shop/checkouts/c" });
    const vars = sf.mock.calls[1]![1] as any;
    expect(vars.lines).toEqual([{ merchandiseId: VID("30ml"), quantity: 1 }]);
    expect(vars.attributes).toContainEqual({ key: "_app_user_email", value: "guest@example.com" });
  });

  it("if the pre-check itself fails, checkout continues (Shopify stays the final authority)", async () => {
    sf.mockRejectedValueOnce(new Error("timeout")).mockResolvedValueOnce({
      cartCreate: { cart: { id: "c", checkoutUrl: "https://shop/checkouts/c" }, userErrors: [] },
    });
    const res = await checkout(VID("30ml"));
    expect(res.status).toBe(200);
  });
});

describe("wishlist availability", () => {
  it("uses the same rule: available, cheapest in-stock price, in-stock variant", async () => {
    const u = await fake.user.create({ data: { email: "w@example.com", passwordHash: "x" } });
    fake.__db.sessions.push({ jwtId: "j1", userId: u.id, expiresAt: new Date(Date.now() + 3600_000) });
    fake.__db.wishlist.push({
      id: "w1",
      userId: u.id,
      productGid: "gid://shopify/Product/1",
      title: "cached",
      imageUrl: null,
      price: "25.00",
      addedAt: new Date(),
    });
    sf.mockResolvedValueOnce({ nodes: [{ ...product("1"), handle: "glow" }] });
    const res = await fetch(`${base}/wishlist`, { headers: { Authorization: `Bearer ${sign(u.id, "j1")}` } });
    expect(res.status).toBe(200);
    const { wishlist } = await res.json();
    expect(wishlist[0]).toMatchObject({
      productGid: "gid://shopify/Product/1",
      availableForSale: true,
      price: "10.00",
      variantId: VID("30ml"),
      title: "Glow Serum",
    });
    expect(sf).toHaveBeenCalledTimes(1); // one batched Storefront call
  });
});
