"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const node_crypto_1 = require("node:crypto");
const prisma_1 = require("../lib/prisma");
const hash_1 = require("../lib/hash");
const jwt_1 = require("../lib/jwt");
const shopify_1 = require("../lib/shopify");
const r = (0, express_1.Router)();
// ---------- Helpers ----------
const exp30d = () => new Date(Date.now() + 30 * 24 * 3600 * 1000);
// Utility: return a user without sensitive fields
const selectUserSafe = {
    id: true,
    email: true,
    name: true,
    role: true,
    shopifyCustomer: true,
    createdAt: true,
    updatedAt: true,
};
// ---------- (A) Email/password signup ----------
r.post("/signup", async (req, res) => {
    try {
        const rawEmail = (req.body?.email ?? "").trim();
        const email = rawEmail.toLowerCase();
        const password = (req.body?.password ?? "");
        const name = (req.body?.name ?? null);
        if (!email)
            return res.status(400).json({ error: "Email required" });
        const exists = await prisma_1.prisma.user.findUnique({ where: { email } });
        if (exists)
            return res.status(409).json({ error: "Email in use" });
        const passwordHash = password ? await (0, hash_1.hash)(password) : null;
        const user = await prisma_1.prisma.user.create({
            data: { email, name, passwordHash },
        });
        const session = await prisma_1.prisma.session.create({
            data: { userId: user.id, jwtId: (0, node_crypto_1.randomUUID)(), expiresAt: exp30d() },
        });
        // No signup bonus; loyalty is purchase-only
        const userSafe = await prisma_1.prisma.user.findUnique({
            where: { id: user.id },
            select: selectUserSafe,
        });
        return res.json({ token: (0, jwt_1.sign)(user.id, session.jwtId), user: userSafe });
    }
    catch (err) {
        console.error("[/auth/signup] error:", err);
        return res.status(500).json({ error: "Signup failed" });
    }
});
// ---------- (B) Email/password login ----------
r.post("/login", async (req, res) => {
    try {
        const rawEmail = (req.body?.email ?? "").trim();
        const email = rawEmail.toLowerCase();
        const password = (req.body?.password ?? "");
        if (!email || !password) {
            return res.status(400).json({ error: "Email and password required" });
        }
        const user = await prisma_1.prisma.user.findUnique({ where: { email } });
        if (!user || !user.passwordHash) {
            // likely: user was created via Shopify SSO or wrong DB / missing seed
            return res.status(401).json({ error: "Invalid credentials" });
        }
        const ok = await (0, hash_1.compare)(password, user.passwordHash);
        if (!ok)
            return res.status(401).json({ error: "Invalid credentials" });
        const session = await prisma_1.prisma.session.create({
            data: { userId: user.id, jwtId: (0, node_crypto_1.randomUUID)(), expiresAt: exp30d() },
        });
        const userSafe = await prisma_1.prisma.user.findUnique({
            where: { id: user.id },
            select: selectUserSafe,
        });
        // No daily login bonus; loyalty is purchase-only
        return res.json({ token: (0, jwt_1.sign)(user.id, session.jwtId), user: userSafe });
    }
    catch (err) {
        console.error("[/auth/login] error:", err);
        return res.status(500).json({ error: "Login failed" });
    }
});
// ---------- (C) Shopify login via customerAccessToken ----------
r.post("/shopify/login", async (req, res) => {
    try {
        const customerAccessToken = (req.body?.customerAccessToken ?? "");
        if (!customerAccessToken) {
            return res.status(400).json({ error: "Missing token" });
        }
        let data;
        try {
            data = await (0, shopify_1.sf)(`query GetCustomer($token: String!) {
            customer(customerAccessToken: $token) {
                id
                email
                firstName
                lastName
            }
            }`, { token: customerAccessToken });
        }
        catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            return res.status(401).json({ error: "Shopify auth failed", detail: msg });
        }
        const c = data.customer;
        if (!c?.email)
            return res.status(401).json({ error: "Invalid token" });
        const shopifyId = c.id; // gid://shopify/Customer/123...
        const fullName = [c.firstName, c.lastName].filter(Boolean).join(" ") || null;
        const normalizedEmail = c.email.trim().toLowerCase();
        let user = (await prisma_1.prisma.user.findFirst({
            where: {
                OR: [{ email: normalizedEmail }, { shopifyCustomer: shopifyId }],
            },
        })) ?? null;
        if (!user) {
            user = await prisma_1.prisma.user.create({
                data: { email: normalizedEmail, name: fullName, shopifyCustomer: shopifyId },
            });
        }
        else if (!user.shopifyCustomer) {
            user = await prisma_1.prisma.user.update({
                where: { id: user.id },
                data: { shopifyCustomer: shopifyId },
            });
        }
        const session = await prisma_1.prisma.session.create({
            data: { userId: user.id, jwtId: (0, node_crypto_1.randomUUID)(), expiresAt: exp30d() },
        });
        const userSafe = await prisma_1.prisma.user.findUnique({
            where: { id: user.id },
            select: selectUserSafe,
        });
        // No daily login bonus; loyalty is purchase-only
        return res.json({ token: (0, jwt_1.sign)(user.id, session.jwtId), user: userSafe });
    }
    catch (err) {
        console.error("[/auth/shopify/login] error:", err);
        return res.status(500).json({ error: "Shopify login failed" });
    }
});
exports.default = r;
//# sourceMappingURL=auth.js.map