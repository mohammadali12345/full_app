import { Router, type Request, type Response } from "express";
import { randomUUID } from "node:crypto";
import { prisma } from "../lib/prisma";
import { compare, hash } from "../lib/hash";
import { sign } from "../lib/jwt";
import { sf } from "../lib/shopify";

const r = Router();

// ---------- Helpers ----------
const exp30d = () => new Date(Date.now() + 30 * 24 * 3600 * 1000);
// Loyalty bonuses removed: points are awarded only on purchases via webhooks

// Shape of Shopify GraphQL result for /shopify/login
type GetCustomer = {
    customer: {
        id: string;
        email: string;
        firstName?: string | null;
        lastName?: string | null;
    } | null;
};

// Utility: return a user without sensitive fields
const selectUserSafe = {
    id: true,
    email: true,
    name: true,
    role: true,
    shopifyCustomer: true,
    createdAt: true,
    updatedAt: true,
} as const;

// ---------- (A) Email/password signup ----------
r.post("/signup", async (req: Request, res: Response) => {
    try {
        const rawEmail = (req.body?.email ?? "").trim();
        const email = rawEmail.toLowerCase();
        const password = (req.body?.password ?? "") as string;
        const name = (req.body?.name ?? null) as string | null;

        if (!email) return res.status(400).json({ error: "Email required" });

        const exists = await prisma.user.findUnique({ where: { email } });
        if (exists) return res.status(409).json({ error: "Email in use" });

        const passwordHash = password ? await hash(password) : null;

        const user = await prisma.user.create({
            data: { email, name, passwordHash },
        });

        const session = await prisma.session.create({
            data: { userId: user.id, jwtId: randomUUID(), expiresAt: exp30d() },
        });

        // No signup bonus; loyalty is purchase-only

        const userSafe = await prisma.user.findUnique({
            where: { id: user.id },
            select: selectUserSafe,
        });

        return res.json({ token: sign(user.id, session.jwtId), user: userSafe });
    } catch (err) {
        console.error("[/auth/signup] error:", err);
        return res.status(500).json({ error: "Signup failed" });
    }
});

// ---------- (B) Email/password login ----------
r.post("/login", async (req: Request, res: Response) => {
    try {
        const rawEmail = (req.body?.email ?? "").trim();
        const email = rawEmail.toLowerCase();
        const password = (req.body?.password ?? "") as string;

        if (!email || !password) {
            return res.status(400).json({ error: "Email and password required" });
        }

        const user = await prisma.user.findUnique({ where: { email } });
        if (!user || !user.passwordHash) {
            // likely: user was created via Shopify SSO or wrong DB / missing seed
            return res.status(401).json({ error: "Invalid credentials" });
        }

        const ok = await compare(password, user.passwordHash);
        if (!ok) return res.status(401).json({ error: "Invalid credentials" });

        const session = await prisma.session.create({
            data: { userId: user.id, jwtId: randomUUID(), expiresAt: exp30d() },
        });

        const userSafe = await prisma.user.findUnique({
            where: { id: user.id },
            select: selectUserSafe,
        });

        // No daily login bonus; loyalty is purchase-only

        return res.json({ token: sign(user.id, session.jwtId), user: userSafe });
    } catch (err) {
        console.error("[/auth/login] error:", err);
        return res.status(500).json({ error: "Login failed" });
    }
});

// ---------- (C) Shopify login via customerAccessToken ----------
r.post("/shopify/login", async (req: Request, res: Response) => {
    try {
        const customerAccessToken = (req.body?.customerAccessToken ?? "") as string;
        if (!customerAccessToken) {
            return res.status(400).json({ error: "Missing token" });
        }

        let data: GetCustomer;
        try {
            data = await sf<GetCustomer>(
                `query GetCustomer($token: String!) {
            customer(customerAccessToken: $token) {
                id
                email
                firstName
                lastName
            }
            }`,
                { token: customerAccessToken }
            );
        } catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            return res.status(401).json({ error: "Shopify auth failed", detail: msg });
        }

        const c = data.customer;
        if (!c?.email) return res.status(401).json({ error: "Invalid token" });

        const shopifyId = c.id; // gid://shopify/Customer/123...
        const fullName =
            [c.firstName, c.lastName].filter(Boolean).join(" ") || null;
        const normalizedEmail = c.email.trim().toLowerCase();

        let user =
            (await prisma.user.findFirst({
                where: {
                    OR: [{ email: normalizedEmail }, { shopifyCustomer: shopifyId }],
                },
            })) ?? null;

        if (!user) {
            user = await prisma.user.create({
                data: { email: normalizedEmail, name: fullName, shopifyCustomer: shopifyId },
            });
        } else if (!user.shopifyCustomer) {
            user = await prisma.user.update({
                where: { id: user.id },
                data: { shopifyCustomer: shopifyId },
            });
        }

        const session = await prisma.session.create({
            data: { userId: user.id, jwtId: randomUUID(), expiresAt: exp30d() },
        });

        const userSafe = await prisma.user.findUnique({
            where: { id: user.id },
            select: selectUserSafe,
        });

        // No daily login bonus; loyalty is purchase-only

        return res.json({ token: sign(user.id, session.jwtId), user: userSafe });
    } catch (err) {
        console.error("[/auth/shopify/login] error:", err);
        return res.status(500).json({ error: "Shopify login failed" });
    }
});

export default r;
