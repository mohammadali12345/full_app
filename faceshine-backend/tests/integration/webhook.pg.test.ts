/**
 * Shopify order webhook against real PostgreSQL: duplicate and simultaneous deliveries.
 * Production on 2026-11-21 had 175 orders credited more than once; most pairs arrived within ~1 s
 * (orders/create and orders/paid together), which a read-then-write check cannot stop.
 * The earning rule itself (statuses paid/pending, 1 point per whole currency unit) must not change.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { deliverWebhook, resetDb, startApp, type Harness } from "./helpers/harness";

vi.mock("../../src/lib/push", () => ({ sendPush: vi.fn(), getPushReceipts: vi.fn(async () => ({ data: {} })) }));
vi.mock("../../src/lib/shopify", () => ({ sf: vi.fn(async () => ({})), adminGraphQL: vi.fn(async () => ({})) }));

let h: Harness;
beforeAll(async () => {
  h = await startApp();
});
afterAll(async () => {
  await h.close();
  await h.prisma.$disconnect();
});
beforeEach(async () => {
  await resetDb(h.prisma);
});

const order = (id: number, over: Record<string, unknown> = {}) => ({
  id,
  order_number: id % 10000,
  total_price: "74.90",
  financial_status: "paid",
  email: "buyer@example.test",
  customer: { id: 501, first_name: "Ann", last_name: "Lee" },
  ...over,
});

async function credits(userEmail = "buyer@example.test") {
  const u = await h.prisma.user.findUnique({ where: { email: userEmail } });
  if (!u) return [];
  return h.prisma.loyaltyPoint.findMany({ where: { userId: u.id, reason: "order_paid" }, orderBy: { createdAt: "asc" } });
}

describe("webhook idempotency", () => {
  it("simultaneous orders/create + orders/paid deliveries (x10) credit one order once", async () => {
    await h.prisma.user.create({ data: { email: "buyer@example.test", shopifyCustomer: "gid://shopify/Customer/501" } });
    const o = order(820001);
    const results = await Promise.all(
      Array.from({ length: 10 }, (_, i) => deliverWebhook(h.base, i % 2 ? "orders/paid" : "orders/create", o))
    );
    expect(results.every((r) => r.status === 200)).toBe(true);
    const rows = await credits();
    expect(rows).toHaveLength(1);
    expect(rows[0]!.delta).toBe(74); // rule unchanged: floor(total)
    expect(await h.prisma.loyaltyOrderCredit.count()).toBe(1);
    const claim = await h.prisma.loyaltyOrderCredit.findUnique({ where: { shopifyOrderId: "820001" } });
    expect(claim?.loyaltyPointId).toBe(rows[0]!.id);
  });

  it("simultaneous first-time deliveries for a brand-new customer create one user and one credit", async () => {
    const o = order(820002, { customer: { id: 777 }, email: "new@example.test" });
    const results = await Promise.all(Array.from({ length: 6 }, () => deliverWebhook(h.base, "orders/paid", o)));
    // A losing user-create race may answer 500 (unchanged behaviour, Shopify retries); points must stay single.
    expect(results.some((r) => r.status === 200)).toBe(true);
    for (let i = 0; i < 3; i++) await deliverWebhook(h.base, "orders/paid", o); // Shopify retries
    expect(await h.prisma.user.count({ where: { email: "new@example.test" } })).toBe(1);
    expect(await credits("new@example.test")).toHaveLength(1);
  });

  it("pending then paid for the same order credits once, at the pending delivery (pending rule unchanged)", async () => {
    await h.prisma.user.create({ data: { email: "buyer@example.test", shopifyCustomer: "gid://shopify/Customer/501" } });
    await deliverWebhook(h.base, "orders/create", order(820003, { financial_status: "pending" }));
    await deliverWebhook(h.base, "orders/paid", order(820003));
    const rows = await credits();
    expect(rows).toHaveLength(1);
    expect((rows[0]!.meta as any).financial_status).toBe("pending");
  });

  it("an order credited before this release (ledger row, no claim row) is not credited again", async () => {
    const u = await h.prisma.user.create({ data: { email: "buyer@example.test", shopifyCustomer: "gid://shopify/Customer/501" } });
    await h.prisma.loyaltyPoint.create({
      data: { userId: u.id, delta: 74, reason: "order_paid", meta: { order_id: 820004, total_price: "74.90", financial_status: "paid" } },
    });
    await Promise.all([deliverWebhook(h.base, "orders/paid", order(820004)), deliverWebhook(h.base, "orders/paid", order(820004))]);
    expect(await credits()).toHaveLength(1);
    expect(await h.prisma.loyaltyOrderCredit.count()).toBe(0);
  });

  it("different orders from the same customer each still credit (no over-blocking)", async () => {
    await h.prisma.user.create({ data: { email: "buyer@example.test", shopifyCustomer: "gid://shopify/Customer/501" } });
    await Promise.all([820010, 820011, 820012].map((id) => deliverWebhook(h.base, "orders/paid", order(id, { total_price: "10.50" }))));
    const rows = await credits();
    expect(rows).toHaveLength(3);
    expect(rows.reduce((s, r) => s + r.delta, 0)).toBe(30);
  });

  it("existing filters are unchanged: bad HMAC, unsupported topic, refunded status and zero total credit nothing", async () => {
    await h.prisma.user.create({ data: { email: "buyer@example.test", shopifyCustomer: "gid://shopify/Customer/501" } });
    const bad = await fetch(`${h.base}/webhooks/shopify`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Shopify-Topic": "orders/paid", "X-Shopify-Hmac-Sha256": "bad" },
      body: JSON.stringify(order(820020)),
    });
    expect(bad.status).toBe(401);
    expect((await deliverWebhook(h.base, "orders/updated", order(820021))).text).toMatch(/unsupported topic/);
    expect((await deliverWebhook(h.base, "orders/paid", order(820022, { financial_status: "refunded" }))).text).toMatch(/financial_status/);
    await deliverWebhook(h.base, "orders/paid", order(820023, { total_price: "0.40" }));
    expect(await credits()).toHaveLength(0);
    expect(await h.prisma.loyaltyOrderCredit.count()).toBe(0);
  });
});
