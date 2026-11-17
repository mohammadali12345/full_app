import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { getPushReceipts, type ExpoPushReceipt } from "./push";
import { opInfo } from "./runtimeGuard";
import { broadcastState } from "./broadcastGuard";

/** One accepted broadcast message: Expo ticket id + DeviceToken row id (never the token itself). */
export type BroadcastTicket = { id: string; deviceId: string; platform: string };

export type ReceiptSummary = {
  checkedAt: string;
  /** Receipt "ok": Apple (APNs) or Google (FCM) accepted the message for delivery. */
  deliveredToProvider: number;
  /** Receipt "error", by Expo error code (DeviceNotRegistered, MessageRateExceeded, InvalidCredentials, ...). */
  errors: Record<string, number>;
  /** No receipt yet (Expo publishes receipts within ~15 minutes) or expired (after 24 hours). */
  pending: number;
  byPlatform: Record<string, { delivered: number; failed: number; pending: number }>;
  removedDeadTokens: number;
};

type StoredData = {
  payload?: Record<string, unknown>;
  tickets?: BroadcastTicket[];
  ticketErrors?: Record<string, number>;
  removedDeadTokens?: number;
  receipts?: ReceiptSummary;
};

const asData = (d: unknown): StoredData => (d && typeof d === "object" ? (d as StoredData) : {});

/** Pure: aggregates receipts for stored tickets. */
export function summarizeReceipts(tickets: BroadcastTicket[], receipts: Record<string, ExpoPushReceipt>) {
  const summary: Omit<ReceiptSummary, "checkedAt" | "removedDeadTokens"> = {
    deliveredToProvider: 0,
    errors: {},
    pending: 0,
    byPlatform: {},
  };
  const deadDeviceIds: string[] = [];
  for (const t of tickets) {
    const p = (summary.byPlatform[t.platform] ??= { delivered: 0, failed: 0, pending: 0 });
    const r = receipts[t.id];
    if (!r) {
      summary.pending++;
      p.pending++;
    } else if (r.status === "ok") {
      summary.deliveredToProvider++;
      p.delivered++;
    } else {
      const code = r.details?.error || "Unknown";
      summary.errors[code] = (summary.errors[code] ?? 0) + 1;
      p.failed++;
      if (code === "DeviceNotRegistered") deadDeviceIds.push(t.deviceId);
    }
  }
  return { summary, deadDeviceIds };
}

/** Fetches receipts for one broadcast, removes devices reported as uninstalled, stores the summary. */
export async function checkBroadcastReceipts(id: string) {
  const row = await prisma.pushNotification.findUnique({ where: { id } });
  if (!row) return null;
  const data = asData(row.data);
  const tickets = Array.isArray(data.tickets) ? data.tickets : [];
  const receipts = await getPushReceipts(tickets.map((t) => t.id));
  const { summary, deadDeviceIds } = summarizeReceipts(tickets, receipts);

  let removed = 0;
  if (deadDeviceIds.length) {
    const del = await prisma.deviceToken.deleteMany({ where: { id: { in: deadDeviceIds } } });
    removed = del.count;
  }
  const result: ReceiptSummary = {
    ...summary,
    checkedAt: new Date().toISOString(),
    removedDeadTokens: (data.receipts?.removedDeadTokens ?? 0) + removed,
  };
  await prisma.pushNotification.update({
    where: { id },
    data: { data: { ...data, receipts: result } as Prisma.InputJsonValue },
  });
  opInfo("[push] broadcast receipts checked", {
    tickets: tickets.length,
    delivered: result.deliveredToProvider,
    pending: result.pending,
    errors: result.errors,
    removed,
  });
  return { id, accepted: row.sentCount, failed: row.failedCount, total: row.totalCount, receipts: result };
}

/** History row in the shape the admin table already reads, plus the honest counts. */
export function historyRow(row: {
  id: string;
  title: string;
  body: string;
  data: unknown;
  sentCount: number;
  failedCount: number;
  totalCount: number;
  createdAt: Date;
}) {
  const data = asData(row.data);
  const payload = data.payload ?? {};
  const category =
    typeof payload.notificationCategory === "string"
      ? payload.notificationCategory
      : typeof payload.category === "string"
        ? payload.category
        : undefined;
  return {
    id: row.id,
    title: row.title,
    message: row.body,
    sentAt: row.createdAt.toISOString(),
    /** sending | sent | failed | interrupted (cut off by a restart; never resent automatically). */
    state: broadcastState(row),
    success: row.sentCount > 0 && row.failedCount === 0,
    /** Some devices accepted by Expo, some not. */
    partial: row.sentCount > 0 && row.failedCount > 0,
    category,
    /** Broadcasts always go to every opted-in device; the admin's audience field is a label only. */
    audience: "all",
    acceptedCount: row.sentCount,
    failedCount: row.failedCount,
    totalCount: row.totalCount,
    ticketErrors: data.ticketErrors ?? {},
    receipts: data.receipts ?? null,
  };
}
