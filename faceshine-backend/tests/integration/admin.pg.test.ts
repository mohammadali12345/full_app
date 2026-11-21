/**
 * Admin API against real PostgreSQL. Two kinds of tests:
 *  - "baseline": current behaviour that must not change (BEHAVIOR-BASELINE.md);
 *  - "regression": confirmed defects; each failed before its fix.
 * Expo and Shopify are mocked: nothing leaves this machine.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { api, deliverWebhook, resetDb, startApp, userWithSession, type Harness } from "./helpers/harness";

const sendPush = vi.fn();
vi.mock("../../src/lib/push", () => ({
  sendPush: (...a: unknown[]) => sendPush(...a),
  getPushReceipts: vi.fn(async () => ({ data: {} })),
}));
vi.mock("../../src/lib/shopify", () => ({
  sf: vi.fn(async () => ({ product: { id: "gid://shopify/Product/1" } })),
  adminGraphQL: vi.fn(async () => ({})),
}));

let h: Harness;
let admin: Awaited<ReturnType<typeof userWithSession>>;
let A: ReturnType<typeof api>;

beforeAll(async () => {
  h = await startApp();
});
afterAll(async () => {
  await h.close();
  await h.prisma.$disconnect();
});
beforeEach(async () => {
  await resetDb(h.prisma);
  sendPush.mockReset();
  admin = await userWithSession(h.prisma, { email: "admin@faceshine.test", role: "ADMIN", name: "Admin" });
  A = api(h.base, admin.token);
});

const ADMIN_GETS = [
  "/admin/overview?days=30",
  "/admin/users",
  "/admin/orders",
  "/admin/wishlist",
  "/admin/loyalty/users",
  "/admin/loyalty/stats",
  "/admin/app-users",
  "/admin/app-users/summary",
  "/admin/app-users/export.csv",
  "/admin/app-users/giveaway/history",
  "/admin/app-sales",
  "/admin/app-sales/summary",
  "/admin/app-sales/export.csv",
  "/admin/push/history",
  "/admin/push/broadcast/preview",
];

describe("baseline: permissions on every admin read route", () => {
  it("401 without a token, 403 for a customer, 200 for an admin", async () => {
    const customer = await userWithSession(h.prisma, { email: "c@example.test" });
    for (const path of ADMIN_GETS) {
      expect((await api(h.base).get(path)).status, `anon ${path}`).toBe(401);
      expect((await api(h.base, customer.token).get(path)).status, `customer ${path}`).toBe(403);
      expect((await A.get(path)).status, `admin ${path}`).toBe(200);
    }
  });

  it("admin write routes refuse customers", async () => {
    const customer = await userWithSession(h.prisma, { email: "c2@example.test" });
    const C = api(h.base, customer.token);
    expect((await C.post("/admin/push/broadcast", { title: "t", body: "b" })).status).toBe(403);
    expect((await C.post("/admin/app-users/giveaway/draw", { winnerCount: 1, selectionMode: "allEligible" })).status).toBe(403);
    expect((await C.del(`/admin/users/${admin.user.id}`)).status).toBe(403);
    expect((await C.post("/loyalty/add", { userId: customer.user.id, delta: 100, reason: "x" })).status).toBe(403);
    expect(sendPush).not.toHaveBeenCalled();
    expect(await h.prisma.loyaltyPoint.count()).toBe(0);
  });

  it("an admin demoted in the database loses access on the next request", async () => {
    await h.prisma.user.update({ where: { id: admin.user.id }, data: { role: "USER" } });
    expect((await A.get("/admin/users")).status).toBe(403);
  });
});

describe("baseline: sessions", () => {
  it("logout revokes the session server-side; an expired session is refused", async () => {
    expect((await A.get("/admin/users")).status).toBe(200);
    expect((await A.post("/auth/logout")).status).toBe(204);
    expect((await A.get("/admin/users")).status).toBe(401);

    const other = await userWithSession(h.prisma, { email: "a2@faceshine.test", role: "ADMIN" });
    await h.prisma.session.update({ where: { jwtId: other.jti }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await api(h.base, other.token).get("/admin/users")).status).toBe(401);
  });

  it("real login: admin bcrypt password works, wrong password 401, deleted-in-app account 403", async () => {
    const { hash } = await import("../../src/lib/hash");
    await h.prisma.user.create({ data: { email: "owner@faceshine.test", role: "ADMIN", passwordHash: await hash("Correct-horse-1") } });
    const ok = await api(h.base).post("/auth/login", { email: "owner@faceshine.test", password: "Correct-horse-1" });
    expect(ok.status).toBe(200);
    expect(ok.json.user.role).toBe("ADMIN");
    expect((await api(h.base, ok.json.token).get("/admin/users")).status).toBe(200);
    expect((await api(h.base).post("/auth/login", { email: "owner@faceshine.test", password: "wrong-password" })).status).toBe(401);

    await h.prisma.user.create({
      data: { email: "gone@example.test", name: "__DELETED_ACCOUNT_BLOCKED__", passwordHash: await hash("Whatever-1") },
    });
    expect((await api(h.base).post("/auth/login", { email: "gone@example.test", password: "Whatever-1" })).status).toBe(403);
  });

  it("a token signed with another secret or algorithm is refused", async () => {
    const jwt = (await import("jsonwebtoken")).default;
    const forged = jwt.sign({ sub: admin.user.id, jti: admin.jti }, "not-the-secret", { algorithm: "HS256" });
    expect((await api(h.base, forged).get("/admin/users")).status).toBe(401);
    const unsigned = jwt.sign({ sub: admin.user.id, jti: admin.jti }, "", { algorithm: "none" } as any);
    expect((await api(h.base, unsigned).get("/admin/users")).status).toBe(401);
  });
});

describe("baseline: account deletion safeguards", () => {
  it("refuses self, admins, guest and unknown; deletes a customer with cascade", async () => {
    const other = await h.prisma.user.create({ data: { email: "a3@faceshine.test", role: "ADMIN" } });
    const guest = await h.prisma.user.create({ data: { email: "guest@faceshine.app" } });
    const cust = await h.prisma.user.create({ data: { email: "web.customer@example.test" } });
    await h.prisma.loyaltyPoint.create({ data: { userId: cust.id, delta: 5, reason: "order_paid" } });
    await h.prisma.deviceToken.create({ data: { userId: cust.id, expoToken: "ExponentPushToken[cust]", platform: "ios" } });

    expect((await A.del(`/admin/users/${admin.user.id}`)).status).toBe(400);
    expect((await A.del(`/admin/users/${other.id}`)).json.code).toBe("ADMIN_ACCOUNT");
    expect((await A.del(`/admin/users/${guest.id}`)).json.code).toBe("GUEST_ACCOUNT");
    expect((await A.del(`/admin/users/does-not-exist`)).status).toBe(404);
    expect((await A.del(`/admin/users/${cust.id}`)).status).toBe(200);
    expect(await h.prisma.user.count({ where: { id: cust.id } })).toBe(0);
    expect(await h.prisma.loyaltyPoint.count({ where: { userId: cust.id } })).toBe(0);
    expect(await h.prisma.deviceToken.count({ where: { userId: cust.id } })).toBe(0);
  });
});

describe("baseline: giveaway rules (real SQL, NULL names)", () => {
  it("selected mode draws only among eligible selected users; NULL-name users are eligible", async () => {
    const mk = (email: string, extra: Record<string, unknown> = {}) =>
      h.prisma.user.create({ data: { email, passwordHash: "x", ...extra } });
    const nameless = await mk("nameless@example.test", { name: null });
    const named = await mk("named@example.test", { name: "Named" });
    const deleted = await mk("deleted@example.test", { name: "__DELETED_ACCOUNT_BLOCKED__" });
    const webOnly = await h.prisma.user.create({ data: { email: "web@example.test", passwordHash: null } });
    await mk("not.selected@example.test");

    const r = await A.post("/admin/app-users/giveaway/draw", {
      winnerCount: 10,
      selectionMode: "selected",
      selectedUserIds: [nameless.id, named.id, deleted.id, webOnly.id],
    });
    expect(r.status).toBe(200);
    expect(r.json.eligibleCount).toBe(2);
    expect(r.json.winners.map((w: any) => w.email).sort()).toEqual(["named@example.test", "nameless@example.test"]);
    expect(await h.prisma.giveawayDraw.count()).toBe(1);

    const all = await A.post("/admin/app-users/giveaway/draw", { winnerCount: 1, selectionMode: "allEligible" });
    expect(all.json.eligibleCount).toBe(3); // nameless, named, not.selected
    expect((await A.get("/admin/app-users/summary")).json.totalEligible).toBe(3);
  });
});

describe("baseline: push broadcast safety (Expo mocked)", () => {
  beforeEach(() => {
    sendPush.mockImplementation(async (tokens: string[]) => ({ data: tokens.map((_, i) => ({ status: "ok", id: `t${i}` })) }));
  });

  it("recipients include nameless customers and guests, exclude opted-out and deleted", async () => {
    const mk = async (email: string, token: string, extra: Record<string, unknown> = {}) => {
      const u = await h.prisma.user.create({ data: { email, ...extra } });
      await h.prisma.deviceToken.create({ data: { userId: u.id, expoToken: token, platform: "ios" } });
    };
    await mk("nameless@example.test", "ExponentPushToken[a]", { name: null });
    await mk("guest@faceshine.app", "ExponentPushToken[g]");
    await mk("off@example.test", "ExponentPushToken[off]", { pushNotificationsEnabled: false });
    await mk("deleted@example.test", "ExponentPushToken[del]", { name: "__DELETED_ACCOUNT_BLOCKED__" });

    const preview = await A.get("/admin/push/broadcast/preview");
    expect(preview.json.recipients).toBe(2);
    const sent = await A.post("/admin/push/broadcast", { title: "Hello", body: "World", idempotencyKey: "key-12345678" });
    expect(sent.status).toBe(200);
    expect(sent.json.total).toBe(2);
    expect(sendPush.mock.calls[0]![0].sort()).toEqual(["ExponentPushToken[a]", "ExponentPushToken[g]"]);

    // Same key → replay, never a second send. Same content → 409 unless allowRepeat.
    const replay = await A.post("/admin/push/broadcast", { title: "Hello", body: "World", idempotencyKey: "key-12345678" });
    expect(replay.json.replayed).toBe(true);
    const dup = await A.post("/admin/push/broadcast", { title: "Hello", body: "World", idempotencyKey: "key-87654321" });
    expect(dup.status).toBe(409);
    expect(dup.json.code).toBe("DUPLICATE_BROADCAST");
    expect(sendPush).toHaveBeenCalledTimes(1);
    expect(await h.prisma.pushNotification.count()).toBe(1);
  });

  it("validation: empty title is rejected before anything is sent", async () => {
    const r = await A.post("/admin/push/broadcast", { title: "", body: "x" });
    expect(r.status).toBe(400);
    expect(sendPush).not.toHaveBeenCalled();
  });
});

describe("baseline: loyalty figures (real SQL aggregation)", () => {
  it("users and stats match the ledger", async () => {
    const u1 = await h.prisma.user.create({ data: { email: "u1@example.test", name: "U1" } });
    const u2 = await h.prisma.user.create({ data: { email: "u2@example.test" } });
    await h.prisma.loyaltyPoint.createMany({
      data: [
        { userId: u1.id, delta: 120, reason: "order_paid" },
        { userId: u1.id, delta: -100, reason: "redeem" },
        { userId: u1.id, delta: 30, reason: "order_paid" },
        { userId: u2.id, delta: 75, reason: "order_paid" },
      ],
    });
    const users = (await A.get("/admin/loyalty/users")).json as any[];
    const r1 = users.find((u) => u.id === u1.id);
    expect(r1).toMatchObject({ totalPoints: 50, totalEarned: 150, totalSpent: 100, orderCount: 2 });
    expect(users.find((u) => u.id === u2.id)).toMatchObject({ totalPoints: 75, totalEarned: 75, totalSpent: 0, orderCount: 1 });
    expect(users.find((u) => u.id === admin.user.id)).toMatchObject({ totalPoints: 0, orderCount: 0 });

    const stats = (await A.get("/admin/loyalty/stats")).json;
    expect(stats).toMatchObject({ totalUsers: 3, totalPointsIssued: 225, totalPointsRedeemed: 100, averagePointsPerUser: 75 });
    expect(stats.topEarners.map((t: any) => [t.email, t.totalPoints, t.orderCount])).toEqual([
      ["u2@example.test", 75, 1],
      ["u1@example.test", 50, 2],
    ]);
  });
});

describe("regression: confirmed defects", () => {
  it("R1 point-earning order detail opens for a real webhook order (numeric Shopify id)", async () => {
    const u = await h.prisma.user.create({ data: { email: "buyer@example.test", name: "Buyer" } });
    await h.prisma.loyaltyPoint.create({
      data: { userId: u.id, delta: 42, reason: "order_paid", meta: { order_id: 5551234567890, total_price: "42.50", financial_status: "paid" } },
    });
    const list = (await A.get("/admin/orders")).json as any[];
    expect(list[0].id).toBe("5551234567890");
    const detail = await A.get(`/admin/orders/${encodeURIComponent(list[0].id)}`);
    expect(detail.status).toBe(200);
    expect(detail.json).toMatchObject({ id: "5551234567890", total: 42.5, customerEmail: "buyer@example.test" });
  });

  it("R2 a repeated webhook delivery for the same order credits points once", async () => {
    const u = await h.prisma.user.create({ data: { email: "loyal@example.test", shopifyCustomer: "gid://shopify/Customer/77" } });
    const order = { id: 9990001, order_number: 1001, total_price: "60.00", financial_status: "paid", email: "loyal@example.test", customer: { id: 77 } };
    expect((await deliverWebhook(h.base, "orders/paid", order)).status).toBe(200);
    expect((await deliverWebhook(h.base, "orders/paid", order)).status).toBe(200); // Shopify retry
    const rows = await h.prisma.loyaltyPoint.findMany({ where: { userId: u.id, reason: "order_paid" } });
    expect(rows).toHaveLength(1);
    expect(rows[0]!.delta).toBe(60);
  });

  it("R3 member ledger balance includes entries older than the latest 100", async () => {
    const u = await h.prisma.user.create({ data: { email: "heavy@example.test" } });
    await h.prisma.loyaltyPoint.createMany({
      data: Array.from({ length: 130 }, (_, i) => ({ userId: u.id, delta: 1, reason: "order_paid", createdAt: new Date(Date.now() - i * 60_000) })),
    });
    const d = (await A.get(`/admin/loyalty/${u.id}`)).json;
    expect(d.history).toHaveLength(100);
    expect(d.balance).toBe(130); // same number the app's /loyalty/balance shows
  });

  it("R4 CSV exports neutralise spreadsheet formulas in customer-controlled text", async () => {
    await h.prisma.user.create({ data: { email: "evil@example.test", passwordHash: "x", name: '=HYPERLINK("http://x.test","click")' } });
    const csv = (await A.get("/admin/app-users/export.csv")).text;
    expect(csv).toContain(`"'=HYPERLINK(""http://x.test"",""click"")"`);
    expect(csv).not.toMatch(/(^|,)=HYPERLINK/m);

    await h.prisma.appOrder.create({
      data: { shopifyOrderId: "gid://shopify/Order/1", orderName: "#1", customerName: "+cmd|' /C calc'!A0", totalAmount: "1.00", lineItems: [] },
    });
    const sales = (await A.get("/admin/app-sales/export.csv")).text;
    expect(sales).toContain("'+cmd|");
  });
});
