/**
 * Contracts and list behaviour against real PostgreSQL: admin lists (search, filters, pagination),
 * product stock (Shopify Admin API stubbed), error responses, and the endpoints the published mobile
 * app calls (shapes must not change).
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { api, resetDb, startApp, userWithSession, type Harness } from "./helpers/harness";

vi.mock("../../src/lib/push", () => ({ sendPush: vi.fn(), getPushReceipts: vi.fn(async () => ({ data: {} })) }));

let h: Harness;
let A: ReturnType<typeof api>;
const realFetch = globalThis.fetch;

beforeAll(async () => {
  h = await startApp();
});
afterAll(async () => {
  await h.close();
  await h.prisma.$disconnect();
});
beforeEach(async () => {
  await resetDb(h.prisma);
  const admin = await userWithSession(h.prisma, { email: "admin@faceshine.test", role: "ADMIN" });
  A = api(h.base, admin.token);
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

/** Answers Shopify Admin GraphQL calls; everything else (our own API) goes to the real fetch. */
function stubShopifyAdmin(answer: (body: { query: string; variables: any }) => unknown) {
  const calls: Array<{ query: string; variables: any }> = [];
  globalThis.fetch = (async (input: any, init: any = {}) => {
    const url = String(typeof input === "string" ? input : input.url);
    if (url.includes("example.myshopify.com/admin/api/")) {
      const body = JSON.parse(String(init.body));
      calls.push(body);
      return new Response(JSON.stringify({ data: answer(body) }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    return realFetch(input, init);
  }) as typeof fetch;
  return calls;
}

const product = (id: number, extra: Record<string, unknown>) => ({
  node: {
    id: `gid://shopify/Product/${id}`,
    title: `P${id}`,
    handle: `p-${id}`,
    featuredImage: null,
    publishedAt: "2026-01-01T00:00:00Z",
    variants: { edges: [{ node: { id: `v${id}`, price: "10.00", sku: `SKU${id}` } }] },
    ...extra,
  },
});

describe("regression R5: product stock", () => {
  it("tracked stock is Shopify's total; untracked stock is null, never 0", async () => {
    const calls = stubShopifyAdmin(() => ({
      products: {
        edges: [
          product(1, { tracksInventory: true, totalInventory: 7 }),
          product(2, { tracksInventory: true, totalInventory: 0 }),
          product(3, { tracksInventory: false, totalInventory: 0 }),
        ],
        pageInfo: { hasNextPage: false, endCursor: null },
      },
    }));
    const r = await A.get("/admin/products?first=25");
    expect(r.status).toBe(200);
    expect(r.json.products.map((p: any) => [p.id.split("/").pop(), p.inventory, p.price, p.sku, p.status])).toEqual([
      ["1", 7, 10, "SKU1", "active"],
      ["2", 0, 10, "SKU2", "active"],
      ["3", null, 10, "SKU3", "active"],
    ]);
    // Query cost: Shopify rejects single queries above 1,000 points. 25 products × variants(first: N)
    // costs about 25 × N, so the variant page must stay tiny.
    const variantsFirst = Number(/variants\(first:\s*(\d+)/.exec(calls[0]!.query)?.[1]);
    expect(25 * (1 + variantsFirst)).toBeLessThan(1000);
    expect(calls[0]!.query).toMatch(/tracksInventory/);
  });
});

describe("regression R6: error responses are JSON, never HTML or stack traces", () => {
  it("malformed JSON body → 400 JSON", async () => {
    const res = await fetch(`${h.base}/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{not json" });
    expect(res.status).toBe(400);
    expect(res.headers.get("content-type")).toMatch(/json/);
    expect(await res.json()).toHaveProperty("error");
  });

  it("an unexpected failure inside an async route → 500 JSON without internals", async () => {
    // Same handler the app mounts last (the malformed-JSON test above proves it is mounted).
    const express = (await import("express")).default;
    const { jsonErrorHandler } = await import("../../src/middleware/errorHandler");
    const mini = express();
    mini.get("/boom", async () => {
      throw new Error("relation secret_table does not exist");
    });
    mini.use(jsonErrorHandler);
    const srv = mini.listen(0, "127.0.0.1");
    await new Promise((r) => srv.once("listening", r));
    const port = (srv.address() as import("node:net").AddressInfo).port;
    const res = await fetch(`http://127.0.0.1:${port}/boom`);
    const text = await res.text();
    srv.close();
    expect(res.status).toBe(500);
    expect(JSON.parse(text)).toEqual({ error: "Internal server error" });
    expect(text).not.toContain("secret_table");
  });

  it("R7 /loyalty/add rejects a fractional delta with 400 (was a database 500)", async () => {
    const u = await h.prisma.user.create({ data: { email: "x@example.test" } });
    const r = await A.post("/loyalty/add", { userId: u.id, delta: 1.5, reason: "manual" });
    expect(r.status).toBe(400);
    expect(await h.prisma.loyaltyPoint.count()).toBe(0);
  });
});

describe("baseline: admin lists (search, filters, pagination)", () => {
  it("app users: pagination, search by name/email, NULL names listed", async () => {
    for (let i = 0; i < 30; i++) {
      await h.prisma.user.create({ data: { email: `user${i}@example.test`, passwordHash: "x", name: i % 3 ? `Name ${i}` : null } });
    }
    const p1 = (await A.get("/admin/app-users?page=1&limit=25")).json;
    const p2 = (await A.get("/admin/app-users?page=2&limit=25")).json;
    expect(p1.total).toBe(30);
    expect(p1.items).toHaveLength(25);
    expect(p2.items).toHaveLength(5);
    expect(new Set([...p1.items, ...p2.items].map((u: any) => u.id)).size).toBe(30);
    expect((await A.get("/admin/app-users?q=user1")).json.total).toBe(11); // user1, user10-19
    expect((await A.get("/admin/app-users?q=name%2011")).json.items.map((u: any) => u.email)).toEqual(["user11@example.test"]);
  });

  it("app orders: only app-source orders, payment filter, search, pagination and summary", async () => {
    const mk = (n: number, extra: Record<string, unknown> = {}) =>
      h.prisma.appOrder.create({
        data: {
          shopifyOrderId: `gid://shopify/Order/${n}`,
          orderNumber: n,
          orderName: `#${n}`,
          customerEmail: `c${n}@example.test`,
          totalAmount: "10.00",
          financialStatus: "paid",
          orderCreatedAt: new Date(Date.now() - n * 1000),
          lineItems: [],
          ...extra,
        },
      });
    for (let i = 1; i <= 27; i++) await mk(i);
    await mk(100, { financialStatus: "refunded" });
    await mk(200, { source: "web" });
    const all = (await A.get("/admin/app-sales?page=2&limit=25")).json;
    expect(all.total).toBe(28);
    expect(all.items).toHaveLength(3);
    expect((await A.get("/admin/app-sales?financialStatus=refunded")).json.items.map((o: any) => o.orderName)).toEqual(["#100"]);
    expect((await A.get("/admin/app-sales?q=c7%40")).json.total).toBe(1);
    expect((await A.get("/admin/app-sales?q=12")).json.items.map((o: any) => o.orderName)).toContain("#12");
    const s = (await A.get("/admin/app-sales/summary")).json;
    expect(s).toMatchObject({ totalOrders: 28, totalRevenue: 280, uniqueCustomers: 28, averageOrderValue: 10 });
    const one = (await A.get("/admin/app-sales?q=%235")).json.items[0];
    expect((await A.get(`/admin/app-sales/${one.id}`)).status).toBe(200);
  });

  it("wishlist and point-earning orders return every row with user details", async () => {
    const u = await h.prisma.user.create({ data: { email: "w@example.test", name: "W" } });
    await h.prisma.wishlistItem.createMany({
      data: [
        { userId: u.id, productGid: "gid://shopify/Product/1", title: "A" },
        { userId: u.id, productGid: "gid://shopify/Product/2", title: "B" },
      ],
    });
    const w = (await A.get("/admin/wishlist")).json.wishlist;
    expect(w).toHaveLength(2);
    expect(w[0].user).toEqual({ id: u.id, email: "w@example.test", name: "W" });
    await h.prisma.loyaltyPoint.create({ data: { userId: u.id, delta: 9, reason: "order_paid", meta: { order_id: 123, total_price: "9.99" } } });
    expect((await A.get("/admin/orders")).json).toEqual([
      expect.objectContaining({ id: "123", total: 9.99, currency: "USD", customerEmail: "w@example.test", status: "paid" }),
    ]);
  });

  it("dashboard overview: counts and revenue reconcile with the rows", async () => {
    await h.prisma.user.create({ data: { email: "app@example.test", passwordHash: "x", name: null } });
    await h.prisma.user.create({ data: { email: "web@example.test" } });
    await h.prisma.appOrder.create({
      data: { shopifyOrderId: "o1", totalAmount: "25.00", financialStatus: "paid", orderCreatedAt: new Date(), lineItems: [] },
    });
    await h.prisma.appOrder.create({
      data: { shopifyOrderId: "o2", totalAmount: "99.00", financialStatus: "refunded", orderCreatedAt: new Date(), lineItems: [] },
    });
    const o = (await A.get("/admin/overview?days=30")).json;
    expect(o.appUsers.total).toBe(1);
    expect(o.sales.orders).toBe(2); // every app order in range is counted...
    expect(o.sales.revenue).toBe(25); // ...but refunded/voided ones add no revenue
    expect(o.sales.aov).toBe(25); // average over orders that count as revenue
    expect(o.sales.refundedOrVoided).toBe(1);
    expect(o.series).toHaveLength(31);
  });
});

describe("baseline: published mobile app contracts (must not change)", () => {
  it("balance, ledger, me, notification preference", async () => {
    const c = await userWithSession(h.prisma, { email: "app.user@example.test", name: "App" });
    await h.prisma.loyaltyPoint.createMany({
      data: [
        { userId: c.user.id, delta: 150, reason: "order_paid", createdAt: new Date(Date.now() - 2000) },
        { userId: c.user.id, delta: -40, reason: "redeem", createdAt: new Date(Date.now() - 1000) },
      ],
    });
    const C = api(h.base, c.token);
    const bal = (await C.get("/loyalty/balance")).json;
    expect(Object.keys(bal).sort()).toEqual(["balance", "customerId", "tier", "updatedAt"]);
    expect(bal.balance).toBe(110);
    expect(bal.tier).toEqual({ name: "Glow Up", minPoints: 101 });
    const ledger = (await C.get("/loyalty/ledger")).json;
    expect(ledger.items.map((i: any) => [i.delta, i.balanceAfter])).toEqual([
      [-40, 110],
      [150, 150],
    ]);
    expect(ledger.nextCursor).toBeNull();
    const me = await C.get("/users/me");
    expect(me.status).toBe(200);
    expect(me.json.user.email).toBe("app.user@example.test");
    expect(me.json.user).not.toHaveProperty("passwordHash");
    const off = await fetch(`${h.base}/users/me/notifications`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${c.token}` },
      body: JSON.stringify({ pushNotificationsEnabled: false }),
    });
    expect(off.status).toBe(200);
    expect((await h.prisma.user.findUnique({ where: { id: c.user.id } }))!.pushNotificationsEnabled).toBe(false);
    expect((await api(h.base).get("/loyalty/balance")).status).toBe(401);
  });

  it("device registration works signed in and as a guest", async () => {
    const c = await userWithSession(h.prisma, { email: "dev@example.test" });
    const reg = await api(h.base, c.token).post("/devices/register", { expoToken: "ExponentPushToken[abc123]", platform: "ios" });
    expect(reg.status).toBeLessThan(300);
    const guest = await api(h.base).post("/devices/register", { expoToken: "ExponentPushToken[guest1]", platform: "android" });
    expect(guest.status).toBeLessThan(300);
    expect(await h.prisma.deviceToken.count()).toBe(2);
  });
});
