import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import express from "express";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakePrisma } from "./helpers/fakePrisma";
import { computeOverview, type OverviewInput } from "../src/lib/adminOverview";

const fake = createFakePrisma();
// Extras this suite needs, kept local so the shared helper stays unchanged.
const draws: any[] = [];
fake.user.count = async () => fake.__db.users.length;
fake.giveawayDraw = {
  create: async ({ data }: any) => {
    const row = { id: `draw_${draws.length + 1}`, drawnAt: new Date(), ...data };
    draws.push(row);
    return row;
  },
};
vi.mock("../src/lib/prisma", () => ({ prisma: fake }));
vi.mock("../src/lib/push", () => ({ sendPush: vi.fn(), getPushReceipts: vi.fn() }));
vi.mock("../src/lib/shopify", () => ({ sf: vi.fn(), adminGraphQL: vi.fn() }));

let server: Server;
let base = "";
let sign: (sub: string, jti: string) => string;

beforeAll(async () => {
  ({ sign } = await import("../src/lib/jwt"));
  const { default: admin } = await import("../src/routes/admin");
  const app = express();
  app.use(express.json());
  app.use("/admin", admin);
  server = app.listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));

async function account(email: string, extra: Record<string, unknown> = {}) {
  const u = await fake.user.create({ data: { email, passwordHash: "x", ...extra } });
  const jti = `jti_${u.id}`;
  fake.__db.sessions.push({ jwtId: jti, userId: u.id, expiresAt: new Date(Date.now() + 3600_000) });
  return { user: u, bearer: sign(u.id, jti) };
}

let admin: { user: any; bearer: string };
beforeEach(async () => {
  fake.__db.users.length = 0;
  fake.__db.sessions.length = 0;
  fake.__db.points.length = 0;
  draws.length = 0;
  admin = await account("admin@example.com", { role: "ADMIN" });
});

const req = (method: string, path: string, body?: unknown, bearer: string | null = admin.bearer) =>
  fetch(`${base}/admin${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

describe("loyalty overview routes", () => {
  it("GET /admin/loyalty/users and /loyalty/stats are reachable (were shadowed by /loyalty/:userId)", async () => {
    const c = await account("c@example.com");
    await fake.loyaltyPoint.create({ data: { userId: c.user.id, delta: 40, reason: "order_paid", createdAt: new Date() } });
    const users = await req("GET", "/loyalty/users");
    expect(users.status).toBe(200);
    expect(Array.isArray(await users.json())).toBe(true);
    const stats = await req("GET", "/loyalty/stats");
    expect(stats.status).toBe(200);
    // The figures are aggregated in SQL now; they are checked against real PostgreSQL in
    // tests/integration/admin.pg.test.ts ("users and stats match the ledger").
    expect(await stats.json()).toHaveProperty("totalPointsIssued");
  });

  it("GET /admin/loyalty/:userId still returns one user's ledger", async () => {
    const c = await account("c@example.com");
    await fake.loyaltyPoint.create({ data: { userId: c.user.id, delta: 15, reason: "order_paid", createdAt: new Date() } });
    const res = await req("GET", `/loyalty/${c.user.id}`);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ balance: 15 });
  });

  it("refuses non-admins", async () => {
    const c = await account("c@example.com");
    expect((await req("GET", "/loyalty/users", undefined, c.bearer)).status).toBe(403);
    expect((await req("GET", "/overview", undefined, c.bearer)).status).toBe(403);
    expect((await req("GET", "/overview", undefined, null)).status).toBe(401);
  });
});

describe("DELETE /admin/users/:id safety", () => {
  it("refuses admin accounts and the shared guest account, allows customers", async () => {
    const other = await account("other-admin@example.com", { role: "ADMIN" });
    const guest = await fake.user.create({ data: { email: "guest@faceshine.app" } });
    const c = await account("c@example.com");
    expect((await req("DELETE", `/users/${other.user.id}`)).status).toBe(400);
    expect((await req("DELETE", `/users/${guest.id}`)).status).toBe(400);
    expect((await req("DELETE", `/users/${admin.user.id}`)).status).toBe(400);
    expect((await req("DELETE", `/users/missing`)).status).toBe(404);
    expect((await req("DELETE", `/users/${c.user.id}`)).status).toBe(200);
    expect(fake.__db.users.some((u: any) => u.id === c.user.id)).toBe(false);
  });
});

describe("giveaway selection", () => {
  it("draws only among the selected eligible users", async () => {
    const picked: string[] = [];
    for (let i = 0; i < 12; i++) {
      const u = await account(`u${i}@example.com`);
      if (i < 3) picked.push(u.user.id);
    }
    for (let round = 0; round < 10; round++) {
      const res = await req("POST", "/app-users/giveaway/draw", {
        selectionMode: "selected",
        selectedUserIds: picked,
        winnerCount: 2,
      });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.eligibleCount).toBe(3);
      for (const w of body.winners) expect(["u0@example.com", "u1@example.com", "u2@example.com"]).toContain(w.email);
    }
  });

  it("ignores selected ids that are not eligible app users (admins)", async () => {
    const u = await account("u@example.com");
    const res = await req("POST", "/app-users/giveaway/draw", {
      selectionMode: "selected",
      selectedUserIds: [u.user.id, admin.user.id],
      winnerCount: 5,
    });
    const body = await res.json();
    expect(body.eligibleCount).toBe(1);
    expect(body.winners.map((w: any) => w.email)).toEqual(["u@example.com"]);
  });

  it("keeps the original all-eligible behaviour when no mode is sent", async () => {
    for (let i = 0; i < 4; i++) await account(`u${i}@example.com`);
    const body = await (await req("POST", "/app-users/giveaway/draw", { winnerCount: 1 })).json();
    expect(body.eligibleCount).toBe(4);
  });

  it("rejects selected mode without ids", async () => {
    const res = await req("POST", "/app-users/giveaway/draw", { selectionMode: "selected", winnerCount: 1 });
    expect(res.status).toBe(400);
  });
});

describe("computeOverview", () => {
  const now = new Date("2026-11-17T12:00:00Z");
  const ago = (d: number) => new Date(now.getTime() - d * 86_400_000);
  const user = (id: string, extra: Partial<OverviewInput["users"][number]> = {}) => ({
    id,
    email: `${id}@example.test`,
    name: id,
    role: "USER",
    hasPassword: true,
    shopifyLinked: false,
    pushNotificationsEnabled: true,
    createdAt: ago(3),
    ...extra,
  });
  const input: OverviewInput = {
    now,
    days: 30,
    users: [
      user("a"),
      user("b", { createdAt: ago(40), pushNotificationsEnabled: false }),
      user("admin", { role: "ADMIN" }),
      user("guest", { email: "guest@faceshine.app", hasPassword: false }),
      user("web", { hasPassword: false }),
      user("del", { name: "__DELETED_ACCOUNT_BLOCKED__" }),
    ],
    devices: [
      { userId: "a", platform: "ios", createdAt: ago(2) },
      { userId: "b", platform: "android", createdAt: ago(39) },
      { userId: "guest", platform: "ios", createdAt: ago(1) },
    ],
    reachable: [
      { userId: "a", platform: "ios", createdAt: ago(2) },
      { userId: "guest", platform: "ios", createdAt: ago(1) },
    ],
    points: [
      { delta: 50, reason: "order_paid", createdAt: ago(2) },
      { delta: -20, reason: "redeem", createdAt: ago(1) },
      { delta: 30, reason: "order_paid", createdAt: ago(45) },
    ],
    orders: [
      { orderName: "#1", totalAmount: "50.00", currency: "USD", financialStatus: "paid", customerEmail: "a@x", customerName: null, at: ago(2) },
      { orderName: "#2", totalAmount: "20.00", currency: "USD", financialStatus: "refunded", customerEmail: "b@x", customerName: null, at: ago(5) },
      { orderName: "#0", totalAmount: "30.00", currency: "USD", financialStatus: "paid", customerEmail: "a@x", customerName: null, at: ago(45) },
    ],
    pushes: [{ id: "p1", title: "Hi", createdAt: ago(4), sentCount: 9, failedCount: 1, totalCount: 10, state: "sent" }],
    giveaways: [],
    wishlist: [
      { productGid: "g1", title: "Serum" },
      { productGid: "g1", title: "Serum" },
      { productGid: "g2", title: "Toner" },
    ],
  };
  const o = computeOverview(input);

  it("counts only real app users (no admin, guest, website-only or deleted rows)", () => {
    expect(o.appUsers.total).toBe(2);
    expect(o.appUsers.newInRange).toBe(1);
    expect(o.appUsers.newPrevRange).toBe(1);
    expect(o.appUsers.optedOut).toBe(1);
    expect(o.accounts).toMatchObject({ total: 6, admins: 1, websiteOnly: 1, deleted: 1 });
  });

  it("excludes refunded orders from revenue but still counts them as orders", () => {
    expect(o.sales.orders).toBe(2);
    expect(o.sales.revenue).toBe(50);
    expect(o.sales.refundedOrVoided).toBe(1);
    expect(o.sales.previous.revenue).toBe(30);
  });

  it("splits loyalty issued/redeemed by range", () => {
    expect(o.loyalty).toMatchObject({ issuedInRange: 50, redeemedInRange: 20, issuedAllTime: 80, outstanding: 60 });
  });

  it("reports push acceptance from history, devices, series and wishlist demand", () => {
    expect(o.push).toMatchObject({ broadcastsInRange: 1, acceptedInRange: 9, acceptanceRate: 90 });
    expect(o.devices).toMatchObject({ total: 3, guest: 1, reachable: 2, reachableGuest: 1, reachableByPlatform: { ios: 2 }, optedOut: 1, newInRange: 2 });
    expect(o.series.length).toBeGreaterThanOrEqual(30);
    expect(o.series.reduce((s, d) => s + d.revenue, 0)).toBe(50);
    expect(o.wishlistTop[0]).toEqual({ productGid: "g1", title: "Serum", count: 2 });
  });

  it("declares unmeasurable metrics instead of estimating them", () => {
    expect(o.unavailable.map((u) => u.metric)).toContain("Active users");
  });
});

describe("accounts without a name (NULL-safe deletion filter)", () => {
  it("uses an explicit name IS NULL branch, because SQL NOT (name = marker) drops NULL names", async () => {
    const { notDeletedAccountWhere, appUserWhere } = await import("../src/lib/appUsers");
    expect(notDeletedAccountWhere()).toEqual({ OR: [{ name: null }, { NOT: { name: "__DELETED_ACCOUNT_BLOCKED__" } }] });
    // A caller's search OR must not replace the deletion filter.
    const w = appUserWhere({ OR: [{ email: { contains: "x" } }] }) as any;
    expect(w.AND).toHaveLength(3);
    expect(w.AND[1]).toEqual(notDeletedAccountWhere());
  });

  it("broadcast preview counts a nameless customer's device and still excludes deleted accounts", async () => {
    const nameless = await account("nameless@example.com", { name: null });
    const deleted = await account("gone@example.com", { name: "__DELETED_ACCOUNT_BLOCKED__" });
    fake.__db.devices.length = 0;
    fake.__db.devices.push(
      { id: "d1", userId: nameless.user.id, platform: "ios", expoToken: "ExponentPushToken[a]", createdAt: new Date() },
      { id: "d2", userId: deleted.user.id, platform: "ios", expoToken: "ExponentPushToken[b]", createdAt: new Date() }
    );
    const body = await (await req("GET", "/push/broadcast/preview")).json();
    expect(body.recipients).toBe(1);
  });
});

describe("computeOverview day buckets", () => {
  it("buckets records created on the first, partial day of the range (crashed before)", () => {
    const now = new Date("2026-11-20T15:25:00Z");
    const justInside = new Date(now.getTime() - 30 * 86_400_000 + 60_000); // 2026-10-21T15:26Z
    const o = computeOverview({
      now,
      days: 30,
      users: [{ id: "u", email: "u@example.test", name: null, role: "USER", hasPassword: true, shopifyLinked: false, pushNotificationsEnabled: true, createdAt: justInside }],
      devices: [],
      reachable: [],
      points: [{ delta: 5, reason: "order_paid", createdAt: justInside }],
      orders: [{ orderName: "#1", totalAmount: "9.00", currency: "USD", financialStatus: "paid", customerEmail: null, customerName: null, at: justInside }],
      pushes: [],
      giveaways: [],
      wishlist: [],
    });
    expect(o.series[0].date).toBe("2026-10-21");
    expect(o.series[0]).toMatchObject({ signups: 1, orders: 1, revenue: 9, pointsIssued: 5 });
    expect(o.series.at(-1)!.date).toBe("2026-11-20");
    expect(new Set(o.series.map((d) => d.date)).size).toBe(o.series.length);
  });
});
