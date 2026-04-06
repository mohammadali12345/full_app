// src/routes/webhooks.ts
import express, { Router, type Request, type Response } from "express";
import crypto from "node:crypto";
import { prisma } from "../lib/prisma";
import type { Prisma } from "@prisma/client";

const r = Router();

function isProduction(): boolean {
    return process.env.NODE_ENV === "production";
}

/** Non-production only: skip HMAC for local webhook testing. */
function skipHmacDevOnly(): boolean {
    return !isProduction() && process.env.SKIP_HMAC === "1";
}

/** Non-production only: accept unpaid test payloads and inject test points. */
function allowNonpaidDevOnly(): boolean {
    return !isProduction() && process.env.ALLOW_NONPAID === "1";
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
r.post("/", async (req: Request, res: Response) => {
    try {
        console.log("🔥 Incoming webhook");
        console.log("📋 Webhook headers:", {
            hmac: req.get("X-Shopify-Hmac-Sha256") ? "present" : "missing",
            topic: req.get("X-Shopify-Topic"),
            shop: req.get("X-Shopify-Shop-Domain"),
        });

        if (!verifyShopifyHmac(req)) {
            console.log("❌ Invalid HMAC - Check SHOPIFY_WEBHOOK_SECRET is set correctly");
            return res.status(401).send("Invalid HMAC");
        }

        const order = JSON.parse((req.body as Buffer).toString("utf8"));
        console.log("🧾 Order received:", {
            orderId: order.id,
            orderNumber: order.order_number,
            email: order.email || order.contact_email || order.customer?.email,
            customerId: order.customer?.id,
            financialStatus: order.financial_status,
            totalPrice: order.total_price,
        });

        // Require "paid" unless explicitly allowed for tests
        const status = String(order.financial_status || "").toLowerCase();
        if (!isProduction()) {
            console.log("💡 Env ALLOW_NONPAID =", process.env.ALLOW_NONPAID);
        }
        if (status !== "paid" && !allowNonpaidDevOnly()) {
            console.log("⚠️ Skipping, status not paid");
            return res.status(200).send("ignored: not paid");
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

        // Check for app user email in cart attributes (if user was logged in during checkout)
        const cartAttributes = (order as any).cart_attributes || (order as any).note_attributes || [];
        const appUserEmail = cartAttributes.find((attr: any) => 
            attr?.name === "_app_user_email" || attr?.key === "_app_user_email"
        )?.value;

        console.log("🔍 Matching user:", {
            checkoutEmail: email,
            appUserEmail: appUserEmail || "none",
            shopifyCustomer: shopifyCustomer || "none",
        });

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
                console.log("✅ Matched by shopifyCustomer ID");
            }
        }

        if (!user && appUserEmail) {
            user = await prisma.user.findUnique({
                where: { email: appUserEmail.toLowerCase() },
            });
            if (user) {
                console.log("✅ Matched by app user email from cart");
                // Link shopifyCustomer if not already linked
                if (shopifyCustomer && !user.shopifyCustomer) {
                    user = await prisma.user.update({
                        where: { id: user.id },
                        data: { shopifyCustomer },
                    });
                    console.log("🔗 Linked shopifyCustomer to user");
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
                console.log("✅ Matched by checkout email");
                // Link shopifyCustomer if not already linked
                if (shopifyCustomer && !user.shopifyCustomer) {
                    user = await prisma.user.update({
                        where: { id: user.id },
                        data: { shopifyCustomer },
                    });
                    console.log("🔗 Linked shopifyCustomer to user");
                }
            }
        }

        console.log("🔍 Found user:", !!user, user ? `(${user.email})` : "");

        if (!user && email) {
            console.log("🆕 Creating user…");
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
            console.log("❌ No user matched");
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

        // In test mode, ensure we insert something (Shopify test payloads have zero totals)
        if (points <= 0 && allowNonpaidDevOnly()) points = 10;

        console.log("💵 amount=", amount, "→ points=", points);

        if (points > 0) {
            const meta: Prisma.InputJsonValue = {
                order_id: order.id,
                order_number: order.order_number,
                total_price: order.total_price,
                financial_status: order.financial_status,
            };
            await prisma.loyaltyPoint.create({
                data: {
                    userId: user.id,
                    delta: points,
                    reason: "order_paid",
                    meta,
                },
            });
            console.log(`🏅 Added ${points} points to ${user.email}`);
        } else {
            console.log("ℹ️ Points computed as 0 — no insert");
        }

        return res.status(200).send("ok");
    } catch (e) {
        console.error("orders-paid error:", e);
        return res.status(500).send("error");
    }
});

export default r;
