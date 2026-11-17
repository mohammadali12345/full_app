import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import express from "express";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakePrisma } from "./helpers/fakePrisma";
import { summarizeShopifyCart, CHECKOUT_NOTE } from "../src/lib/cartSummary";

const fake = createFakePrisma();
vi.mock("../src/lib/prisma", () => ({ prisma: fake }));
const sf = vi.fn();
vi.mock("../src/lib/shopify", () => ({ sf: (...a: unknown[]) => sf(...a), adminGraphQL: vi.fn() }));

// Expo is never contacted: global fetch is replaced for exp.host only.
const expoCalls: { url: string; body: any }[] = [];
let expoSend: (messages: any[]) => any = (m) => ({ data: m.map((_, i) => ({ status: "ok", id: `tkt_${i}` })) });
let expoReceipts: (ids: string[]) => any = () => ({ data: {} });
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: any, init?: any) => {
  const url = String(input);
  if (url.startsWith("https://exp.host/")) {
    const body = JSON.parse(String(init?.body ?? "null"));
    expoCalls.push({ url, body });
    const payload = url.endsWith("/push/send") ? expoSend(body) : expoReceipts(body.ids);
    return new Response(JSON.stringify(payload), { status: 200, headers: { "Content-Type": "application/json" } });
  }
  return realFetch(input, init);
}) as typeof fetch;

let server: Server;
let base = "";
let sign: (sub: string, jti: string) => string;
let summarizeReceipts: typeof import("../src/lib/pushHistory").summarizeReceipts;
beforeAll(async () => {
  ({ sign } = await import("../src/lib/jwt"));
  ({ summarizeReceipts } = await import("../src/lib/pushHistory"));
  const { default: shopify } = await import("../src/routes/shopify");
  const { default: admin } = await import("../src/routes/admin");
  const app = express();
  app.use(express.json());
  app.use("/shopify", shopify);
  app.use("/admin", admin);
  server = app.listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));

let adminBearer = "";
beforeEach(async () => {
  sf.mockReset();
  for (const k of ["users", "devices", "sessions", "pushNotifications"] as const) fake.__db[k].length = 0;
  expoCalls.length = 0;
  expoSend = (m) => ({ data: m.map((_, i) => ({ status: "ok", id: `tkt_${i}` })) });
  expoReceipts = () => ({ data: {} });
  const a = await fake.user.create({ data: { email: "admin@example.com", role: "ADMIN", passwordHash: "x" } });
  fake.__db.sessions.push({ jwtId: "ja", userId: a.id, expiresAt: new Date(Date.now() + 3600_000) });
  adminBearer = sign(a.id, "ja");
});

const post = (path: string, body: unknown, bearer: string | null = null) =>
  fetch(`${base}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}) },
    body: JSON.stringify(body),
  });
const VID = (id: string) => `gid://shopify/ProductVariant/${id}`;
const m = (amount: string) => ({ amount, currencyCode: "USD" });
const line = (id: string, qty: number, unit: string, opts: { compareAt?: string; allocations?: any[]; total?: string; available?: boolean } = {}) => {
  const subtotal = (parseFloat(unit) * qty).toFixed(2);
  const disc = (opts.allocations ?? []).reduce((s, a) => s + parseFloat(a.discountedAmount.amount), 0);
  return {
    node: {
      quantity: qty,
      merchandise: { id: VID(id), title: id, availableForSale: opts.available ?? true, product: { title: `Product ${id}` } },
      cost: {
        amountPerQuantity: m(unit),
        compareAtAmountPerQuantity: opts.compareAt ? m(opts.compareAt) : null,
        subtotalAmount: m(subtotal),
        totalAmount: m(opts.total ?? (parseFloat(subtotal) - disc).toFixed(2)),
      },
      discountAllocations: opts.allocations ?? [],
    },
  };
};
const cart = (lines: any[], total: string, extra: any = {}) => ({
  id: "gid://shopify/Cart/1",
  checkoutUrl: "https://shop/cart/c/1",
  cost: { subtotalAmount: m(total), totalAmount: m(total), totalAmountEstimated: false },
  discountCodes: [],
  lines: { edges: lines },
  ...extra,
});

// ---------------- Priority 3: Shopify-calculated bag ----------------
describe("summarizeShopifyCart (pure)", () => {
  it("no discounts: subtotal = total, sale (compare-at) price kept per line", () => {
    const s = summarizeShopifyCart(cart([line("30ml", 2, "10.00", { compareAt: "12.00" })], "20.00"));
    expect(s).toMatchObject({ subtotal: "20.00", discountTotal: "0.00", total: "20.00", discounts: [], currencyCode: "USD" });
    expect(s.lines[0]).toMatchObject({ variantId: VID("30ml"), quantity: 2, unitPrice: "10.00", compareAtUnitPrice: "12.00", lineTotal: "20.00" });
    expect(s.checkoutNote).toBe(CHECKOUT_NOTE);
  });

  it("automatic percentage discount is labelled with Shopify's title", () => {
    const s = summarizeShopifyCart(cart([line("a", 1, "50.00", { allocations: [{ discountedAmount: m("5.00"), title: "10% off skincare" }] })], "45.00"));
    expect(s.discounts).toEqual([{ label: "10% off skincare", amount: "5.00" }]);
    expect(s).toMatchObject({ subtotal: "50.00", discountTotal: "5.00", total: "45.00" });
  });

  it("discount code: applicable and labelled; not applicable reported without changing totals", () => {
    const ok = summarizeShopifyCart(
      cart([line("a", 1, "40.00", { allocations: [{ discountedAmount: m("8.00"), code: "glow20" }] })], "32.00", {
        discountCodes: [{ code: "GLOW20", applicable: true }],
      }),
      [],
      "glow20"
    );
    expect(ok.discountCode).toEqual({ code: "GLOW20", applicable: true });
    expect(ok.discounts).toEqual([{ label: "Code GLOW20", amount: "8.00" }]);
    const no = summarizeShopifyCart(cart([line("a", 1, "40.00")], "40.00", { discountCodes: [{ code: "NOPE", applicable: false }] }), [], "nope");
    expect(no.discountCode).toEqual({ code: "NOPE", applicable: false });
    expect(no.total).toBe("40.00");
  });

  it("Buy X Get Y: the free item's allocation equals its price", () => {
    const s = summarizeShopifyCart(
      cart([line("x", 1, "20.00"), line("y", 1, "15.00", { allocations: [{ discountedAmount: m("15.00"), title: "Buy cream, get mask free" }] })], "20.00")
    );
    expect(s.discounts).toEqual([{ label: "Buy cream, get mask free", amount: "15.00" }]);
    expect(s).toMatchObject({ subtotal: "35.00", total: "20.00", discountTotal: "15.00" });
  });

  it("order-level discount not itemised by Shopify shows as the remainder; total is always Shopify's", () => {
    const s = summarizeShopifyCart(cart([line("a", 1, "30.00"), line("b", 1, "20.00")], "45.00"));
    expect(s.discounts).toEqual([{ label: "Order discount", amount: "5.00" }]);
    expect(s.total).toBe("45.00");
  });

  it("estimated taxes in Shopify's total never produce a negative discount", () => {
    const c = cart([line("a", 1, "30.00")], "32.40");
    c.cost.totalAmountEstimated = true;
    const s = summarizeShopifyCart(c);
    expect(s).toMatchObject({ discountTotal: "0.00", total: "32.40", totalIsEstimated: true, discounts: [] });
  });

  it("everything unavailable: empty totals, ids reported", () => {
    const s = summarizeShopifyCart(null, [VID("gone")]);
    expect(s).toMatchObject({ subtotal: "0.00", total: "0.00", lines: [], unavailableVariantIds: [VID("gone")] });
  });
});

describe("POST /shopify/cart/summary", () => {
  it("re-checks availability, prices only the available lines in Shopify and reports the rest", async () => {
    sf.mockResolvedValueOnce({ nodes: [{ id: VID("ok"), availableForSale: true }, { id: VID("sold"), availableForSale: false }] })
      .mockResolvedValueOnce({ cartCreate: { cart: cart([line("ok", 2, "10.00")], "20.00"), userErrors: [], warnings: [] } });
    const res = await post("/shopify/cart/summary", { items: [{ variantId: VID("ok"), quantity: 1 }, { variantId: VID("ok"), quantity: 1 }, { variantId: VID("sold"), quantity: 1 }] });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ total: "20.00", unavailableVariantIds: [VID("sold")] });
    const [query, vars] = sf.mock.calls[1]!;
    expect(String(query)).toContain("cartCreate(input: { lines: $lines, discountCodes: $discountCodes })");
    expect(String(query)).not.toContain("attributes"); // a pricing cart, not tagged as an app order
    expect(vars).toEqual({ lines: [{ merchandiseId: VID("ok"), quantity: 2 }], discountCodes: [] });
  });

  it("passes the discount code to Shopify and caches identical requests for 30 s", async () => {
    sf.mockResolvedValueOnce({ nodes: [{ id: VID("c1"), availableForSale: true }] })
      .mockResolvedValueOnce({ cartCreate: { cart: cart([line("c1", 1, "10.00")], "10.00", { discountCodes: [{ code: "WELCOME", applicable: false }] }), userErrors: [] } });
    const body = { items: [{ variantId: VID("c1"), quantity: 1 }], discountCode: "welcome" };
    const first = await (await post("/shopify/cart/summary", body)).json();
    const second = await (await post("/shopify/cart/summary", body)).json();
    expect(second).toEqual(first);
    expect(sf).toHaveBeenCalledTimes(2);
    expect(sf.mock.calls[1]![1]).toMatchObject({ discountCodes: ["welcome"] });
    expect(first.discountCode).toEqual({ code: "WELCOME", applicable: false });
  });

  it("all items unavailable: no Shopify cart is created", async () => {
    sf.mockResolvedValueOnce({ nodes: [null] });
    const body = await (await post("/shopify/cart/summary", { items: [{ variantId: VID("gone2"), quantity: 1 }] })).json();
    expect(body).toMatchObject({ total: "0.00", unavailableVariantIds: [VID("gone2")] });
    expect(sf).toHaveBeenCalledTimes(1);
  });

  it("rejects bodies without valid variant ids, and reports Shopify failures without inventing totals", async () => {
    expect((await post("/shopify/cart/summary", { items: [{ variantId: "nope", quantity: 1 }] })).status).toBe(400);
    sf.mockResolvedValueOnce({ nodes: [{ id: VID("e1"), availableForSale: true }] }).mockResolvedValueOnce({ cartCreate: { cart: null, userErrors: [{ message: "x" }] } });
    const res = await post("/shopify/cart/summary", { items: [{ variantId: VID("e1"), quantity: 1 }] });
    expect(res.status).toBe(502);
    expect((await res.json()).message).toContain("confirmed at checkout");
  });
});

describe("checkout discount code", () => {
  const ok = () =>
    sf.mockResolvedValueOnce({ nodes: [{ id: VID("k"), availableForSale: true }] }).mockResolvedValueOnce({
      cartCreate: { cart: { id: "c", checkoutUrl: "https://shop/checkouts/c" }, userErrors: [] },
    });
  it("published app (no code): unchanged, empty discountCodes", async () => {
    ok();
    const res = await post("/shopify/checkout", { items: [{ variantId: VID("k"), quantity: 1 }] });
    expect(await res.json()).toEqual({ webUrl: "https://shop/checkouts/c" });
    expect(sf.mock.calls[1]![1]).toMatchObject({ discountCodes: [] });
  });
  it("new app: the code is handed to Shopify checkout", async () => {
    ok();
    await post("/shopify/checkout", { items: [{ variantId: VID("k"), quantity: 1 }], discountCode: " SPRING10 " });
    expect(sf.mock.calls[1]![1]).toMatchObject({ discountCodes: ["SPRING10"] });
  });
});

// ---------------- Priority 2: push delivery reporting ----------------
async function device(email: string, platform: string, token: string) {
  const u = await fake.user.create({ data: { email, passwordHash: "x" } });
  const d = { id: `dev_${u.id}`, userId: u.id, platform, expoToken: token, createdAt: new Date() };
  fake.__db.devices.push(d);
  return d;
}

describe("Expo message options", () => {
  it("every message is high priority on the 'default' Android channel", async () => {
    await device("a@example.com", "android", "ExponentPushToken[a1]");
    await post("/admin/push/broadcast", { title: "T", body: "B" }, adminBearer);
    const sent = expoCalls.find((c) => c.url.endsWith("/push/send"))!.body;
    expect(sent[0]).toMatchObject({ to: "ExponentPushToken[a1]", priority: "high", channelId: "default", sound: "default" });
  });
});

describe("broadcast history and receipts", () => {
  it("saves ticket ids (never tokens), returns honest counts and no raw Expo payloads", async () => {
    await device("a@example.com", "android", "ExponentPushToken[a1]");
    await device("b@example.com", "ios", "ExponentPushToken[b1]");
    const dead = await device("c@example.com", "ios", "ExponentPushToken[dead]");
    expoSend = (msgs) => ({
      data: msgs.map((x: any, i: number) =>
        x.to === "ExponentPushToken[dead]"
          ? { status: "error", message: "gone", details: { error: "DeviceNotRegistered", expoPushToken: x.to } }
          : { status: "ok", id: `tkt_${i}` }
      ),
    });
    const res = await post("/admin/push/broadcast", { title: "Sale", body: "Now on" }, adminBearer);
    const out = await res.json();
    expect(out).toMatchObject({ sent: 2, failed: 1, total: 3, ticketErrors: { DeviceNotRegistered: 1 }, removedDeadTokens: 1 });
    expect(out).not.toHaveProperty("results");
    expect(JSON.stringify(out)).not.toContain("ExponentPushToken");
    expect(fake.__db.devices.some((d: any) => d.id === dead.id)).toBe(false);
    const row = fake.__db.pushNotifications[0];
    expect(JSON.stringify(row)).not.toContain("ExponentPushToken");
    expect(row.data.tickets).toHaveLength(2);
    expect(row).toMatchObject({ title: "Sale", body: "Now on", sentCount: 2, failedCount: 1, totalCount: 3 });
    expect(out.id).toBe(row.id);
  });

  it("history uses the admin table's field names", async () => {
    await device("a@example.com", "android", "ExponentPushToken[a1]");
    await post("/admin/push/broadcast", { title: "Hello", body: "World", data: { category: "promotion" } }, adminBearer);
    const res = await fetch(`${base}/admin/push/history`, { headers: { Authorization: `Bearer ${adminBearer}` } });
    const [h] = await res.json();
    expect(h).toMatchObject({ title: "Hello", message: "World", success: true, category: "promotion", acceptedCount: 1, failedCount: 0, totalCount: 1, receipts: null });
    expect(typeof h.sentAt).toBe("string");
  });

  it("receipt check: delivered / failed / pending per platform; removes devices Apple/Google report as gone", async () => {
    const a = await device("a@example.com", "android", "ExponentPushToken[a1]");
    const b = await device("b@example.com", "ios", "ExponentPushToken[b1]");
    await device("c@example.com", "ios", "ExponentPushToken[c1]");
    const out = await (await post("/admin/push/broadcast", { title: "T", body: "B" }, adminBearer)).json();
    const tickets = fake.__db.pushNotifications[0].data.tickets as any[];
    const byDevice = Object.fromEntries(tickets.map((t) => [t.deviceId, t.id]));
    expoReceipts = () => ({
      data: {
        [byDevice[a.id]]: { status: "error", message: "uninstalled", details: { error: "DeviceNotRegistered" } },
        [byDevice[b.id]]: { status: "ok" },
      },
    });
    const res = await post(`/admin/push/history/${out.id}/receipts`, {}, adminBearer);
    const r = await res.json();
    expect(r.receipts).toMatchObject({
      deliveredToProvider: 1,
      pending: 1,
      errors: { DeviceNotRegistered: 1 },
      byPlatform: { android: { delivered: 0, failed: 1, pending: 0 }, ios: { delivered: 1, failed: 0, pending: 1 } },
      removedDeadTokens: 1,
    });
    expect(fake.__db.devices.some((d: any) => d.id === a.id)).toBe(false);
    expect(fake.__db.pushNotifications[0].data.receipts.deliveredToProvider).toBe(1);
    expect((await post(`/admin/push/history/nope/receipts`, {}, adminBearer)).status).toBe(404);
  });

  it("history and receipts require an admin", async () => {
    expect((await fetch(`${base}/admin/push/history`)).status).toBe(401);
    expect((await post(`/admin/push/history/x/receipts`, {})).status).toBe(401);
  });

  it("summarizeReceipts is pure and treats missing receipts as pending", () => {
    const { summary, deadDeviceIds } = summarizeReceipts(
      [{ id: "t1", deviceId: "d1", platform: "ios" }, { id: "t2", deviceId: "d2", platform: "android" }],
      { t1: { status: "error", details: { error: "MessageRateExceeded" } } }
    );
    expect(summary).toMatchObject({ deliveredToProvider: 0, pending: 1, errors: { MessageRateExceeded: 1 } });
    expect(deadDeviceIds).toEqual([]);
  });
});

describe("single-customer test receipt", () => {
  it("pending, ok and error receipts are reported distinctly; admin only", async () => {
    expect((await post("/admin/push/test/receipt", { ticketId: "t" })).status).toBe(401);
    expoReceipts = () => ({ data: {} });
    expect(await (await post("/admin/push/test/receipt", { ticketId: "t1" }, adminBearer)).json()).toMatchObject({ status: "pending" });
    expoReceipts = () => ({ data: { t1: { status: "ok" } } });
    const ok = await (await post("/admin/push/test/receipt", { ticketId: "t1" }, adminBearer)).json();
    expect(ok.status).toBe("ok");
    expect(ok.message).toContain("Apple/Google");
    expoReceipts = () => ({ data: { t1: { status: "error", message: "bad creds", details: { error: "InvalidCredentials" } } } });
    expect(await (await post("/admin/push/test/receipt", { ticketId: "t1" }, adminBearer)).json()).toMatchObject({ status: "error", error: "InvalidCredentials" });
  });
});
