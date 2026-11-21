/**
 * Seeds the ADMIN PREVIEW database with clearly-labelled fixture data (all emails end in .test).
 * Refuses to run against anything except 127.0.0.1:5434/faceshine_admin_preview.
 * Wipes that preview database first, so it is repeatable.
 *
 * Writes the preview admin login to <preview dir>/preview-admin-login.txt (outside the repo).
 */
"use strict";
const path = require("node:path");
const fs = require("node:fs");
const crypto = require("node:crypto");

const dbUrl = process.env.DATABASE_URL || "";
if (!/^postgresql:\/\/preview@127\.0\.0\.1:5434\/faceshine_admin_preview(\?|$)/.test(dbUrl)) {
    console.error("[seed] REFUSING: DATABASE_URL is not the local admin preview database.");
    process.exit(1);
}

const backend = path.resolve(__dirname, "../faceshine-backend");
const { PrismaClient } = require(path.join(backend, "node_modules/@prisma/client"));
const bcrypt = require(path.join(backend, "node_modules/bcryptjs"));
const prisma = new PrismaClient();

// Deterministic pseudo-random so screenshots are reproducible.
let seed = 20261117;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const int = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));
const daysAgo = (d, h = int(8, 22)) => {
    const t = new Date();
    t.setUTCDate(t.getUTCDate() - d);
    t.setUTCHours(h, int(0, 59), int(0, 59), 0);
    return t;
};

const FIRST = ["Layla", "Omar", "Sara", "Yousef", "Maya", "Kareem", "Nour", "Rami", "Dana", "Hadi", "Lina", "Tarek",
    "Rania", "Zaid", "Hiba", "Fadi", "Jana", "Sami", "Reem", "Ali", "Mira", "Nadim", "Tala", "Karim", "Aya", "Bilal"];
const LAST = ["Haddad", "Khoury", "Mansour", "Saleh", "Nasser", "Aziz", "Farah", "Hamdan", "Issa", "Jaber", "Karam", "Rizk"];
const PRODUCTS = [
    ["Hydra Glow Serum", "24.00"], ["Vitamin C Brightening Cream", "32.00"], ["Gentle Foam Cleanser", "15.00"],
    ["Perfect Pore Set", "72.00"], ["Niacinamide 10% Toner", "18.00"], ["Daily SPF 50 Fluid", "26.00"],
    ["Retinol Night Repair", "38.00"], ["Rose Water Mist", "12.00"], ["Clay Detox Mask", "21.00"],
];

async function main() {
    // Wipe (children first).
    await prisma.$transaction([
        prisma.pushNotification.deleteMany(),
        prisma.giveawayDraw.deleteMany(),
        prisma.appOrder.deleteMany(),
        prisma.wishlistItem.deleteMany(),
        prisma.loyaltyOrderCredit.deleteMany(),
        prisma.loyaltyPoint.deleteMany(),
        prisma.deviceToken.deleteMany(),
        prisma.session.deleteMany(),
        prisma.user.deleteMany(),
    ]);

    const adminPassword = crypto.randomBytes(9).toString("base64url");
    const admin = await prisma.user.create({
        data: {
            email: "preview-admin@faceshine.test",
            name: "Preview Admin",
            role: "ADMIN",
            passwordHash: await bcrypt.hash(adminPassword, 10),
            createdAt: daysAgo(200),
        },
    });
    // A normal customer with a password: used to prove /admin/* refuses non-admins.
    const customerPassword = crypto.randomBytes(9).toString("base64url");
    const customerHash = await bcrypt.hash(customerPassword, 10);

    const guest = await prisma.user.create({
        data: { email: "guest@faceshine.app", name: "Guest devices", role: "USER", createdAt: daysAgo(190) },
    });

    // App users: signups spread over ~150 days, accelerating recently.
    const users = [];
    for (let i = 0; i < 84; i++) {
        const age = Math.floor(Math.pow(rnd(), 1.6) * 150);
        const f = pick(FIRST);
        const l = pick(LAST);
        const created = daysAgo(age);
        const u = await prisma.user.create({
            data: {
                email: `${f}.${l}.${i}@example.test`.toLowerCase(),
                name: rnd() < 0.9 ? `${f} ${l}` : null,
                role: "USER",
                passwordHash: i === 0 ? customerHash : "$2a$10$previewfixturehashpreviewfixturehashprevi",
                shopifyCustomer: rnd() < 0.7 ? `gid://shopify/Customer/preview-${1000 + i}` : null,
                pushNotificationsEnabled: rnd() > 0.08,
                createdAt: created,
                updatedAt: created,
            },
        });
        users.push(u);
    }
    // Website-only customer rows (created by order webhooks, no app password) — not "app users".
    for (let i = 0; i < 9; i++) {
        users.push(
            await prisma.user.create({
                data: {
                    email: `web.customer.${i}@example.test`,
                    name: `${pick(FIRST)} ${pick(LAST)}`,
                    shopifyCustomer: `gid://shopify/Customer/preview-web-${i}`,
                    createdAt: daysAgo(int(5, 140)),
                },
            })
        );
    }
    // One deleted account (app deletion flow keeps the row with a marker).
    await prisma.user.create({
        data: {
            email: "deleted.account@example.test",
            name: "__DELETED_ACCOUNT_BLOCKED__",
            role: "USER",
            passwordHash: "$2a$10$previewfixturehashpreviewfixturehashprevi",
            createdAt: daysAgo(60),
        },
    });

    // Devices (fake Expo tokens; a few marked Unregistered to exercise dead-token cleanup).
    let deviceN = 0;
    const token = (tag) => `ExponentPushToken[preview-${tag}-${(deviceN++).toString(36)}]`;
    for (const u of users.slice(0, 84)) {
        const n = rnd() < 0.82 ? 1 : rnd() < 0.5 ? 0 : 2;
        for (let k = 0; k < n; k++) {
            await prisma.deviceToken.create({
                data: {
                    userId: u.id,
                    platform: rnd() < 0.58 ? "ios" : "android",
                    expoToken: token(rnd() < 0.04 ? "Unregistered" : "ok"),
                    createdAt: new Date(u.createdAt.getTime() + int(0, 3) * 86400000),
                },
            });
        }
    }
    for (let k = 0; k < 31; k++) {
        await prisma.deviceToken.create({
            data: {
                userId: guest.id,
                platform: rnd() < 0.55 ? "ios" : "android",
                expoToken: token("guest"),
                createdAt: daysAgo(int(1, 120)),
            },
        });
    }

    // Orders placed in the app + the loyalty points the webhook awards (1 point per whole currency unit).
    let orderNo = 1840;
    const buyers = users.filter((u) => u.shopifyCustomer);
    for (let i = 0; i < 58; i++) {
        const u = pick(buyers);
        const age = Math.floor(Math.pow(rnd(), 1.3) * 90);
        const when = daysAgo(age);
        if (when < u.createdAt) continue;
        const lines = [];
        const nLines = int(1, 3);
        let total = 0;
        for (let j = 0; j < nLines; j++) {
            const [title, price] = pick(PRODUCTS);
            const qty = int(1, 2);
            total += Number(price) * qty;
            lines.push({ shopifyLineItemId: `preview-li-${i}-${j}`, title, quantity: qty, unitPrice: price, sku: null, variantId: null });
        }
        const shopifyOrderId = `gid://shopify/Order/preview-${orderNo}`;
        const financial = rnd() < 0.92 ? "paid" : pick(["refunded", "partially_refunded", "pending"]);
        const fulfillment = age < 3 ? null : rnd() < 0.85 ? "fulfilled" : null;
        await prisma.appOrder.create({
            data: {
                shopifyOrderId,
                orderNumber: orderNo,
                orderName: `#${orderNo}`,
                customerName: u.name,
                customerEmail: u.email,
                shopifyCustomerId: u.shopifyCustomer,
                totalAmount: total.toFixed(2),
                currency: "USD",
                financialStatus: financial,
                fulfillmentStatus: fulfillment,
                orderCreatedAt: when,
                lineItems: lines,
                createdAt: when,
            },
        });
        if (financial === "paid") {
            await prisma.loyaltyPoint.create({
                data: {
                    userId: u.id,
                    delta: Math.floor(total),
                    reason: "order_paid",
                    // Same shape the real webhook writes: Shopify REST numeric order id.
                    meta: { order_id: 7000000000000 + orderNo, order_number: orderNo, total_price: total.toFixed(2), financial_status: "paid" },
                    createdAt: when,
                },
            });
        }
        orderNo++;
    }
    // Redemptions and manual adjustments.
    for (let i = 0; i < 14; i++) {
        const u = pick(buyers);
        await prisma.loyaltyPoint.create({
            data: { userId: u.id, delta: -pick([50, 100, 100, 150]), reason: "redeem", createdAt: daysAgo(int(1, 60)) },
        });
    }
    for (let i = 0; i < 4; i++) {
        await prisma.loyaltyPoint.create({
            data: { userId: pick(buyers).id, delta: 25, reason: "admin_adjustment: preview fixture", createdAt: daysAgo(int(1, 40)) },
        });
    }

    // Wishlists.
    for (let i = 0; i < 46; i++) {
        const u = pick(users.slice(0, 84));
        const [title, price] = pick(PRODUCTS);
        const gid = `gid://shopify/Product/preview-${PRODUCTS.findIndex((p) => p[0] === title) + 100}`;
        await prisma.wishlistItem
            .create({ data: { userId: u.id, productGid: gid, title, price, addedAt: daysAgo(int(0, 80)) } })
            .catch(() => undefined); // (userId, productGid) is unique
    }

    // Broadcast history in every state the backend produces.
    const hist = [
        { d: 41, title: "Summer glow is here", body: "New SPF essentials just landed.", sent: 142, failed: 3, total: 145, state: "sent", dest: { destination: "collection", collectionHandle: "sun-care" } },
        { d: 23, title: "Weekend offer", body: "15% off cleansers until Sunday.", sent: 151, failed: 0, total: 151, state: "sent", dest: { destination: "general" } },
        { d: 9, title: "Back in stock", body: "Perfect Pore Set is available again.", sent: 0, failed: 158, total: 158, state: "failed", dest: { destination: "product", productId: "gid://shopify/Product/preview-103" }, errors: { RequestTimedOut: 158 } },
        { d: 2, title: "Your routine, upgraded", body: "Meet the new Retinol Night Repair.", sent: 160, failed: 2, total: 162, state: "sent", dest: { destination: "product", productId: "gid://shopify/Product/preview-106" }, errors: { DeviceNotRegistered: 2 } },
    ];
    for (const h of hist) {
        await prisma.pushNotification.create({
            data: {
                title: h.title,
                body: h.body,
                sentCount: h.sent,
                failedCount: h.failed,
                totalCount: h.total,
                sentBy: admin.id,
                createdAt: daysAgo(h.d, 11),
                data: {
                    payload: h.dest,
                    idempotencyKey: `preview-fixture-${h.d}`,
                    audience: "all",
                    state: h.state,
                    tickets: [],
                    ticketErrors: h.errors ?? {},
                    removedDeadTokens: h.errors?.DeviceNotRegistered ?? 0,
                },
            },
        });
    }

    // One past giveaway.
    const eligible = users.slice(0, 84);
    await prisma.giveawayDraw.create({
        data: {
            drawnAt: daysAgo(17, 15),
            eligibleCount: eligible.length - 2,
            winnerCount: 2,
            winners: eligible.slice(3, 5).map((u) => ({ userId: u.id, email: u.email, name: u.name })),
        },
    });

    const out = path.resolve(process.env.PREVIEW_DIR || path.join(__dirname, "../../faceshine-admin-preview"), "preview-admin-login.txt");
    fs.writeFileSync(
        out,
        [
            "FaceShine ADMIN PREVIEW logins (local preview database only - not valid anywhere else)",
            `admin:    preview-admin@faceshine.test  /  ${adminPassword}`,
            `customer: ${users[0].email}  /  ${customerPassword}   (non-admin, for permission tests)`,
            "",
        ].join("\n")
    );
    const counts = {
        users: await prisma.user.count(),
        devices: await prisma.deviceToken.count(),
        appOrders: await prisma.appOrder.count(),
        loyalty: await prisma.loyaltyPoint.count(),
        wishlist: await prisma.wishlistItem.count(),
        pushHistory: await prisma.pushNotification.count(),
    };
    console.log("[seed] preview fixtures written", counts, "logins ->", out);
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
