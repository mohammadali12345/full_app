/**
 * Scale measurement (not part of the regular run): SCALE=1 npx vitest run -c vitest.integration.config.mts scale
 * Fills the isolated test database with production-sized volumes via generate_series and times the
 * admin endpoints and the app's balance query. Prints a table; asserts only that everything answers.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { api, resetDb, startApp, userWithSession, type Harness } from "./helpers/harness";

vi.mock("../../src/lib/push", () => ({ sendPush: vi.fn(), getPushReceipts: vi.fn() }));

const RUN = process.env.SCALE === "1";
const USERS = Number(process.env.SCALE_USERS ?? 20000);
const POINTS = Number(process.env.SCALE_POINTS ?? 200000);
const DEVICES = Number(process.env.SCALE_DEVICES ?? 25000);
const ORDERS = Number(process.env.SCALE_ORDERS ?? 20000);
const WISH = Number(process.env.SCALE_WISH ?? 30000);

let h: Harness;
const results: Array<{ what: string; ms: number; note?: string }> = [];

async function time<T>(what: string, fn: () => Promise<T>, note?: string) {
  const t0 = performance.now();
  const out = await fn();
  results.push({ what, ms: Math.round(performance.now() - t0), note });
  return out;
}

describe.runIf(RUN)("scale", () => {
  beforeAll(async () => {
    h = await startApp();
    await resetDb(h.prisma);
    const p = h.prisma;
    await p.$executeRawUnsafe(`INSERT INTO "User"(id,email,name,"passwordHash",role,"pushNotificationsEnabled","createdAt","updatedAt")
      SELECT 'u'||g, 'user'||g||'@example.test', CASE WHEN g%4=0 THEN NULL ELSE 'Name '||g END, CASE WHEN g%5=0 THEN NULL ELSE 'x' END,
             'USER', g%10<>0, now()-(g%400)*interval '1 day', now() FROM generate_series(1,${USERS}) g`);
    await p.$executeRawUnsafe(`INSERT INTO "LoyaltyPoint"(id,"userId",delta,reason,meta,"createdAt")
      SELECT 'lp'||g, 'u'||(1+(g::bigint*7919)%${USERS}), CASE WHEN g%6=0 THEN -50 ELSE 10+g%90 END,
             CASE WHEN g%6=0 THEN 'redeem' ELSE 'order_paid' END, jsonb_build_object('order_id', 4000000000000+g, 'total_price', (10+g%90)::text),
             now()-(g%365)*interval '1 day' FROM generate_series(1,${POINTS}) g`);
    await p.$executeRawUnsafe(`INSERT INTO "DeviceToken"(id,"userId","expoToken",platform,"createdAt")
      SELECT 'd'||g, 'u'||(1+(g::bigint*104729)%${USERS}), 'ExponentPushToken[scale'||g||']', CASE WHEN g%2=0 THEN 'ios' ELSE 'android' END, now()
      FROM generate_series(1,${DEVICES}) g`);
    await p.$executeRawUnsafe(`INSERT INTO "AppOrder"(id,"shopifyOrderId","orderNumber","orderName","customerEmail","totalAmount",currency,"financialStatus","orderCreatedAt","lineItems","createdAt","updatedAt")
      SELECT 'o'||g, 'gid://shopify/Order/'||g, g, '#'||g, 'user'||(1+g%${USERS})||'@example.test', (10+g%200)::text||'.00', 'USD',
             CASE WHEN g%20=0 THEN 'refunded' ELSE 'paid' END, now()-(g%365)*interval '1 day', '[]'::jsonb, now(), now()
      FROM generate_series(1,${ORDERS}) g`);
    await p.$executeRawUnsafe(`INSERT INTO "WishlistItem"(id,"userId","productGid",title,"addedAt")
      SELECT 'w'||g, 'u'||(1+g%${USERS}), 'gid://shopify/Product/'||(g%500), 'Product '||(g%500), now()
      FROM generate_series(1,${WISH}) g ON CONFLICT DO NOTHING`);
    await p.$executeRawUnsafe(`ANALYZE`);
  }, 600_000);

  afterAll(async () => {
    console.table(results);
    await resetDb(h.prisma);
    await h.close();
    await h.prisma.$disconnect();
  });

  it("times admin endpoints and the app balance query", async () => {
    const admin = await userWithSession(h.prisma, { email: "admin@faceshine.test", role: "ADMIN" });
    const A = api(h.base, admin.token);
    const paths = [
      "/admin/overview?days=30",
      "/admin/overview?days=365",
      "/admin/loyalty/users",
      "/admin/loyalty/stats",
      "/admin/users",
      "/admin/wishlist",
      "/admin/orders",
      "/admin/app-users?page=1&limit=25",
      "/admin/app-users?q=user123",
      "/admin/app-sales?page=1&limit=25",
      "/admin/app-sales/summary",
      "/admin/push/broadcast/preview",
    ];
    for (const path of paths) {
      await A.get(path); // warm
      const r = await time(`GET ${path}`, () => A.get(path), undefined);
      results[results.length - 1]!.note = `${r.status} · ${(r.text.length / 1024).toFixed(0)} KB`;
      expect(r.status, path).toBe(200);
    }

    // Previous implementation of /admin/loyalty/users, for comparison (every user with every ledger row).
    await time("old loyalty/users query (include all ledger rows)", () =>
      h.prisma.user.findMany({ include: { loyalty: { orderBy: { createdAt: "desc" } } } })
    );

    // App: GET /loyalty/balance runs SUM(delta) WHERE userId = $1, without and with an index.
    const balance = (label: string) =>
      time(label, async () => {
        for (let i = 1; i <= 50; i++) await h.prisma.loyaltyPoint.aggregate({ where: { userId: `u${i * 13}` }, _sum: { delta: true } });
      }, "50 balance lookups");
    // The migration 20261121120000 adds LoyaltyPoint_userId_idx; drop it briefly to measure the difference.
    await h.prisma.$executeRawUnsafe(`DROP INDEX IF EXISTS "LoyaltyPoint_userId_idx"`);
    await balance("balance ×50, no index on LoyaltyPoint.userId");
    await h.prisma.$executeRawUnsafe(`CREATE INDEX "LoyaltyPoint_userId_idx" ON "LoyaltyPoint"("userId")`);
    await balance("balance ×50, with index (migration)");
  }, 600_000);
});
