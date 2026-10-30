"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
// src/routes/webhooks.ts
const express_1 = require("express");
const node_crypto_1 = __importDefault(require("node:crypto"));
const prisma_1 = require("../lib/prisma");
const runtimeGuard_1 = require("../lib/runtimeGuard");
const appOrderSync_1 = require("../lib/appOrderSync");
const appUsers_1 = require("../lib/appUsers");
const r = (0, express_1.Router)();
function isProduction() {
    return process.env.NODE_ENV === "production";
}
/** Non-production only: skip HMAC for local webhook testing. */
function skipHmacDevOnly() {
    return !isProduction() && process.env.SKIP_HMAC === "1";
}
/**
 * Verify Shopify HMAC (uses RAW body).
 * SKIP_HMAC=1 is honored only when NODE_ENV is not production.
 */
function verifyShopifyHmac(req) {
    if (skipHmacDevOnly())
        return true;
    const secret = process.env.SHOPIFY_WEBHOOK_SECRET || "";
    const hmacHeader = req.get("X-Shopify-Hmac-Sha256") || "";
    if (!hmacHeader || !secret)
        return false;
    const digest = node_crypto_1.default
        .createHmac("sha256", secret)
        .update(req.body) // raw buffer required
        .digest("base64");
    try {
        return node_crypto_1.default.timingSafeEqual(Buffer.from(hmacHeader), Buffer.from(digest));
    }
    catch {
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
r.post("/", async (req, res) => {
    try {
        const topic = req.get("X-Shopify-Topic") || "unknown";
        (0, runtimeGuard_1.opInfo)("[webhook] received", { topic });
        if (!verifyShopifyHmac(req)) {
            (0, runtimeGuard_1.opInfo)("[webhook] hmac_invalid", { topic });
            (0, runtimeGuard_1.safeError)("[webhook] invalid HMAC");
            return res.status(401).send("Invalid HMAC");
        }
        (0, runtimeGuard_1.opInfo)("[webhook] hmac_valid", { topic });
        const supportedTopics = new Set(["orders/paid", "orders/create"]);
        if (!supportedTopics.has(topic)) {
            (0, runtimeGuard_1.opInfo)("[webhook] skipped_unsupported_topic", { topic });
            return res.status(200).send("ignored: unsupported topic");
        }
        const order = JSON.parse(req.body.toString("utf8"));
        (0, runtimeGuard_1.opInfo)("[webhook] parsed", {
            topic,
            id: order.id,
            financial_status: order.financial_status,
        });
        // Accept store-valid order lifecycle statuses for sync/save.
        const status = String(order.financial_status || "").toLowerCase();
        const validStatuses = new Set(["paid", "pending"]);
        if (!validStatuses.has(status)) {
            (0, runtimeGuard_1.opInfo)("[webhook] skipped_invalid_status", {
                topic,
                orderId: order.id,
                financialStatus: status,
            });
            return res.status(200).send("ignored: unsupported financial_status");
        }
        try {
            await (0, appOrderSync_1.upsertAppOrderFromWebhook)(order);
        }
        catch (appOrderErr) {
            (0, runtimeGuard_1.safeError)("[webhook] app order upsert failed", appOrderErr);
        }
        // Identify the customer
        const email = order.email ?? order.contact_email ?? order.customer?.email;
        // Normalize REST numeric id to GraphQL GID string (consistent with your DB)
        const restCustomerId = order.customer?.id;
        const shopifyCustomer = typeof restCustomerId === "string"
            ? restCustomerId
            : typeof restCustomerId === "number"
                ? `gid://shopify/Customer/${restCustomerId}`
                : undefined;
        const fullName = [order.customer?.first_name, order.customer?.last_name].filter(Boolean).join(" ") ||
            null;
        const orderAttributes = (0, appUsers_1.getOrderNoteAttributes)(order);
        const appUserEmail = (0, appUsers_1.getAttributeValue)(orderAttributes, appUsers_1.CART_ATTR_APP_USER_EMAIL);
        // Find user by priority:
        // 1. shopifyCustomer ID (most reliable)
        // 2. App user email from cart attributes (if user was logged in)
        // 3. Checkout email
        let user = null;
        if (shopifyCustomer) {
            user = await prisma_1.prisma.user.findFirst({
                where: { shopifyCustomer },
            });
            if (user) {
                (0, runtimeGuard_1.devInfo)("[webhook] user matched", { method: "shopifyCustomer" });
            }
        }
        if (!user && appUserEmail) {
            user = await prisma_1.prisma.user.findUnique({
                where: { email: appUserEmail.toLowerCase() },
            });
            if (user) {
                (0, runtimeGuard_1.devInfo)("[webhook] user matched", { method: "cart_email" });
                // Link shopifyCustomer if not already linked
                if (shopifyCustomer && !user.shopifyCustomer) {
                    user = await prisma_1.prisma.user.update({
                        where: { id: user.id },
                        data: { shopifyCustomer },
                    });
                    (0, runtimeGuard_1.devInfo)("[webhook] linked shopifyCustomer");
                }
            }
        }
        if (!user && email) {
            user = await prisma_1.prisma.user.findFirst({
                where: {
                    OR: [
                        { email: email.toLowerCase() },
                        shopifyCustomer ? { shopifyCustomer } : undefined,
                    ].filter(Boolean),
                },
            });
            if (user) {
                (0, runtimeGuard_1.devInfo)("[webhook] user matched", { method: "checkout_email" });
                // Link shopifyCustomer if not already linked
                if (shopifyCustomer && !user.shopifyCustomer) {
                    user = await prisma_1.prisma.user.update({
                        where: { id: user.id },
                        data: { shopifyCustomer },
                    });
                    (0, runtimeGuard_1.devInfo)("[webhook] linked shopifyCustomer");
                }
            }
        }
        (0, runtimeGuard_1.devInfo)("[webhook] user resolved", { found: Boolean(user) });
        if (!user && email) {
            (0, runtimeGuard_1.devInfo)("[webhook] creating user");
            user = await prisma_1.prisma.user.create({
                data: {
                    email,
                    name: fullName,
                    ...(shopifyCustomer ? { shopifyCustomer } : {}),
                },
            });
        }
        else if (user && !user.shopifyCustomer && shopifyCustomer) {
            // Backfill link if missing
            user = await prisma_1.prisma.user.update({
                where: { id: user.id },
                data: { shopifyCustomer },
            });
        }
        if (!user) {
            (0, runtimeGuard_1.opInfo)("[webhook] user_unmatched", {
                topic,
                orderId: order.id,
            });
            return res.status(200).send("No user matched");
        }
        // ---- robust amount → points
        const pick = (v) => typeof v === "number" ? String(v) : typeof v === "string" ? v : undefined;
        const candidates = [
            order.total_price,
            order.current_total_price,
            order.subtotal_price,
            order.total_line_items_price,
            order.total_price_set?.shop_money?.amount,
            order.current_total_price_set?.shop_money?.amount,
        ]
            .map(pick)
            .filter(Boolean);
        const amount = parseFloat(candidates[0] ?? "0");
        let points = Math.max(0, Math.floor(Number.isFinite(amount) ? amount : 0));
        (0, runtimeGuard_1.devInfo)("[webhook] loyalty", { points });
        if (points > 0) {
            const orderIdStr = order.id != null ? String(order.id) : "";
            const existingLoyalty = orderIdStr &&
                (await prisma_1.prisma.loyaltyPoint.findFirst({
                    where: {
                        userId: user.id,
                        reason: "order_paid",
                        meta: {
                            path: ["order_id"],
                            equals: orderIdStr,
                        },
                    },
                }));
            if (existingLoyalty) {
                (0, runtimeGuard_1.devInfo)("[webhook] loyalty skipped (duplicate order_id)", {
                    orderId: orderIdStr,
                });
                return res.status(200).send("ok");
            }
            const meta = {
                order_id: order.id,
                order_number: order.order_number,
                total_price: order.total_price,
                financial_status: order.financial_status,
            };
            try {
                await prisma_1.prisma.loyaltyPoint.create({
                    data: {
                        userId: user.id,
                        delta: points,
                        reason: "order_paid",
                        meta,
                    },
                });
                (0, runtimeGuard_1.opInfo)("[webhook] order_synced_saved", {
                    topic,
                    orderId: order.id,
                    userId: user.id,
                    points,
                    financialStatus: status,
                });
            }
            catch (e) {
                (0, runtimeGuard_1.opInfo)("[webhook] order_sync_save_failed", {
                    topic,
                    orderId: order.id,
                    userId: user.id,
                    financialStatus: status,
                });
                (0, runtimeGuard_1.safeError)("[webhook] loyalty save failed", e);
                throw e;
            }
        }
        else {
            (0, runtimeGuard_1.devInfo)("[webhook] loyalty skipped (zero points)");
        }
        return res.status(200).send("ok");
    }
    catch (e) {
        (0, runtimeGuard_1.safeError)("[webhook] order-sync failed", e);
        return res.status(500).send("error");
    }
});
exports.default = r;
//# sourceMappingURL=webhooks.js.map