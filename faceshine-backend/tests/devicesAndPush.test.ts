import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import express from "express";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakePrisma } from "./helpers/fakePrisma";
import { selectBroadcastTokens } from "../src/lib/pushTargets";

const fake = createFakePrisma();
vi.mock("../src/lib/prisma", () => ({ prisma: fake }));

// Broadcasts never reach Expo in tests: record the recipients and answer "ok" for each.
const sent: string[][] = [];
const ticketFor = vi.fn((_token: string) => ({ status: "ok", id: "ticket" }) as any);
vi.mock("../src/lib/push", () => ({
  sendPush: async (tokens: string[]) => {
    sent.push([...tokens]);
    return { data: tokens.map((t) => ticketFor(t)) };
  },
}));
vi.mock("../src/lib/shopify", () => ({ sf: vi.fn(), adminGraphQL: vi.fn() }));

const GUEST = "guest@faceshine.app";
let server: Server;
let base = "";
let sign: (sub: string, jti: string) => string;

beforeAll(async () => {
  ({ sign } = await import("../src/lib/jwt"));
  const { default: devices } = await import("../src/routes/devices");
  const { default: admin } = await import("../src/routes/admin");
  const app = express();
  app.use(express.json());
  app.use("/devices", devices);
  app.use("/admin", admin);
  server = app.listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));
beforeEach(() => {
  fake.__db.users.length = 0;
  fake.__db.devices.length = 0;
  fake.__db.sessions.length = 0;
  fake.__db.pushNotifications.length = 0;
  sent.length = 0;
  ticketFor.mockImplementation(() => ({ status: "ok", id: "ticket" }));
});

/** Creates a user with a live session and returns its bearer token. */
async function signIn(email: string, extra: Record<string, unknown> = {}) {
  const u = await fake.user.create({ data: { email, passwordHash: "x", ...extra } });
  const jti = `jti_${u.id}`;
  fake.__db.sessions.push({ jwtId: jti, userId: u.id, expiresAt: new Date(Date.now() + 3600_000) });
  return { user: u, bearer: sign(u.id, jti) };
}

const post = (path: string, body: unknown, bearer?: string) =>
  fetch(`${base}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
    },
    body: JSON.stringify(body),
  });
const register = (expoToken: string, platform = "android", bearer?: string) =>
  post("/devices/register", { expoToken, platform }, bearer);
const unregister = (expoToken: string, bearer?: string) =>
  post("/devices/unregister", { expoToken }, bearer);

const guestId = () => fake.__db.users.find((u: any) => u.email === GUEST)?.id;
const ownerOf = (token: string) => fake.__db.devices.find((d: any) => d.expoToken === token)?.userId;
const tokens = () => fake.__db.devices.map((d: any) => d.expoToken).sort();

describe("guest registration", () => {
  it("keeps every guest device instead of deleting the others", async () => {
    for (const t of ["ExponentPushToken[g1]", "ExponentPushToken[g2]", "ExponentPushToken[g3]"]) {
      expect((await register(t)).status).toBe(200);
    }
    await register("ExponentPushToken[g4]", "ios");
    await register("ExponentPushToken[g5]", "ios");
    expect(tokens()).toHaveLength(5);
    expect(fake.__db.users.filter((u: any) => u.email === GUEST)).toHaveLength(1);
    expect(fake.__db.devices.every((d: any) => d.userId === guestId())).toBe(true);
  });

  it("re-registering the same token (also with surrounding spaces) never duplicates it", async () => {
    await register("ExponentPushToken[g1]");
    await register("  ExponentPushToken[g1]  ");
    await register("ExponentPushToken[g1]");
    expect(fake.__db.devices).toHaveLength(1);
  });

  it("an invalid or missing session registers as guest", async () => {
    const res = await register("ExponentPushToken[g1]", "android", "not-a-jwt");
    expect(res.status).toBe(200);
    expect((await res.json()).isGuest).toBe(true);
    expect(ownerOf("ExponentPushToken[g1]")).toBe(guestId());
  });

  it("a registration race on a new token does not fail or duplicate", async () => {
    const real = fake.deviceToken.upsert;
    let first = true;
    fake.deviceToken.upsert = async (args: any) => {
      if (first) {
        first = false;
        await real(args); // the other request wins and creates the row ...
        throw Object.assign(new Error("Unique constraint failed"), { code: "P2002" }); // ... this one collides
      }
      return real(args);
    };
    try {
      expect((await register("ExponentPushToken[r1]")).status).toBe(200);
    } finally {
      fake.deviceToken.upsert = real;
    }
    expect(fake.__db.devices).toHaveLength(1);
  });
});

describe("login", () => {
  it("moves the guest device to the signed-in account without touching other guests", async () => {
    await register("ExponentPushToken[phone]");
    await register("ExponentPushToken[other-guest]");
    const { user, bearer } = await signIn("a@example.com");

    const res = await register("ExponentPushToken[phone]", "android", bearer);
    expect(res.status).toBe(200);
    expect((await res.json()).isGuest).toBe(false);
    expect(ownerOf("ExponentPushToken[phone]")).toBe(user.id);
    expect(ownerOf("ExponentPushToken[other-guest]")).toBe(guestId());
    expect(fake.__db.devices).toHaveLength(2);
  });

  it("a second account signing in on the same phone takes the device over (one owner per token)", async () => {
    const a = await signIn("a@example.com");
    const b = await signIn("b@example.com");
    await register("ExponentPushToken[shared]", "ios", a.bearer);
    await register("ExponentPushToken[shared]", "ios", b.bearer);
    expect(fake.__db.devices).toHaveLength(1);
    expect(ownerOf("ExponentPushToken[shared]")).toBe(b.user.id);
  });
});

describe("multiple devices", () => {
  it("keeps every phone of one customer, including two on the same platform", async () => {
    const { user, bearer } = await signIn("a@example.com");
    await register("ExponentPushToken[iphone-1]", "ios", bearer);
    await register("ExponentPushToken[iphone-2]", "ios", bearer);
    await register("ExponentPushToken[android-1]", "android", bearer);
    await register("ExponentPushToken[iphone-1]", "ios", bearer); // first phone reopens the app
    expect(fake.__db.devices.filter((d: any) => d.userId === user.id)).toHaveLength(3);
  });
});

describe("logout", () => {
  it("keeps the phone as a guest device instead of deleting it", async () => {
    const { user, bearer } = await signIn("a@example.com");
    await register("ExponentPushToken[phone]", "ios", bearer);
    await register("ExponentPushToken[tablet]", "ios", bearer);

    const res = await unregister("ExponentPushToken[phone]", bearer);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true }); // nothing about any account is returned
    expect(ownerOf("ExponentPushToken[phone]")).toBe(guestId());
    expect(ownerOf("ExponentPushToken[tablet]")).toBe(user.id);
    const phone = fake.__db.devices.find((d: any) => d.expoToken === "ExponentPushToken[phone]");
    expect(phone.platform).toBe("ios");

    // The app re-registers as a guest right after logout: still one row.
    await register("ExponentPushToken[phone]", "ios");
    expect(fake.__db.devices).toHaveLength(2);
  });

  it("logout with an expired session also keeps the phone as a guest", async () => {
    const { bearer } = await signIn("a@example.com");
    await register("ExponentPushToken[phone]", "android", bearer);
    fake.__db.sessions.length = 0;
    expect((await unregister("ExponentPushToken[phone]", bearer)).status).toBe(200);
    expect(ownerOf("ExponentPushToken[phone]")).toBe(guestId());
  });

  it("unregistering an unknown token is a no-op", async () => {
    expect((await unregister("ExponentPushToken[unknown]")).status).toBe(200);
    expect(fake.__db.devices).toHaveLength(0);
  });
});

describe("notification opt-out", () => {
  it("turning notifications off deletes this device so it gets no broadcasts at all", async () => {
    const { user, bearer } = await signIn("a@example.com");
    await register("ExponentPushToken[phone]", "android", bearer);
    // The app saves the preference first (PATCH /users/me/notifications), then unregisters.
    user.pushNotificationsEnabled = false;
    await unregister("ExponentPushToken[phone]", bearer);
    expect(fake.__db.devices).toHaveLength(0);
  });

  it("re-registration never changes the account preference", async () => {
    const { user, bearer } = await signIn("a@example.com", { pushNotificationsEnabled: false });
    await register("ExponentPushToken[phone]", "android", bearer);
    expect(user.pushNotificationsEnabled).toBe(false);
  });
});

describe("broadcast targeting", () => {
  it("sends once to every eligible device and skips opted-out and deleted accounts", async () => {
    const admin = await signIn("admin@example.com", { role: "ADMIN" });
    const a = await signIn("a@example.com");
    const off = await signIn("off@example.com", { pushNotificationsEnabled: false });
    const gone = await signIn("gone@example.com", { name: "__DELETED_ACCOUNT_BLOCKED__" });

    await register("ExponentPushToken[g1]");
    await register("ExponentPushToken[g2]");
    await register("ExponentPushToken[g3]", "ios");
    await register("ExponentPushToken[a-ios-1]", "ios", a.bearer);
    await register("ExponentPushToken[a-ios-2]", "ios", a.bearer);
    await register("ExponentPushToken[a-android]", "android", a.bearer);
    await register("ExponentPushToken[off]", "android", off.bearer);
    await register("ExponentPushToken[gone]", "ios", gone.bearer);

    const res = await post("/admin/push/broadcast", { title: "Hi", body: "Sale" }, admin.bearer);
    expect(res.status).toBe(200);
    const out = await res.json();
    expect(sent.flat().sort()).toEqual([
      "ExponentPushToken[a-android]",
      "ExponentPushToken[a-ios-1]",
      "ExponentPushToken[a-ios-2]",
      "ExponentPushToken[g1]",
      "ExponentPushToken[g2]",
      "ExponentPushToken[g3]",
    ]);
    expect(out).toMatchObject({ sent: 6, failed: 0, total: 6 });
  });

  it("splits large audiences into batches of 90 and covers every device", async () => {
    const admin = await signIn("admin@example.com", { role: "ADMIN" });
    for (let i = 0; i < 200; i += 1) await register(`ExponentPushToken[g${i}]`, i % 2 ? "ios" : "android");
    const out = await (await post("/admin/push/broadcast", { title: "Hi", body: "Sale" }, admin.bearer)).json();
    expect(sent.map((b) => b.length)).toEqual([90, 90, 20]);
    expect(new Set(sent.flat()).size).toBe(200);
    expect(out.total).toBe(200);
  });

  it("removes only the tokens Expo reports as DeviceNotRegistered", async () => {
    const admin = await signIn("admin@example.com", { role: "ADMIN" });
    await register("ExponentPushToken[alive]");
    await register("ExponentPushToken[dead]");
    ticketFor.mockImplementation((t: string) =>
      t === "ExponentPushToken[dead]"
        ? { status: "error", message: "gone", details: { error: "DeviceNotRegistered" } }
        : { status: "ok", id: "ticket" }
    );
    const out = await (await post("/admin/push/broadcast", { title: "Hi", body: "Sale" }, admin.bearer)).json();
    expect(out).toMatchObject({ sent: 1, failed: 1, total: 2 });
    expect(tokens()).toEqual(["ExponentPushToken[alive]"]);
  });
});

describe("selectBroadcastTokens", () => {
  it("keeps every distinct device, guests and same-platform phones included", () => {
    const rows = [
      { userId: "g", platform: "android", expoToken: "g1" },
      { userId: "g", platform: "android", expoToken: "g2" },
      { userId: "u1", platform: "ios", expoToken: "new" },
      { userId: "u1", platform: "ios", expoToken: "old" },
      { userId: "u1", platform: "android", expoToken: "u1a" },
      { userId: "u1", platform: "android", expoToken: " u1a " },
      { userId: "u1", platform: "android", expoToken: "" },
    ];
    expect(selectBroadcastTokens(rows).map((r) => r.expoToken)).toEqual(["g1", "g2", "new", "old", "u1a"]);
  });
});
