// src/routes/webhooks.ts
import express, { Router, type Request, type Response } from "express";
import crypto from "node:crypto";
import { prisma } from "../lib/prisma";
import { orderIdMetaWhere } from "../lib/orderMeta";
import type { Prisma } from "@prisma/client";
import { devInfo, opInfo, safeError } from "../lib/runtimeGuard";
import { upsertAppOrderFromWebhook } from "../lib/appOrderSync";
import {
  CART_ATTR_APP_USER_EMAIL,
  getAttributeValue,
  getOrderNoteAttributes,
} from "../lib/appUsers";

const r = Router();

function isProduction(): boolean {
    return process.env.NODE_ENV === "production";
}

/** Non-production only: skip HMAC for local webhook testing. */
function skipHmacDevOnly(): boolean {
    return !isProduction() && process.env.SKIP_HMAC === "1";
}

/**
 * Verify Shopify HMAC (uses RAW body).
 * SKIP_HMAC=1 is honored only when NODE_ENV is not production.
 */
function verifyShopifyHmac(req: Request): boolean {
    if (skipHmacDevOnly()) return true;
    const secret = process.env.SHOPIFY_WEBHOOK_SECRET || "";
    const hmacHeader = req.get("X-Shopify-Hmac-Sha256") || "";
    if (!hmacHeader || !secret) return false;

    const digest = crypto
        .createHmac("sha256", secret)
        .update(req.body as Buffer) // raw buffer required
        .digest("base64");

    try {
        return crypto.timingSafeEqual(Buffer.from(hmacHeader), Buffer.from(digest));
    } catch {
        return false;
    }
}

/**
 * Orders sync + loyalty write
 * - Valid statuses for this store: "paid" and "pending"
 * - Skip non-order / invalid lifecycle statuses (voided/refunded/cancelled/failed)
 *
 * NOTE: Your app mounts:
 *   app.use("/webhooks/shopify", express.raw({ type: "application/json" }));
 *   app.use("/webhooks/shopify", webhooks);
 * So this handler path is "/" and the full URL is:
 *   https://<ngrok>/webhooks/shopify
 */
r.post("/", async (req: Request, res: Response) => {
    try {
        const topic = req.get("X-Shopify-Topic") || "unknown";
        opInfo("[webhook] received", { topic });

        if (!verifyShopifyHmac(req)) {
            opInfo("[webhook] hmac_invalid", { topic });
            safeError("[webhook] invalid HMAC");
            return res.status(401).send("Invalid HMAC");
        }
        opInfo("[webhook] hmac_valid", { topic });

        const supportedTopics = new Set(["orders/paid", "orders/create"]);
        if (!supportedTopics.has(topic)) {
            opInfo("[webhook] skipped_unsupported_topic", { topic });
            return res.status(200).send("ignored: unsupported topic");
        }

        const order = JSON.parse((req.body as Buffer).toString("utf8"));
        opInfo("[webhook] parsed", {
            topic,
            id: order.id,
            financial_status: order.financial_status,
        });

        // Accept store-valid order lifecycle statuses for sync/save.
        const status = String(order.financial_status || "").toLowerCase();
        const validStatuses = new Set(["paid", "pending"]);
        if (!validStatuses.has(status)) {
            opInfo("[webhook] skipped_invalid_status", {
                topic,
                orderId: order.id,
                financialStatus: status,
            });
            return res.status(200).send("ignored: unsupported financial_status");
        }

        try {
            await upsertAppOrderFromWebhook(order as Record<string, unknown>);
        } catch (appOrderErr) {
            safeError("[webhook] app order upsert failed", appOrderErr);
        }

        // Identify the customer
        const email: string | undefined =
            order.email ?? order.contact_email ?? order.customer?.email;

        // Normalize REST numeric id to GraphQL GID string (consistent with your DB)
        const restCustomerId = order.customer?.id;
        const shopifyCustomer: string | undefined =
            typeof restCustomerId === "string"
                ? restCustomerId
                : typeof restCustomerId === "number"
                    ? `gid://shopify/Customer/${restCustomerId}`
                    : undefined;

        const fullName =
            [order.customer?.first_name, order.customer?.last_name].filter(Boolean).join(" ") ||
            null;

        const orderAttributes = getOrderNoteAttributes(order);
        const appUserEmail = getAttributeValue(
            orderAttributes,
            CART_ATTR_APP_USER_EMAIL
        );

        // Find user by priority:
        // 1. shopifyCustomer ID (most reliable)
        // 2. App user email from cart attributes (if user was logged in)
        // 3. Checkout email
        let user = null;
        
        if (shopifyCustomer) {
            user = await prisma.user.findFirst({
                where: { shopifyCustomer },
            });
            if (user) {
                devInfo("[webhook] user matched", { method: "shopifyCustomer" });
            }
        }

        if (!user && appUserEmail) {
            user = await prisma.user.findUnique({
                where: { email: appUserEmail.toLowerCase() },
            });
            if (user) {
                devInfo("[webhook] user matched", { method: "cart_email" });
                // Link shopifyCustomer if not already linked
                if (shopifyCustomer && !user.shopifyCustomer) {
                    user = await prisma.user.update({
                        where: { id: user.id },
                        data: { shopifyCustomer },
                    });
                    devInfo("[webhook] linked shopifyCustomer");
                }
            }
        }

        if (!user && email) {
            user = await prisma.user.findFirst({
                where: {
                    OR: [
                        { email: email.toLowerCase() },
                        shopifyCustomer ? { shopifyCustomer } : undefined,
                    ].filter(Boolean) as any[],
                },
            });
            if (user) {
                devInfo("[webhook] user matched", { method: "checkout_email" });
                // Link shopifyCustomer if not already linked
                if (shopifyCustomer && !user.shopifyCustomer) {
                    user = await prisma.user.update({
                        where: { id: user.id },
                        data: { shopifyCustomer },
                    });
                    devInfo("[webhook] linked shopifyCustomer");
                }
            }
        }

        devInfo("[webhook] user resolved", { found: Boolean(user) });

        if (!user && email) {
            devInfo("[webhook] creating user");
            user = await prisma.user.create({
                data: {
                    email,
                    name: fullName,
                    ...(shopifyCustomer ? { shopifyCustomer } : {}),
                },
            });
        } else if (user && !user.shopifyCustomer && shopifyCustomer) {
            // Backfill link if missing
            user = await prisma.user.update({
                where: { id: user.id },
                data: { shopifyCustomer },
            });
        }

        if (!user) {
            opInfo("[webhook] user_unmatched", {
                topic,
                orderId: order.id,
            });
            return res.status(200).send("No user matched");
        }

        // ---- robust amount → points
        const pick = (v: unknown) =>
            typeof v === "number" ? String(v) : typeof v === "string" ? v : undefined;

        const candidates = [
            order.total_price,
            order.current_total_price,
            order.subtotal_price,
            order.total_line_items_price,
            order.total_price_set?.shop_money?.amount,
            order.current_total_price_set?.shop_money?.amount,
        ]
            .map(pick)
            .filter(Boolean) as string[];

        const amount = parseFloat(candidates[0] ?? "0");
        let points = Math.max(0, Math.floor(Number.isFinite(amount) ? amount : 0));

        devInfo("[webhook] loyalty", { points });

        if (points > 0) {
            const orderIdStr = order.id != null ? String(order.id) : "";
            const existingLoyalty =
                orderIdStr &&
                (await prisma.loyaltyPoint.findFirst({
                    where: {
                        // order_id is stored as Shopify sent it (a number); match number or string.
                        AND: [{ userId: user.id }, { reason: "order_paid" }, orderIdMetaWhere(orderIdStr)],
                    },
                }));

            if (existingLoyalty) {
                devInfo("[webhook] loyalty skipped (duplicate order_id)", {
                    orderId: orderIdStr,
                });
                return res.status(200).send("ok");
            }

            const meta: Prisma.InputJsonValue = {
                order_id: order.id,
                order_number: order.order_number,
                total_price: order.total_price,
                financial_status: order.financial_status,
            };
            try {
                await prisma.loyaltyPoint.create({
                    data: {
                        userId: user.id,
                        delta: points,
                        reason: "order_paid",
                        meta,
                    },
                });
                opInfo("[webhook] order_synced_saved", {
                    topic,
                    orderId: order.id,
                    userId: user.id,
                    points,
                    financialStatus: status,
                });
            } catch (e) {
                opInfo("[webhook] order_sync_save_failed", {
                    topic,
                    orderId: order.id,
                    userId: user.id,
                    financialStatus: status,
                });
                safeError("[webhook] loyalty save failed", e);
                throw e;
            }
        } else {
            devInfo("[webhook] loyalty skipped (zero points)");
        }

        return res.status(200).send("ok");
    } catch (e) {
        safeError("[webhook] order-sync failed", e);
        return res.status(500).send("error");
    }
});

export default r;
