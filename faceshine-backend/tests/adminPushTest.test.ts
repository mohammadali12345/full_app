import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import express from "express";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakePrisma } from "./helpers/fakePrisma";

const fake = createFakePrisma();
vi.mock("../src/lib/prisma", () => ({ prisma: fake }));

// Nothing reaches Expo: every call is recorded and answered by `expoReply`.
const sendCalls: { tokens: string[]; payload: any }[] = [];
let expoReply: (tokens: string[]) => any = (tokens) => ({ data: tokens.map(() => ({ status: "ok", id: "tkt_1" })) });
vi.mock("../src/lib/push", () => ({
  sendPush: async (tokens: string[], payload: unknown) => {
    sendCalls.push({ tokens: [...tokens], payload });
    return expoReply(tokens);
  },
}));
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

let adminBearer = "";
beforeEach(async () => {
  fake.__db.users.length = 0;
  fake.__db.devices.length = 0;
  fake.__db.sessions.length = 0;
  fake.__db.pushNotifications.length = 0;
  sendCalls.length = 0;
  expoReply = (tokens) => ({ data: tokens.map(() => ({ status: "ok", id: "tkt_1" })) });
  adminBearer = (await account("admin@example.com", { role: "ADMIN" })).bearer;
});

/** Creates an account with a live session and returns its bearer token. */
async function account(email: string, extra: Record<string, unknown> = {}) {
  const u = await fake.user.create({ data: { email, passwordHash: "x", ...extra } });
  const jti = `jti_${u.id}`;
  fake.__db.sessions.push({ jwtId: jti, userId: u.id, expiresAt: new Date(Date.now() + 3600_000) });
  return { user: u, bearer: sign(u.id, jti) };
}
let seq = 0;
function device(userId: string, platform = "ios", token = `ExponentPushToken[t${++seq}]`) {
  fake.__db.devices.push({ id: `d${seq}`, userId, platform, expoToken: token, createdAt: new Date() });
  return token;
}

const call = (body: unknown, bearer: string | null = adminBearer) =>
  fetch(`${base}/admin/push/test`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}) },
    body: JSON.stringify(body),
  });
const check = (email: string, bearer?: string | null) => call({ email, dryRun: true }, bearer);
const send = (email: string, extra: Record<string, unknown> = {}) =>
  call({ email, title: "Test", body: "Hello", expectedDevices: 1, ...extra });

/** A populated store: the customer has one iPhone; others (and guests) have devices too. */
async function populated() {
  const me = await account("me@example.com");
  const mine = device(me.user.id, "ios");
  const other = await account("other@example.com");
  device(other.user.id, "android");
  device(other.user.id, "ios");
  const guest = await fake.user.create({ data: { email: "guest@faceshine.app", name: "Guest User" } });
  device(guest.id, "ios");
  device(guest.id, "android");
  return { me, mine };
}

describe("authorization", () => {
  it("rejects requests without a session", async () => {
    await populated();
    expect((await check("me@example.com", null)).status).toBe(401);
    expect((await call({ email: "me@example.com", title: "T", body: "B", expectedDevices: 1 }, null)).status).toBe(401);
    expect(sendCalls).toHaveLength(0);
  });

  it("rejects signed-in customers who are not admins", async () => {
    const { me } = await populated();
    expect((await send("me@example.com", {})).status).toBe(200); // sanity: admin can
    sendCalls.length = 0;
    const res = await call({ email: "me@example.com", title: "T", body: "B", expectedDevices: 1 }, me.bearer);
    expect(res.status).toBe(403);
    expect((await check("me@example.com", me.bearer)).status).toBe(403);
    expect(sendCalls).toHaveLength(0);
  });

  it("rejects an expired admin session", async () => {
    await populated();
    fake.__db.sessions.length = 0;
    expect((await send("me@example.com")).status).toBe(401);
    expect(sendCalls).toHaveLength(0);
  });
});

describe("customer lookup", () => {
  it("finds the customer case-insensitively and reports only counts and platforms", async () => {
    await populated();
    const res = await check("  ME@Example.com ");
    expect(res.status).toBe(200);
    const out = await res.json();
    expect(out).toMatchObject({ dryRun: true, sent: false, deviceCount: 1, canSend: true, notificationsEnabled: true });
    expect(out.devices).toEqual([{ platform: "ios", registeredAt: expect.any(String) }]);
    expect(JSON.stringify(out)).not.toContain("ExponentPushToken");
    expect(sendCalls).toHaveLength(0);
  });

  it("unknown email: 404 and nothing is sent (no broadcast fallback)", async () => {
    await populated();
    const res = await send("nobody@example.com");
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ sent: false, error: "customer_not_found" });
    expect(sendCalls).toHaveLength(0);
  });

  it("refuses the guest placeholder, deleted accounts, admins and website-only rows", async () => {
    await populated();
    await account("gone@example.com", { name: "__DELETED_ACCOUNT_BLOCKED__" });
    const web = await fake.user.create({ data: { email: "web@example.com" } }); // no password: webhook-only row
    device(web.id, "ios");
    for (const email of ["guest@faceshine.app", "gone@example.com", "admin@example.com", "web@example.com"]) {
      expect((await send(email)).status).toBe(422);
      expect((await check(email)).status).toBe(422);
    }
    expect(sendCalls).toHaveLength(0);
  });

  it("rejects malformed bodies", async () => {
    await populated();
    expect((await call({ email: "not-an-email", dryRun: true })).status).toBe(400);
    expect((await call({ dryRun: true })).status).toBe(400);
    expect((await call({ email: "me@example.com", title: "T" })).status).toBe(400);
    expect(sendCalls).toHaveLength(0);
  });
});

describe("device-count guard", () => {
  it("sends exactly once, to that customer's single device only", async () => {
    const { mine } = await populated();
    const res = await send("me@example.com");
    expect(res.status).toBe(200);
    const out = await res.json();
    expect(out).toMatchObject({ sent: true, deviceCount: 1, ticket: { status: "ok", id: "tkt_1" } });
    expect(sendCalls).toEqual([{ tokens: [mine], payload: { title: "Test", body: "Hello", data: { test: true } } }]);
    expect(JSON.stringify(out)).not.toContain("ExponentPushToken");
  });

  it("no registered device: refuses and sends nothing", async () => {
    await account("empty@example.com");
    await populated();
    const res = await send("empty@example.com");
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ sent: false, error: "no_devices", deviceCount: 0 });
    expect(sendCalls).toHaveLength(0);
  });

  it("two devices: check shows both, sending is refused", async () => {
    const { me } = await populated();
    device(me.user.id, "android");
    const out = await (await check("me@example.com")).json();
    expect(out).toMatchObject({ deviceCount: 2, canSend: false });
    const res = await send("me@example.com");
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ sent: false, error: "device_count_mismatch", deviceCount: 2 });
    expect(sendCalls).toHaveLength(0);
  });

  it("the expected device count must be stated and must be 1", async () => {
    await populated();
    expect((await send("me@example.com", { expectedDevices: undefined })).status).toBe(400);
    expect((await send("me@example.com", { expectedDevices: 2 })).status).toBe(400);
    expect((await send("me@example.com", { expectedDevices: 0 })).status).toBe(400);
    expect((await send("me@example.com", { expectedDevices: "1" })).status).toBe(400);
    expect(sendCalls).toHaveLength(0);
  });

  it("a dry run never sends, even with send fields present", async () => {
    await populated();
    const res = await call({ email: "me@example.com", dryRun: true, title: "T", body: "B", expectedDevices: 1 });
    expect(res.status).toBe(200);
    expect((await res.json()).dryRun).toBe(true);
    expect(sendCalls).toHaveLength(0);
  });
});

describe("notification opt-out", () => {
  it("a customer who turned notifications off is shown as not sendable and never receives the test", async () => {
    const { me } = await populated();
    me.user.pushNotificationsEnabled = false;
    const out = await (await check("me@example.com")).json();
    expect(out).toMatchObject({ notificationsEnabled: false, deviceCount: 1, canSend: false });
    const res = await send("me@example.com");
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ sent: false, error: "notifications_disabled" });
    expect(sendCalls).toHaveLength(0);
  });
});

describe("Expo results are reported as they are", () => {
  it("an error ticket is reported as not sent, with Expo's error, and the token is kept", async () => {
    const { mine } = await populated();
    expoReply = () => ({ data: [{ status: "error", message: "not registered", details: { error: "DeviceNotRegistered" } }] });
    const res = await send("me@example.com");
    expect(res.status).toBe(502);
    expect(await res.json()).toMatchObject({
      sent: false,
      ticket: { status: "error", error: "DeviceNotRegistered", message: "not registered" },
    });
    expect(fake.__db.devices.some((d: any) => d.expoToken === mine)).toBe(true);
  });

  it("an Expo HTTP failure is reported as not sent", async () => {
    await populated();
    expoReply = () => {
      throw new Error("Expo push HTTP 500");
    };
    const res = await send("me@example.com");
    expect(res.status).toBe(502);
    expect(await res.json()).toMatchObject({ sent: false, error: "expo_request_failed" });
  });

  it("a missing ticket is reported as not sent", async () => {
    await populated();
    expoReply = () => ({ data: [] });
    const res = await send("me@example.com");
    expect(res.status).toBe(502);
    expect(await res.json()).toMatchObject({ sent: false, error: "no_ticket" });
  });
});

describe("no accidental broadcast", () => {
  it("across every refusal and success path, at most one token is ever sent per request", async () => {
    const { me } = await populated();
    await send("me@example.com");
    await send("nobody@example.com");
    await send("guest@faceshine.app");
    device(me.user.id, "android");
    await send("me@example.com");
    expect(sendCalls).toHaveLength(1);
    expect(sendCalls.every((c) => c.tokens.length === 1)).toBe(true);
    expect(fake.__db.pushNotifications).toHaveLength(0); // tests are not recorded as broadcasts
  });

  it("the broadcast endpoint still sends to every eligible device", async () => {
    await populated();
    const res = await fetch(`${base}/admin/push/broadcast`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminBearer}` },
      body: JSON.stringify({ title: "Hi", body: "Sale" }),
    });
    expect(res.status).toBe(200);
    expect(sendCalls.flatMap((c) => c.tokens)).toHaveLength(5);
  });
});
