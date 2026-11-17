import { createHash } from "crypto";

/**
 * Protection against accidental duplicate broadcasts (double-clicks, retries after a timeout, two
 * admins at once). No schema change: keys and fingerprints live in PushNotification.data.
 *
 * 1. One broadcast at a time per server process (Render runs one instance).
 * 2. Idempotency key from the admin: the same key never sends twice; a retry gets the stored result.
 * 3. Content guard for clients without a key: the same title + message + payload within
 *    DUPLICATE_WINDOW_MS is refused unless the admin explicitly confirms a repeat.
 */

export const DUPLICATE_WINDOW_MS = 30 * 60 * 1000;
/** A "sending" row older than this was cut off (server restart) and is reported as interrupted. */
export const STALE_SENDING_MS = 10 * 60 * 1000;
/** How far back idempotency keys are honoured. */
export const IDEMPOTENCY_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

export type BroadcastState = "sending" | "sent" | "failed" | "interrupted";

let inFlight: { startedAt: number } | null = null;

/** Synchronous: call before any await so two requests can never both pass. */
export function tryAcquireBroadcastLock(now = Date.now()): boolean {
  if (inFlight) return false;
  inFlight = { startedAt: now };
  return true;
}

export function releaseBroadcastLock() {
  inFlight = null;
}

/** Test helper. */
export function resetBroadcastGuardForTests() {
  inFlight = null;
}

function stable(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === "object") {
    return Object.keys(value as Record<string, unknown>)
      .sort()
      .reduce<Record<string, unknown>>((acc, k) => {
        acc[k] = stable((value as Record<string, unknown>)[k]);
        return acc;
      }, {});
  }
  return value;
}

/** Same message to the same audience = same fingerprint (whitespace and key order ignored). */
export function broadcastFingerprint(title: string, body: string, data: Record<string, unknown>): string {
  const norm = (s: string) => s.trim().replace(/\s+/g, " ");
  return createHash("sha256")
    .update(JSON.stringify([norm(title), norm(body), stable(data)]))
    .digest("hex")
    .slice(0, 32);
}

type StoredGuardData = {
  idempotencyKey?: unknown;
  fingerprint?: unknown;
  state?: unknown;
};

type HistoryRowLike = { id: string; createdAt: Date; data: unknown };

const guardData = (d: unknown): StoredGuardData => (d && typeof d === "object" ? (d as StoredGuardData) : {});

/** State of a stored broadcast; rows from before this change have no state and were sent. */
export function broadcastState(row: { createdAt: Date; data: unknown }, now = Date.now()): BroadcastState {
  const s = guardData(row.data).state;
  if (s === "sending") return now - row.createdAt.getTime() > STALE_SENDING_MS ? "interrupted" : "sending";
  if (s === "failed") return "failed";
  return "sent";
}

export function findByIdempotencyKey<T extends HistoryRowLike>(rows: T[], key: string, now = Date.now()): T | null {
  return rows.find((r) => guardData(r.data).idempotencyKey === key && now - r.createdAt.getTime() <= IDEMPOTENCY_WINDOW_MS) ?? null;
}

/** A recent broadcast with the same content that did not fail outright. */
export function findRecentDuplicate<T extends HistoryRowLike>(rows: T[], fingerprint: string, now = Date.now()): T | null {
  return (
    rows.find(
      (r) =>
        guardData(r.data).fingerprint === fingerprint &&
        now - r.createdAt.getTime() <= DUPLICATE_WINDOW_MS &&
        broadcastState(r, now) !== "failed"
    ) ?? null
  );
}

/** Idempotency keys: 8-100 chars of letters, digits, dash and underscore (a UUID fits). */
export function validIdempotencyKey(v: unknown): string | null {
  return typeof v === "string" && /^[A-Za-z0-9_-]{8,100}$/.test(v.trim()) ? v.trim() : null;
}
