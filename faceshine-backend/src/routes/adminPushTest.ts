import { Router, type Request, type Response } from "express";
import { prisma } from "../lib/prisma";
import { auth } from "../middleware/auth";
import { adminOnly } from "../middleware/adminOnly";
import { validateBody } from "../middleware/validateBody";
import { getPushReceipts, sendPush, type ExpoPushTicket } from "../lib/push";
import { isEligibleAppUser } from "../lib/appUsers";
import { opInfo, safeError } from "../lib/runtimeGuard";
import { adminPushReceiptBody, adminPushTestBody, type AdminPushTestBody } from "../validation/bodies";

/**
 * POST /admin/push/test — one test notification to ONE customer's single registered device.
 *
 * Safety rules (never relaxed):
 *  - Only that customer's own DeviceToken rows are ever read; there is no broadcast fallback.
 *  - `dryRun: true` only reports how many devices the customer has; it never sends.
 *  - Sending requires `expectedDevices: 1` AND exactly one registered device.
 *  - Guests, deleted, admin and unknown accounts, and customers who turned notifications off, are refused.
 *  - The Expo ticket is returned as-is, so a rejected message is never reported as a success.
 *  - No database writes: dead tokens are reported, not deleted.
 */
const r = Router();

const MAX_DEVICES_REPORTED = 5;

type Refusal = { status: number; error: string; message: string };

async function findCustomer(email: string) {
  // Emails are unique, but match case-insensitively and refuse if that is ambiguous.
  const matches = await prisma.user.findMany({
    where: { email: { equals: email, mode: "insensitive" } },
    select: { id: true, email: true, name: true, role: true, passwordHash: true, pushNotificationsEnabled: true },
    take: 2,
  });
  if (matches.length === 0) {
    return { refusal: { status: 404, error: "customer_not_found", message: "No customer account with this email." } as Refusal };
  }
  if (matches.length > 1) {
    return { refusal: { status: 409, error: "ambiguous_email", message: "More than one account matches this email." } as Refusal };
  }
  const user = matches[0]!;
  if (!isEligibleAppUser(user)) {
    return {
      refusal: {
        status: 422,
        error: "not_an_app_customer",
        message: "This account is not an active app customer (guest, deleted, admin or website-only).",
      } as Refusal,
    };
  }
  return { user };
}

r.post("/push/test", auth, adminOnly, validateBody(adminPushTestBody), async (req: Request, res: Response) => {
  const body = req.body as AdminPushTestBody;

  try {
    const found = await findCustomer(body.email);
    if ("refusal" in found && found.refusal) {
      const { status, ...rest } = found.refusal;
      opInfo("[admin.push/test] refused", { reason: rest.error, dryRun: body.dryRun === true });
      return res.status(status).json({ sent: false, ...rest });
    }
    const user = found.user!;

    const devices = await prisma.deviceToken.findMany({
      where: { userId: user.id },
      select: { expoToken: true, platform: true, createdAt: true },
      orderBy: { createdAt: "desc" },
    });
    const summary = {
      customer: { email: user.email, name: user.name },
      notificationsEnabled: user.pushNotificationsEnabled,
      deviceCount: devices.length,
      devices: devices.slice(0, MAX_DEVICES_REPORTED).map((d) => ({
        platform: d.platform,
        registeredAt: d.createdAt.toISOString(),
      })),
    };

    if (body.dryRun === true) {
      opInfo("[admin.push/test] checked", { deviceCount: devices.length, optedIn: user.pushNotificationsEnabled });
      return res.json({ dryRun: true, sent: false, ...summary, canSend: user.pushNotificationsEnabled && devices.length === 1 });
    }

    if (!user.pushNotificationsEnabled) {
      return res.status(409).json({
        sent: false,
        error: "notifications_disabled",
        message: "This customer turned notifications off. Nothing was sent.",
        ...summary,
      });
    }
    if (devices.length !== 1 || body.expectedDevices !== devices.length) {
      opInfo("[admin.push/test] refused", { reason: "device_count_mismatch", deviceCount: devices.length });
      return res.status(409).json({
        sent: false,
        error: devices.length === 0 ? "no_devices" : "device_count_mismatch",
        message:
          devices.length === 0
            ? "This customer has no registered device. Nothing was sent."
            : `Expected exactly 1 device but found ${devices.length}. Nothing was sent.`,
        ...summary,
      });
    }

    const device = devices[0]!;
    opInfo("[admin.push/test] sending", { platform: device.platform });
    let ticket: ExpoPushTicket | undefined;
    try {
      const expo = await sendPush([device.expoToken], {
        title: body.title,
        body: body.body,
        data: { test: true },
      });
      ticket = Array.isArray(expo.data) ? expo.data[0] : undefined;
    } catch (e) {
      safeError("[admin.push/test] expo request failed", e);
      return res.status(502).json({
        sent: false,
        error: "expo_request_failed",
        message: "Expo did not accept the request. Nothing was delivered.",
        ...summary,
      });
    }

    if (!ticket) {
      return res.status(502).json({
        sent: false,
        error: "no_ticket",
        message: "Expo returned no ticket for the device.",
        ...summary,
      });
    }
    const accepted = ticket.status === "ok";
    opInfo("[admin.push/test] ticket", { status: ticket.status, expoError: ticket.status === "error" ? ticket.details?.error : undefined });
    return res.status(accepted ? 200 : 502).json({
      sent: accepted,
      ...summary,
      ticket:
        ticket.status === "ok"
          ? { status: "ok", id: ticket.id }
          : { status: "error", message: ticket.message, error: ticket.details?.error ?? null },
      note: accepted
        ? "Expo accepted the message (ticket ok). Delivery to the phone is confirmed by the receipt, about 15 minutes later."
        : "Expo rejected the message. Nothing was delivered.",
    });
  } catch (e) {
    safeError("[admin.push/test] failed", e);
    return res.status(500).json({ sent: false, error: "internal_error", message: "Test notification failed. Nothing was sent." });
  }
});

/**
 * POST /admin/push/test/receipt — delivery receipt for one test ticket.
 * "ok" = Apple/Google accepted the message for delivery (not proof it was displayed).
 */
r.post("/push/test/receipt", auth, adminOnly, validateBody(adminPushReceiptBody), async (req: Request, res: Response) => {
  const { ticketId } = req.body as { ticketId: string };
  try {
    const receipts = await getPushReceipts([ticketId]);
    const rc = receipts[ticketId];
    if (!rc) {
      return res.json({
        ticketId,
        status: "pending",
        message: "No receipt yet. Expo publishes receipts within about 15 minutes and keeps them for 24 hours.",
      });
    }
    if (rc.status === "ok") {
      return res.json({
        ticketId,
        status: "ok",
        message: "Accepted by Apple/Google for delivery. Whether it appeared depends on the phone (notification settings, Focus/Do Not Disturb, battery saver).",
      });
    }
    return res.json({
      ticketId,
      status: "error",
      error: rc.details?.error ?? null,
      message: rc.message ?? "Delivery failed.",
    });
  } catch (e) {
    safeError("[admin.push/test/receipt] failed", e);
    return res.status(502).json({ error: "Could not fetch the receipt from Expo. Try again later." });
  }
});

export default r;
