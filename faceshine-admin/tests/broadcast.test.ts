import { describe, expect, it } from "vitest";
import {
  AUDIENCE_NOT_FILTERED,
  contentSignature,
  createSendGuard,
  deliveryStages,
  describeBroadcastError,
  describeBroadcastOutcome,
  historyStatus,
  newIdempotencyKey,
} from "../src/lib/broadcast";

describe("double-click guard", () => {
  it("a second Send while the first is running is refused", () => {
    const g = createSendGuard();
    expect(g.tryStart()).toBe(true);
    expect(g.tryStart()).toBe(false);
    expect(g.busy).toBe(true);
    g.finish();
    expect(g.tryStart()).toBe(true);
  });
});

describe("idempotency key", () => {
  it("keys are unique and accepted by the backend format", () => {
    const a = newIdempotencyKey();
    const b = newIdempotencyKey();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[A-Za-z0-9_-]{8,100}$/);
  });

  it("same content -> same signature (retry reuses the key); changed content -> new signature", () => {
    const s1 = contentSignature(" Sale ", "Today", { destination: "general", notificationCategory: "promotion" });
    expect(contentSignature("Sale", "Today ", { notificationCategory: "promotion", destination: "general" })).toBe(s1);
    expect(contentSignature("Sale", "Tomorrow", { destination: "general", notificationCategory: "promotion" })).not.toBe(s1);
  });
});

describe("send outcome wording", () => {
  it("all accepted: says Expo accepted, never 'delivered'", () => {
    const o = describeBroadcastOutcome({ state: "sent", sent: 166, failed: 0, total: 166 });
    expect(o.tone).toBe("success");
    expect(o.headline).toBe("Accepted by Expo for all 166 devices.");
    expect(JSON.stringify(o)).not.toMatch(/delivered successfully/i);
    expect(o.details.join(" ")).toMatch(/not tracked/);
  });

  it("partial failure is shown as partial with error codes", () => {
    const o = describeBroadcastOutcome({ state: "sent", sent: 150, failed: 16, total: 166, partial: true, ticketErrors: { DeviceNotRegistered: 10, MessageRateExceeded: 6 }, removedDeadTokens: 10 });
    expect(o.tone).toBe("warning");
    expect(o.headline).toBe("Partly sent: Expo accepted 150 of 166 devices.");
    expect(o.details.join(" ")).toContain("Not accepted: 16 (DeviceNotRegistered 10, MessageRateExceeded 6).");
    expect(o.details.join(" ")).toContain("10 uninstalled device(s) removed.");
  });

  it("complete failure is an error, not success", () => {
    const o = describeBroadcastOutcome({ state: "failed", sent: 0, failed: 166, total: 166, ticketErrors: { RequestTimedOut: 166 } });
    expect(o.tone).toBe("error");
    expect(o.headline).toBe("Not sent: Expo accepted 0 of 166 devices.");
  });

  it("a replayed (already sent) broadcast says it was not sent again", () => {
    const o = describeBroadcastOutcome({ state: "sent", sent: 166, failed: 0, total: 166, replayed: true });
    expect(o.details[0]).toMatch(/already been sent; it was not sent again/);
  });

  it("interrupted broadcast is a warning and not resent", () => {
    const o = describeBroadcastOutcome({ state: "interrupted", sent: 90, failed: 0, total: 166, replayed: true });
    expect(o.tone).toBe("warning");
    expect(o.headline).toMatch(/cut off part-way \(90 of 166/);
  });

  it("no devices", () => {
    expect(describeBroadcastOutcome({ sent: 0, total: 0, message: "No devices registered" }).headline).toBe("No devices registered");
  });
});

describe("errors: duplicates, in-progress, timeouts, network", () => {
  it("409 duplicate -> offer an explicit repeat with a new key", () => {
    const e = describeBroadcastError({ response: { status: 409, data: { code: "DUPLICATE_BROADCAST", sentAt: "2026-11-09T10:00:00Z" } } });
    expect(e).toMatchObject({ kind: "duplicate", canRepeat: true, keepKey: false });
    expect(e.message).toMatch(/Nothing was sent now/);
  });

  it("409 in progress -> no repeat, keep the key", () => {
    expect(describeBroadcastError({ response: { status: 409, data: { code: "BROADCAST_IN_PROGRESS" } } })).toMatchObject({ kind: "in_progress", canRepeat: false, keepKey: true });
  });

  it("client timeout -> may still be sending; keep the key so a retry cannot send twice", () => {
    const e = describeBroadcastError({ code: "ECONNABORTED", message: "timeout of 60000ms exceeded" });
    expect(e).toMatchObject({ kind: "timeout", keepKey: true, canRepeat: false });
    expect(e.message).toMatch(/may still be sending/);
  });

  it("network error -> unknown outcome, keep the key", () => {
    expect(describeBroadcastError({ code: "ERR_NETWORK", message: "Network Error" })).toMatchObject({ kind: "network", keepKey: true });
  });

  it("400 -> invalid, nothing sent, new key next time", () => {
    expect(describeBroadcastError({ response: { status: 400, data: { error: "Invalid body" } } })).toMatchObject({ kind: "validation", keepKey: false, message: "Invalid body" });
  });

  it("500 -> check history before retrying, keep the key", () => {
    expect(describeBroadcastError({ response: { status: 500, data: {} } })).toMatchObject({ kind: "server", keepKey: true });
  });
});

describe("history: three separate stages and honest status", () => {
  it("never claims phone delivery", () => {
    expect(deliveryStages({ acceptedCount: 160, totalCount: 166 })).toEqual({ expo: "160 of 166", provider: "Not checked yet", phone: "Not tracked" });
  });

  it("receipts show Apple/Google acceptance, pending and errors", () => {
    const s = deliveryStages({ acceptedCount: 160, totalCount: 166, receipts: { deliveredToProvider: 150, pending: 4, errors: { DeviceNotRegistered: 6 } } });
    expect(s.provider).toBe("150 of 160, 4 pending, failed: DeviceNotRegistered 6");
  });

  it("status labels", () => {
    expect(historyStatus({ state: "sent", acceptedCount: 166, failedCount: 0, totalCount: 166 })).toEqual({ label: "Sent (166/166)", tone: "success" });
    expect(historyStatus({ state: "sent", partial: true, acceptedCount: 150, failedCount: 16, totalCount: 166 }).label).toBe("Partly sent (150/166)");
    expect(historyStatus({ state: "failed", acceptedCount: 0, failedCount: 166, totalCount: 166 }).tone).toBe("error");
    expect(historyStatus({ state: "interrupted", acceptedCount: 90, totalCount: 166 }).label).toBe("Interrupted (90/166)");
    expect(historyStatus({ state: "sending", totalCount: 166 }).label).toBe("Sending…");
    expect(historyStatus({ success: true }).label).toBe("Sent (old record)");
  });
});

describe("audience", () => {
  it("the warning says the selector does not filter and guests are included", () => {
    expect(AUDIENCE_NOT_FILTERED).toMatch(/does not filter/);
    expect(AUDIENCE_NOT_FILTERED).toMatch(/guests/);
  });
});
