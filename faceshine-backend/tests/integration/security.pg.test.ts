/**
 * Authorization, integrity and logging guards against real PostgreSQL.
 * The admin route list is read from the routers themselves, so a future route that forgets
 * `auth, adminOnly` fails this test.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { api, resetDb, startApp, userWithSession, type Harness } from "./helpers/harness";

const sendPush = vi.fn();
vi.mock("../../src/lib/push", () => ({ sendPush: (...a: unknown[]) => sendPush(...a), getPushReceipts: vi.fn(async () => ({ data: {} })) }));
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
  sendPush.mockReset();
});

type Layer = { route?: { path: string; methods: Record<string, boolean> }; handle?: { stack?: Layer[] } };
function routesOf(stack: Layer[], prefix: string): Array<{ method: string; path: string }> {
  const out: Array<{ method: string; path: string }> = [];
  for (const l of stack) {
    if (l.route) {
      for (const m of Object.keys(l.route.methods)) out.push({ method: m.toUpperCase(), path: prefix + l.route.path });
    } else if (l.handle?.stack) {
      out.push(...routesOf(l.handle.stack, prefix));
    }
  }
  return out;
}

describe("authorization", () => {
  it("every /admin route (and /loyalty/add) refuses anonymous (401) and customer (403) callers and changes nothing", async () => {
    const { default: adminRouter } = await import("../../src/routes/admin");
    const routes = [
      ...routesOf((adminRouter as unknown as { stack: Layer[] }).stack, "/admin"),
      { method: "POST", path: "/loyalty/add" },
    ];
    expect(routes.length).toBeGreaterThanOrEqual(31);

    const customer = await userWithSession(h.prisma, { email: "c@example.test" });
    const victim = await h.prisma.user.create({ data: { email: "v@example.test", passwordHash: "x" } });
    const anon = api(h.base);
    const cust = api(h.base, customer.token);
    const call = (c: ReturnType<typeof api>, m: string, p: string) =>
      m === "GET" ? c.get(p) : m === "DELETE" ? c.del(p) : c.post(p, { userId: victim.id, delta: 5, reason: "x", title: "t", body: "b" });

    const failures: string[] = [];
    for (const r of routes) {
      const path = r.path.replace(/:userId/g, victim.id).replace(/:[A-Za-z]+/g, "x1");
      const a = await call(anon, r.method, path);
      const c = await call(cust, r.method, path);
      if (a.status !== 401) failures.push(`${r.method} ${r.path} anonymous -> ${a.status}`);
      if (c.status !== 403) failures.push(`${r.method} ${r.path} customer -> ${c.status}`);
    }
    expect(failures).toEqual([]);
    expect(sendPush).not.toHaveBeenCalled();
    expect(await h.prisma.user.count({ where: { id: victim.id } })).toBe(1);
    expect(await h.prisma.loyaltyPoint.count()).toBe(0);
  });

  it("a demoted admin loses admin access on the next request; a revoked session is refused", async () => {
    const a = await userWithSession(h.prisma, { email: "a@example.test", role: "ADMIN" });
    const A = api(h.base, a.token);
    expect((await A.get("/admin/users")).status).toBe(200);
    await h.prisma.user.update({ where: { id: a.user.id }, data: { role: "USER" } });
    expect((await A.get("/admin/users")).status).toBe(403);
    await h.prisma.session.deleteMany({ where: { userId: a.user.id } });
    expect((await A.get("/loyalty/balance")).status).toBe(401);
  });

  it("tokens signed with another algorithm or secret are refused", async () => {
    const jwt = (await import("jsonwebtoken")).default;
    const a = await userWithSession(h.prisma, { email: "a2@example.test", role: "ADMIN" });
    const forged = jwt.sign({ sub: a.user.id, jti: a.jti }, "wrong-secret", { algorithm: "HS256" });
    const none = jwt.sign({ sub: a.user.id, jti: a.jti }, "", { algorithm: "none" as never });
    expect((await api(h.base, forged).get("/admin/users")).status).toBe(401);
    expect((await api(h.base, none).get("/admin/users")).status).toBe(401);
  });
});

describe("integrity", () => {
  it("simultaneous redeems cannot overdraw a balance (same rule and responses)", async () => {
    const c = await userWithSession(h.prisma, { email: "r@example.test" });
    await h.prisma.loyaltyPoint.create({ data: { userId: c.user.id, delta: 100, reason: "order_paid", meta: { order_id: 1 } } });
    const C = api(h.base, c.token);
    const res = await Promise.all(Array.from({ length: 8 }, () => C.post("/loyalty/redeem", { amount: 60 })));
    expect(res.filter((r) => r.status === 200)).toHaveLength(1);
    expect(res.filter((r) => r.status === 400 && r.json?.error === "Insufficient points")).toHaveLength(7);
    expect((await C.get("/loyalty/balance")).json.balance).toBe(40);
  });
});

describe("operational logging", () => {
  it("logs failed requests with method, path and status but no query string", async () => {
    const log = vi.spyOn(console, "log");
    const a = await userWithSession(h.prisma, { email: "a3@example.test", role: "ADMIN" });
    const { prisma } = await import("../../src/lib/prisma");
    const spy = vi.spyOn(prisma.user, "findMany").mockRejectedValueOnce(new Error("db down"));
    const r = await api(h.base, a.token).get("/admin/users?secret=1");
    spy.mockRestore();
    expect(r.status).toBe(500);
    await new Promise((res) => setTimeout(res, 20));
    const line = log.mock.calls.find((c) => c[0] === "[http] request_failed");
    log.mockRestore();
    expect(line?.[1]).toMatchObject({ method: "GET", path: "/admin/users", status: 500 });
  });
});
