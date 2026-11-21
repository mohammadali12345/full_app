import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import crypto from "node:crypto";

export const TEST_DATABASE_URL = "postgresql://preview@127.0.0.1:5434/faceshine_test";

/** Hard stop: these tests truncate tables, so they may only ever touch the local test database. */
export function assertTestDatabase() {
  if (process.env.DATABASE_URL !== TEST_DATABASE_URL) {
    throw new Error(`Integration tests refuse DATABASE_URL other than ${TEST_DATABASE_URL}`);
  }
}

export type Harness = {
  base: string;
  prisma: import("@prisma/client").PrismaClient;
  close: () => Promise<void>;
};

/** Boots the real Express app (all routers, real middleware) on a random loopback port. */
export async function startApp(): Promise<Harness> {
  assertTestDatabase();
  const { default: app } = await import("../../../src/app");
  const { prisma } = await import("../../../src/lib/prisma");
  const server: Server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    base,
    prisma,
    close: () => new Promise<void>((r) => server.close(() => r())),
  };
}

export async function resetDb(prisma: Harness["prisma"]) {
  assertTestDatabase();
  const rows = await prisma.$queryRawUnsafe<Array<{ tablename: string }>>(
    `SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename <> '_prisma_migrations'`
  );
  if (rows.length) {
    await prisma.$executeRawUnsafe(`TRUNCATE ${rows.map((r) => `"${r.tablename}"`).join(",")} RESTART IDENTITY CASCADE`);
  }
}

/** Creates a user with a live session and returns a bearer token (same shape as /auth/login issues). */
export async function userWithSession(
  prisma: Harness["prisma"],
  data: { email: string; role?: "USER" | "ADMIN"; name?: string | null; passwordHash?: string | null; pushNotificationsEnabled?: boolean }
) {
  const { sign } = await import("../../../src/lib/jwt");
  const user = await prisma.user.create({
    data: { passwordHash: "x", ...data, role: data.role ?? "USER" },
  });
  const jti = crypto.randomUUID();
  await prisma.session.create({ data: { userId: user.id, jwtId: jti, expiresAt: new Date(Date.now() + 3600_000) } });
  return { user, token: sign(user.id, jti), jti };
}

export function api(base: string, token?: string) {
  const req = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: {
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    let json: any = null;
    try {
      json = JSON.parse(text);
    } catch {
      /* not JSON */
    }
    return { status: res.status, json, text, headers: res.headers };
  };
  return {
    get: (p: string, h?: Record<string, string>) => req("GET", p, undefined, h),
    post: (p: string, b?: unknown, h?: Record<string, string>) => req("POST", p, b ?? {}, h),
    del: (p: string) => req("DELETE", p),
  };
}

/** Signed Shopify webhook delivery (same HMAC scheme Shopify uses). */
export async function deliverWebhook(base: string, topic: string, order: Record<string, unknown>) {
  const raw = Buffer.from(JSON.stringify(order));
  const hmac = crypto.createHmac("sha256", process.env.SHOPIFY_WEBHOOK_SECRET!).update(raw).digest("base64");
  const res = await fetch(`${base}/webhooks/shopify`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Shopify-Topic": topic, "X-Shopify-Hmac-Sha256": hmac },
    body: raw,
  });
  return { status: res.status, text: await res.text() };
}
