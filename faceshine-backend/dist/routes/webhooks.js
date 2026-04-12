"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
// src/routes/webhooks.ts
const express_1 = require("express");
const node_crypto_1 = __importDefault(require("node:crypto"));
const prisma_1 = require("../lib/prisma");
const r = (0, express_1.Router)();
function isProduction() {
    return process.env.NODE_ENV === "production";
}
/** Non-production only: skip HMAC for local webhook testing. */
function skipHmacDevOnly() {
    return !isProduction() && process.env.SKIP_HMAC === "1";
}
/** Non-production only: accept unpaid test payloads and inject test points. */
function allowNonpaidDevOnly() {
    return !isProduction() && process.env.ALLOW_NONPAID === "1";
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
 * Orders paid → award points
 * - Default: only when financial_status === "paid"
 * - Override in dev with ALLOW_NONPAID=1 to accept Shopify test payloads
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
        console.log("[webhook] received", { topic });
        if (!verifyShopifyHmac(req)) {
            console.warn("[webhook] invalid HMAC");
            return res.status(401).send("Invalid HMAC");
        }
        const order = JSON.parse(req.body.toString("utf8"));
        console.log("[webhook] order", {
            id: order.id,
            financial_status: order.financial_status,
        });
        // Require "paid" unless explicitly allowed for tests
        const status = String(order.financial_status || "").toLowerCase();
        if (status !== "paid" && !allowNonpaidDevOnly()) {
            console.log("[webhook] skipped (not paid)");
            return res.status(200).send("ignored: not paid");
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
        // Check for app user email in cart attributes (if user was logged in during checkout)
        const cartAttributes = order.cart_attributes || order.note_attributes || [];
        const appUserEmail = cartAttributes.find((attr) => attr?.name === "_app_user_email" || attr?.key === "_app_user_email")?.value;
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
                console.log("[webhook] user matched", { method: "shopifyCustomer" });
            }
        }
        if (!user && appUserEmail) {
            user = await prisma_1.prisma.user.findUnique({
                where: { email: appUserEmail.toLowerCase() },
            });
            if (user) {
                console.log("[webhook] user matched", { method: "cart_email" });
                // Link shopifyCustomer if not already linked
                if (shopifyCustomer && !user.shopifyCustomer) {
                    user = await prisma_1.prisma.user.update({
                        where: { id: user.id },
                        data: { shopifyCustomer },
                    });
                    console.log("[webhook] linked shopifyCustomer");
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
                console.log("[webhook] user matched", { method: "checkout_email" });
                // Link shopifyCustomer if not already linked
                if (shopifyCustomer && !user.shopifyCustomer) {
                    user = await prisma_1.prisma.user.update({
                        where: { id: user.id },
                        data: { shopifyCustomer },
                    });
                    console.log("[webhook] linked shopifyCustomer");
                }
            }
        }
        console.log("[webhook] user resolved", { found: Boolean(user) });
        if (!user && email) {
            console.log("[webhook] creating user");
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
            console.log("[webhook] no user matched");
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
        // In test mode, ensure we insert something (Shopify test payloads have zero totals)
        if (points <= 0 && allowNonpaidDevOnly())
            points = 10;
        console.log("[webhook] loyalty", { points });
        if (points > 0) {
            const meta = {
                order_id: order.id,
                order_number: order.order_number,
                total_price: order.total_price,
                financial_status: order.financial_status,
            };
            await prisma_1.prisma.loyaltyPoint.create({
                data: {
                    userId: user.id,
                    delta: points,
                    reason: "order_paid",
                    meta,
                },
            });
            console.log("[webhook] loyalty ok", { userId: user.id, points });
        }
        else {
            console.log("[webhook] loyalty skipped (zero points)");
        }
        return res.status(200).send("ok");
    }
    catch (e) {
        console.error("[webhook] orders-paid failed");
        return res.status(500).send("error");
    }
});
exports.default = r;
//# sourceMappingURL=webhooks.js.map