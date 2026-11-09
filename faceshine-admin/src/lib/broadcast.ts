/**
 * Push broadcast helpers for the admin (pure: no React, no network), so they can be unit-tested.
 *
 * Three different facts are never mixed up:
 *  1. Accepted by Expo      - the push service took the message (ticket "ok").
 *  2. Accepted by Apple/Google - from Expo receipts, about 15 minutes later.
 *  3. Shown on the phone    - not tracked by Face Shine at all.
 */

export type BroadcastResponse = {
  id?: string | null;
  state?: "sending" | "sent" | "failed" | "interrupted";
  sent?: number;
  failed?: number;
  total?: number;
  partial?: boolean;
  replayed?: boolean;
  ticketErrors?: Record<string, number>;
  removedDeadTokens?: number;
  sentAt?: string;
  message?: string;
};

export type BroadcastPreview = {
  recipients: number;
  byPlatform: Record<string, number>;
  guestDevices: number;
  customerDevices: number;
  excludedOptedOutDevices: number;
  audienceFiltering: boolean;
  note?: string;
};

export type Tone = "success" | "warning" | "error" | "info";

export type Outcome = { tone: Tone; headline: string; details: string[] };

export const AUDIENCE_NOT_FILTERED =
  "The audience setting does not filter recipients. Every broadcast goes to every device that allows notifications, including guests who are not signed in.";

export function newIdempotencyKey(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  return `bk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export function describeErrorCodes(errors?: Record<string, number>): string {
  const parts = Object.entries(errors ?? {})
    .filter(([, n]) => n > 0)
    .map(([code, n]) => `${code} ${n}`);
  return parts.join(", ");
}

/** Message shown after the backend answered 200. */
export function describeBroadcastOutcome(r: BroadcastResponse): Outcome {
  if (!r.total) {
    return { tone: "info", headline: r.message || "No devices are registered. Nothing was sent.", details: [] };
  }
  const sent = r.sent ?? 0;
  const failed = r.failed ?? 0;
  const errs = describeErrorCodes(r.ticketErrors);
  const details: string[] = [];
  if (r.replayed) {
    details.push("This broadcast had already been sent; it was not sent again.");
  }
  if (failed) details.push(`Not accepted: ${failed}${errs ? ` (${errs})` : ""}.`);
  if (r.removedDeadTokens) details.push(`${r.removedDeadTokens} uninstalled device(s) removed.`);
  details.push(
    'Next: "Check delivery" in the history after about 15 minutes shows how many Apple/Google accepted. Whether a phone displayed it is not tracked.'
  );

  if (r.state === "interrupted") {
    return {
      tone: "warning",
      headline: `This broadcast was cut off part-way (${sent} of ${r.total} accepted by Expo before it stopped). It was not resent.`,
      details,
    };
  }
  if (r.state === "failed" || sent === 0) {
    return { tone: "error", headline: `Not sent: Expo accepted 0 of ${r.total} devices.`, details };
  }
  if (failed > 0 || r.partial) {
    return { tone: "warning", headline: `Partly sent: Expo accepted ${sent} of ${r.total} devices.`, details };
  }
  return { tone: "success", headline: `Accepted by Expo for all ${sent} devices.`, details };
}

export type BroadcastErrorKind = "in_progress" | "duplicate" | "timeout" | "network" | "validation" | "server";

export type BroadcastError = {
  kind: BroadcastErrorKind;
  message: string;
  /** The admin may explicitly send the same content again (allowRepeat). */
  canRepeat: boolean;
  /** Keep the same idempotency key: a retry must not create a second broadcast. */
  keepKey: boolean;
};

type AxiosLikeError = {
  code?: string;
  message?: string;
  response?: { status?: number; data?: { code?: string; error?: string; sentAt?: string } };
};

export function describeBroadcastError(err: unknown): BroadcastError {
  const e = (err ?? {}) as AxiosLikeError;
  const status = e.response?.status;
  const data = e.response?.data ?? {};
  if (status === 409 && data.code === "DUPLICATE_BROADCAST") {
    const when = data.sentAt ? ` at ${new Date(data.sentAt).toLocaleTimeString()}` : "";
    return {
      kind: "duplicate",
      message: `The same notification was already sent${when}. Nothing was sent now.`,
      canRepeat: true,
      keepKey: false,
    };
  }
  if (status === 409) {
    return {
      kind: "in_progress",
      message: data.error || "A broadcast is already being sent. Nothing new was sent. Check the history in a minute.",
      canRepeat: false,
      keepKey: true,
    };
  }
  if (!e.response && (e.code === "ECONNABORTED" || e.code === "ETIMEDOUT" || /timeout/i.test(e.message ?? ""))) {
    return {
      kind: "timeout",
      message:
        "No answer from the server yet. The broadcast may still be sending. Check the history before doing anything; pressing Send again with the same message will not send it twice.",
      canRepeat: false,
      keepKey: true,
    };
  }
  if (!e.response) {
    return {
      kind: "network",
      message:
        "Could not reach the server. It is unknown whether anything was sent. Check the history; pressing Send again with the same message will not send it twice.",
      canRepeat: false,
      keepKey: true,
    };
  }
  if (status === 400) {
    return { kind: "validation", message: data.error || "The notification was rejected as invalid. Nothing was sent.", canRepeat: false, keepKey: false };
  }
  return {
    kind: "server",
    message: data.error || `The server answered with an error (${status}). Check the history before trying again.`,
    canRepeat: false,
    keepKey: true,
  };
}

export type HistoryLike = {
  state?: "sending" | "sent" | "failed" | "interrupted";
  success?: boolean;
  partial?: boolean;
  acceptedCount?: number;
  failedCount?: number;
  totalCount?: number;
  receipts?: { deliveredToProvider: number; pending: number; errors: Record<string, number>; removedDeadTokens?: number } | null;
};

export function historyStatus(n: HistoryLike): { label: string; tone: Tone } {
  if (n.totalCount == null) return { label: n.success ? "Sent (old record)" : "Failed (old record)", tone: n.success ? "info" : "error" };
  const accepted = n.acceptedCount ?? 0;
  if (n.state === "sending") return { label: "Sending…", tone: "info" };
  if (n.state === "interrupted") return { label: `Interrupted (${accepted}/${n.totalCount})`, tone: "warning" };
  if (n.state === "failed" || accepted === 0) return { label: `Failed (0/${n.totalCount})`, tone: "error" };
  if (n.partial || (n.failedCount ?? 0) > 0) return { label: `Partly sent (${accepted}/${n.totalCount})`, tone: "warning" };
  return { label: `Sent (${accepted}/${n.totalCount})`, tone: "success" };
}

/** The three stages, worded so acceptance is never presented as delivery. */
export function deliveryStages(n: HistoryLike): { expo: string; provider: string; phone: string } {
  const expo = n.totalCount != null ? `${n.acceptedCount ?? 0} of ${n.totalCount}` : "Unknown (old record)";
  let provider = "Not checked yet";
  if (n.receipts) {
    const errs = describeErrorCodes(n.receipts.errors);
    provider = `${n.receipts.deliveredToProvider} of ${n.acceptedCount ?? n.totalCount ?? "?"}`;
    if (n.receipts.pending) provider += `, ${n.receipts.pending} pending`;
    if (errs) provider += `, failed: ${errs}`;
  }
  return { expo, provider, phone: "Not tracked" };
}

/** Synchronous double-click guard: the second call is refused until the first finishes. */
export function createSendGuard() {
  let busy = false;
  return {
    tryStart(): boolean {
      if (busy) return false;
      busy = true;
      return true;
    },
    finish() {
      busy = false;
    },
    get busy() {
      return busy;
    },
  };
}

/** Same content = same key, so a retry after a timeout reuses the key; new content gets a new one. */
export function contentSignature(title: string, message: string, data: Record<string, unknown>): string {
  return JSON.stringify([title.trim(), message.trim(), Object.keys(data).sort().map((k) => [k, data[k]])]);
}
