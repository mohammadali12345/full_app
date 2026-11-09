import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import express from "express";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakePrisma } from "./helpers/fakePrisma";

const fake = createFakePrisma();
vi.mock("../src/lib/prisma", () => ({ prisma: fake }));
vi.mock("../src/lib/shopify", () => ({ sf: vi.fn(async () => ({ product: { id: "x" } })), adminGraphQL: vi.fn() }));

// Expo is never contacted. Each /push/send call is answered by `expoSend`, which may be slow or fail.
type SendCall = { messages: any[] };
const sendCalls: SendCall[] = [];
let expoSend: (messages: any[], n: number) => Promise<Response> | Response;
const ok = (messages: any[], prefix = "t") =>
  new Response(JSON.stringify({ data: messages.map((_, i) => ({ status: "ok", id: `${prefix}${sendCalls.length}_${i}` })) }), { status: 200 });
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: any, init?: any) => {
  const url = String(input);
  if (url === "https://exp.host/--/api/v2/push/send") {
    const messages = JSON.parse(String(init?.body));
    sendCalls.push({ messages });
    return expoSend(messages, sendCalls.length);
  }
  if (url.startsWith("https://exp.host/")) return new Response(JSON.stringify({ data: {} }), { status: 200 });
  return realFetch(input, init);
}) as typeof fetch;

let server: Server;
let base = "";
let sign: (sub: string, jti: string) => string;
let guard: typeof import("../src/lib/broadcastGuard");
beforeAll(async () => {
  ({ sign } = await import("../src/lib/jwt"));
  guard = await import("../src/lib/broadcastGuard");
  const { default: admin } = await import("../src/routes/admin");
  const app = express();
  app.use(express.json());
  app.use("/admin", admin);
  server = app.listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));

let adminBearer = "";
let guestId = "";
const addDevice = (userId: string, platform: string, n: number) =>
  fake.__db.devices.push({ id: `d${n}`, userId, platform, expoToken: `ExponentPushToken[tok${n}xxxxxxxxxxxx]`, createdAt: new Date(Date.now() - n) });

beforeEach(async () => {
  for (const k of ["users", "devices", "sessions", "pushNotifications"] as const) fake.__db[k].length = 0;
  sendCalls.length = 0;
  expoSend = (m) => ok(m);
  guard.resetBroadcastGuardForTests();
  const a = await fake.user.create({ data: { email: "admin@example.com", role: "ADMIN", passwordHash: "x" } });
  fake.__db.sessions.push({ jwtId: "ja", userId: a.id, expiresAt: new Date(Date.now() + 3600_000) });
  adminBearer = sign(a.id, "ja");
  const guest = await fake.user.create({ data: { email: "guest@faceshine.app", name: "Guest User" } });
  guestId = guest.id;
  const c1 = await fake.user.create({ data: { email: "c1@example.com" } });
  const c2 = await fake.user.create({ data: { email: "c2@example.com" } });
  const off = await fake.user.create({ data: { email: "off@example.com", pushNotificationsEnabled: false } });
  addDevice(c1.id, "ios", 1);
  addDevice(c2.id, "android", 2);
  addDevice(guestId, "ios", 3);
  addDevice(guestId, "android", 4);
  addDevice(off.id, "ios", 5);
});

const send = (body: Record<string, unknown>, bearer: string | null = adminBearer) =>
  fetch(`${base}/admin/push/broadcast`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}) },
    body: JSON.stringify(body),
  });
const msg = { title: "Up to 50% OFF", body: "Today only", data: { category: "promotion" } };
const sentTokens = () => sendCalls.flatMap((c) => c.messages.map((m) => m.to));

describe("double-clicks and concurrent sends", () => {
  it("two simultaneous requests: one broadcast, the other refused with 409 and nothing sent", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    expoSend = async (m) => {
      await gate;
      return ok(m);
    };
    const first = send({ ...msg, idempotencyKey: "key-aaaaaaaa" });
    await new Promise((r) => setTimeout(r, 50));
    const second = await send({ ...msg, idempotencyKey: "key-bbbbbbbb" });
    expect(second.status).toBe(409);
    expect((await second.json()).code).toBe("BROADCAST_IN_PROGRESS");
    release();
    const r1 = await first;
    expect(r1.status).toBe(200);
    expect(sendCalls).toHaveLength(1);
    expect(fake.__db.pushNotifications).toHaveLength(1);
  });

  it("the lock is released after a send, including after an error", async () => {
    expoSend = () => {
      throw new Error("network down");
    };
    expect((await send({ ...msg, idempotencyKey: "key-err00001" })).status).toBe(200);
    expoSend = (m) => ok(m);
    expect((await send({ ...msg, title: "Another", idempotencyKey: "key-err00002" })).status).toBe(200);
  });
});

describe("idempotency key (retries, timeouts on the admin side)", () => {
  it("the same key again returns the stored result and sends nothing", async () => {
    const r1 = await (await send({ ...msg, idempotencyKey: "retry-key-1" })).json();
    expect(r1).toMatchObject({ state: "sent", sent: 4, failed: 0, total: 4 });
    const r2 = await send({ ...msg, idempotencyKey: "retry-key-1" });
    expect(r2.status).toBe(200);
    expect(await r2.json()).toMatchObject({ id: r1.id, replayed: true, sent: 4, total: 4 });
    expect(sendCalls).toHaveLength(1);
  });

  it("the key also works as an Idempotency-Key header", async () => {
    const h = (key: string) =>
      fetch(`${base}/admin/push/broadcast`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminBearer}`, "Idempotency-Key": key },
        body: JSON.stringify(msg),
      });
    await h("header-key-1");
    expect((await (await h("header-key-1")).json()).replayed).toBe(true);
    expect(sendCalls).toHaveLength(1);
  });

  it("a key whose broadcast is still recorded as sending is refused (409), never resent", async () => {
    fake.__db.pushNotifications.push({ id: "p1", createdAt: new Date(), title: "x", body: "y", totalCount: 4, sentCount: 0, failedCount: 0, data: { idempotencyKey: "stuck-key-1", state: "sending" } });
    const r = await send({ ...msg, idempotencyKey: "stuck-key-1" });
    expect(r.status).toBe(409);
    expect(sendCalls).toHaveLength(0);
  });

  it("a send cut off by a restart is reported as interrupted and not resent with the same key", async () => {
    fake.__db.pushNotifications.push({ id: "p2", createdAt: new Date(Date.now() - 11 * 60_000), title: "x", body: "y", totalCount: 4, sentCount: 0, failedCount: 0, data: { idempotencyKey: "cut-key-001", state: "sending" } });
    const r = await (await send({ ...msg, idempotencyKey: "cut-key-001" })).json();
    expect(r).toMatchObject({ id: "p2", state: "interrupted", replayed: true });
    expect(sendCalls).toHaveLength(0);
  });

  it("malformed keys are rejected by validation", async () => {
    expect((await send({ ...msg, idempotencyKey: "short" })).status).toBe(400);
    expect((await send({ ...msg, idempotencyKey: "has spaces in it" })).status).toBe(400);
  });
});

describe("content guard (also protects old admin builds that send no key)", () => {
  it("the same message again within 30 minutes is refused with 409 and nothing is sent", async () => {
    expect((await send(msg)).status).toBe(200);
    const r = await send({ ...msg, title: "  Up to 50%   OFF " });
    expect(r.status).toBe(409);
    expect((await r.json()).code).toBe("DUPLICATE_BROADCAST");
    expect(sendCalls).toHaveLength(1);
  });

  it("explicit confirmation (allowRepeat) sends it again", async () => {
    await send(msg);
    expect((await send({ ...msg, allowRepeat: true })).status).toBe(200);
    expect(sendCalls).toHaveLength(2);
  });

  it("a different message, or one sent more than 30 minutes ago, is not blocked", async () => {
    await send(msg);
    expect((await send({ ...msg, body: "Tomorrow too" })).status).toBe(200);
    fake.__db.pushNotifications.forEach((p: any) => (p.createdAt = new Date(Date.now() - 31 * 60_000)));
    expect((await send(msg)).status).toBe(200);
    expect(sendCalls).toHaveLength(3);
  });

  it("a broadcast that failed completely does not block a new attempt", async () => {
    expoSend = () => new Response("boom", { status: 500 });
    expect(await (await send(msg)).json()).toMatchObject({ state: "failed", sent: 0, failed: 4 });
    expoSend = (m) => ok(m);
    expect((await send(msg)).status).toBe(200);
  });
});

describe("failures, timeouts and partial sends are reported as they are", () => {
  it("Expo HTTP error: state failed, every device counted as failed, history says so", async () => {
    expoSend = () => new Response("unavailable", { status: 503 });
    const r = await (await send({ ...msg, idempotencyKey: "fail-key-01" })).json();
    expect(r).toMatchObject({ state: "failed", sent: 0, failed: 4, total: 4, partial: false, ticketErrors: { RequestFailed: 4 } });
    const hist = await (await fetch(`${base}/admin/push/history`, { headers: { Authorization: `Bearer ${adminBearer}` } })).json();
    expect(hist[0]).toMatchObject({ state: "failed", acceptedCount: 0, failedCount: 4, success: false });
  });

  it("Expo request timeout is recorded as RequestTimedOut; retrying the same key never resends", async () => {
    expoSend = () => {
      const e = new Error("The operation was aborted due to timeout");
      e.name = "TimeoutError";
      throw e;
    };
    const r = await (await send({ ...msg, idempotencyKey: "timeout-key-1" })).json();
    expect(r.ticketErrors).toEqual({ RequestTimedOut: 4 });
    expoSend = (m) => ok(m);
    const again = await (await send({ ...msg, idempotencyKey: "timeout-key-1" })).json();
    expect(again.replayed).toBe(true);
    expect(sendCalls).toHaveLength(1);
  });

  it("partial: some tickets ok, some errors -> state sent, partial true, errors by code", async () => {
    expoSend = (m) =>
      new Response(JSON.stringify({ data: m.map((_, i) => (i % 2 ? { status: "error", message: "x", details: { error: "MessageRateExceeded" } } : { status: "ok", id: `t${i}` })) }), { status: 200 });
    const r = await (await send(msg)).json();
    expect(r).toMatchObject({ state: "sent", sent: 2, failed: 2, partial: true, ticketErrors: { MessageRateExceeded: 2 } });
    const hist = await (await fetch(`${base}/admin/push/history`, { headers: { Authorization: `Bearer ${adminBearer}` } })).json();
    expect(hist[0]).toMatchObject({ state: "sent", partial: true, acceptedCount: 2, failedCount: 2, success: false });
  });

  it("if the broadcast cannot be recorded first, nothing is sent", async () => {
    const orig = fake.pushNotification.create;
    fake.pushNotification.create = async () => {
      throw new Error("db down");
    };
    try {
      const r = await send(msg);
      expect(r.status).toBe(500);
      expect(sendCalls).toHaveLength(0);
    } finally {
      fake.pushNotification.create = orig;
    }
  });

  it("the history row exists (state sending) before Expo is called", async () => {
    let seenState: unknown = null;
    expoSend = (m) => {
      seenState = fake.__db.pushNotifications[0]?.data?.state;
      return ok(m);
    };
    await send(msg);
    expect(seenState).toBe("sending");
    expect(fake.__db.pushNotifications[0].data.state).toBe("sent");
  });
});

describe("audience: the selector is a label, recipients are every opted-in device", () => {
  it("audience 'loyalty' still goes to every opted-in device, guests included, opted-out excluded", async () => {
    await send({ ...msg, data: { audience: "loyalty", category: "loyalty" } });
    expect(sentTokens().sort()).toEqual([1, 2, 3, 4].map((n) => `ExponentPushToken[tok${n}xxxxxxxxxxxx]`));
  });

  it("preview reports the real recipient count, platforms, guests and that no filtering happens", async () => {
    const r = await fetch(`${base}/admin/push/broadcast/preview`, { headers: { Authorization: `Bearer ${adminBearer}` } });
    expect(await r.json()).toMatchObject({
      recipients: 4,
      byPlatform: { ios: 2, android: 2 },
      guestDevices: 2,
      customerDevices: 2,
      excludedOptedOutDevices: 1,
      audienceFiltering: false,
    });
    expect(sendCalls).toHaveLength(0);
  });

  it("preview and broadcast require an admin", async () => {
    expect((await fetch(`${base}/admin/push/broadcast/preview`)).status).toBe(401);
    expect((await send(msg, null)).status).toBe(401);
  });
});

describe("payload sent to phones", () => {
  it("category travels as notificationCategory (published apps opened data.category as a collection)", async () => {
    await send(msg);
    const data = sendCalls[0].messages[0].data;
    expect(data).toEqual({ notificationCategory: "promotion" });
    expect("category" in data).toBe(false);
  });

  it("product and collection payloads are unchanged", async () => {
    await send({ title: "A", body: "B", data: { destination: "collection", collectionHandle: "new-in" } });
    expect(sendCalls[0].messages[0].data).toEqual({ destination: "collection", collectionHandle: "new-in" });
  });
});

describe("broadcastGuard helpers", () => {
  it("fingerprint ignores whitespace and key order, changes with content", () => {
    const a = guard.broadcastFingerprint("Hi  there", "B", { x: 1, y: [2] });
    expect(guard.broadcastFingerprint(" Hi there ", "B", { y: [2], x: 1 })).toBe(a);
    expect(guard.broadcastFingerprint("Hi there", "C", { x: 1, y: [2] })).not.toBe(a);
  });

  it("lock is exclusive until released", () => {
    expect(guard.tryAcquireBroadcastLock()).toBe(true);
    expect(guard.tryAcquireBroadcastLock()).toBe(false);
    guard.releaseBroadcastLock();
    expect(guard.tryAcquireBroadcastLock()).toBe(true);
    guard.releaseBroadcastLock();
  });
});
