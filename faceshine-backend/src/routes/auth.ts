import { Router, type Request, type Response } from "express";
import { randomUUID } from "node:crypto";
import { prisma } from "../lib/prisma";
import { hash, compare } from "../lib/hash";
import { sign, verify } from "../lib/jwt";
import { sf } from "../lib/shopify";
import {
    rateLimitAuthLogin,
    rateLimitAuthSignup,
    rateLimitAuthShopifyLogin,
} from "../middleware/authRateLimit";
import { devInfo, safeError, safeWarn, clientJson, IS_PRODUCTION } from "../lib/runtimeGuard";
import { validateBody } from "../middleware/validateBody";
import { authLoginBody, authSignupBody, authShopifyLoginBody } from "../validation/bodies";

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
    pushNotificationsEnabled: true,
    createdAt: true,
    updatedAt: true,
} as const;

const SHOPIFY_DOMAIN = process.env.SHOPIFY_STORE_DOMAIN!;
const SHOPIFY_API_VERSION = process.env.SHOPIFY_API_VERSION || "2023-10";
const SHOPIFY_ADMIN_TOKEN = process.env.SHOPIFY_ADMIN_TOKEN || "";
const DELETED_ACCOUNT_BLOCK_MARKER = "__DELETED_ACCOUNT_BLOCKED__";

function isDeletedAccountBlockedUser(u: { name?: string | null } | null | undefined): boolean {
    return (u?.name ?? "") === DELETED_ACCOUNT_BLOCK_MARKER;
}

async function createShopifyCustomer(email: string, password: string, fullName: string | null) {
    if (!SHOPIFY_ADMIN_TOKEN) {
        safeError("[createShopifyCustomer] missing SHOPIFY_ADMIN_TOKEN");
        throw new Error("Missing SHOPIFY_ADMIN_TOKEN");
    }

    if (!SHOPIFY_DOMAIN) {
        safeError("[createShopifyCustomer] missing SHOPIFY_STORE_DOMAIN");
        throw new Error("Missing SHOPIFY_STORE_DOMAIN");
    }

    const [firstName, ...rest] = (fullName ?? "").trim().split(" ").filter(Boolean);
    const lastName = rest.join(" ") || null;

    const body = {
        customer: {
            email,
            first_name: firstName || null,
            last_name: lastName,
            password,
            password_confirmation: password,
            send_email_welcome: false,
        },
    };

    const url = `https://${SHOPIFY_DOMAIN}/admin/api/${SHOPIFY_API_VERSION}/customers.json`;

    const response = await fetch(url, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "X-Shopify-Access-Token": SHOPIFY_ADMIN_TOKEN,
        },
        body: JSON.stringify(body),
    });

    const text = await response.text();
    let json: any = null;
    try {
        json = text ? JSON.parse(text) : null;
    } catch {
        json = text;
    }

    if (!response.ok) {
        if (response.status === 422) {
            safeError("[createShopifyCustomer] customer exists (422)");
            throw Object.assign(new Error("Customer already exists"), { status: 409, detail: json });
        }
        const message = typeof json === "object" && json?.errors
            ? JSON.stringify(json.errors)
            : text || "Failed to create Shopify customer";
        safeError("[createShopifyCustomer] Shopify API error", new Error(`status ${response.status}`));
        throw Object.assign(new Error(message), { status: response.status, detail: json });
    }

    const customerId = json?.customer?.id;
    if (!customerId) {
        safeError("[createShopifyCustomer] success response missing customer id");
        throw new Error("Shopify customer creation succeeded without id");
    }

    const gid = `gid://shopify/Customer/${customerId}`;
    devInfo("[createShopifyCustomer] ok");

    // REST Admin returns numeric ID; convert to GraphQL gid for consistency
    return gid;
}

function shopifyCustomerGidToNumericId(gid: string): string | null {
    const m = /^gid:\/\/shopify\/Customer\/(\d+)$/.exec(gid.trim());
    return m?.[1] ?? null;
}

/** Best-effort delete of a Shopify customer created during this signup attempt only. */
async function deleteShopifyCustomerByGid(gid: string): Promise<void> {
    const numericId = shopifyCustomerGidToNumericId(gid);
    if (!numericId || !SHOPIFY_ADMIN_TOKEN || !SHOPIFY_DOMAIN) return;

    const url = `https://${SHOPIFY_DOMAIN}/admin/api/${SHOPIFY_API_VERSION}/customers/${numericId}.json`;
    try {
        const response = await fetch(url, {
            method: "DELETE",
            headers: { "X-Shopify-Access-Token": SHOPIFY_ADMIN_TOKEN },
        });
        if (!response.ok) {
            safeWarn("[deleteShopifyCustomerByGid] cleanup failed", { status: response.status });
        } else {
            devInfo("[deleteShopifyCustomerByGid] compensating delete ok");
        }
    } catch (err) {
        safeWarn("[deleteShopifyCustomerByGid] cleanup error", err);
    }
}

async function pruneExpiredSessionsForUser(userId: string): Promise<void> {
    await prisma.session.deleteMany({
        where: { userId, expiresAt: { lt: new Date() } },
    });
}

async function createSessionForUser(userId: string) {
    await pruneExpiredSessionsForUser(userId);
    return prisma.session.create({
        data: { userId, jwtId: randomUUID(), expiresAt: exp30d() },
    });
}

async function getCustomerFromAccessToken(customerAccessToken: string) {
    const query = `query GetCustomer($token: String!) {
        customer(customerAccessToken: $token) {
            id
            email
            firstName
            lastName
        }
    }`;

    const data = await sf<GetCustomer>(query, { token: customerAccessToken });
    const customer = data?.customer;
    if (!customer?.email) {
        throw new Error("Invalid customer token");
    }
    return customer;
}

r.post("/logout", async (req: Request, res: Response) => {
    const hdr = req.headers.authorization;
    if (hdr?.startsWith("Bearer ")) {
        try {
            const token = hdr.slice(7);
            const { sub, jti } = verify(token);
            await prisma.session.deleteMany({
                where: { jwtId: jti, userId: sub },
            });
        } catch {
            /* Expired/malformed JWT or session already gone — still 204 for client */
        }
    }
    res.status(204).send();
});

// ---------- (A) Email/password signup ----------
r.post("/signup", validateBody(authSignupBody), rateLimitAuthSignup, async (req: Request, res: Response) => {
    try {
        const { email, password, name } = req.body as {
            email: string;
            password: string;
            name?: string | null;
        };
        const nameNorm: string | null = name ?? null;

        const exists = await prisma.user.findUnique({ where: { email } });
        if (isDeletedAccountBlockedUser(exists)) {
            return res.status(403).json({ error: "Account deleted. Sign in is disabled for this account." });
        }
        if (exists) return res.status(409).json({ error: "Email in use" });

        let shopifyCustomerId: string | null = null;
        let createdNewShopifyCustomer = false;
        try {
            shopifyCustomerId = await createShopifyCustomer(email, password, nameNorm);
            createdNewShopifyCustomer = true;
            devInfo("[/auth/signup] Shopify customer ok");
        } catch (err: any) {
            const status = err?.status ?? 500;
            safeError("[/auth/signup] Shopify customer failed", new Error(`status ${status}`));

            if (status === 409) {
                return clientJson(
                    res,
                    409,
                    { error: "A Shopify customer already exists for this email." },
                    { detail: err?.detail }
                );
            }

            return clientJson(
                res,
                status,
                { error: "Shopify customer creation failed" },
                { message: err?.message || "Unknown error", detail: err?.detail }
            );
        }

        let user;
        try {
            user = await prisma.user.create({
                data: {
                    email,
                    name: nameNorm,
                    passwordHash: await hash(password),
                    shopifyCustomer: shopifyCustomerId,
                },
            });
        } catch (dbErr) {
            if (createdNewShopifyCustomer && shopifyCustomerId) {
                await deleteShopifyCustomerByGid(shopifyCustomerId);
            }
            safeError("[/auth/signup] db user create failed", dbErr);
            return res.status(500).json({ error: "Signup failed" });
        }

        const session = await createSessionForUser(user.id);

        // No signup bonus; loyalty is purchase-only

        const userSafe = await prisma.user.findUnique({
            where: { id: user.id },
            select: selectUserSafe,
        });

        return res.json({ token: sign(user.id, session.jwtId), user: userSafe });
    } catch (err) {
        safeError("[/auth/signup] failed", err);
        return res.status(500).json({ error: "Signup failed" });
    }
});

// ---------- (B) Email/password login ----------
r.post("/login", validateBody(authLoginBody), rateLimitAuthLogin, async (req: Request, res: Response) => {
    try {
        const { email, password } = req.body as { email: string; password: string };

        // Check if user exists in database first (for admin users who might not be in Shopify)
        let existingUser;
        try {
            existingUser = await prisma.user.findUnique({
                where: { email },
            });
        } catch (dbError) {
            safeError("[/auth/login] db lookup failed", dbError);
            return res.status(500).json({ error: "Database error" });
        }

        // If user exists in database with passwordHash, validate against database password first
        // This handles cases where user exists in app but not in Shopify
        if (existingUser && existingUser.passwordHash) {
            if (isDeletedAccountBlockedUser(existingUser)) {
                return res.status(403).json({ error: "Account deleted. Sign in is disabled for this account." });
            }
            let isValidPassword = false;
            try {
                isValidPassword = await compare(password, existingUser.passwordHash);
            } catch (_hashError: unknown) {
                // If password comparison fails due to error, try Shopify validation
                safeWarn("[/auth/login] password compare error; trying Shopify");
            }

            if (isValidPassword) {
                // Create session
                let session;
                try {
                    session = await createSessionForUser(existingUser.id);
                } catch (sessionError: any) {
                    safeError("[/auth/login] session create failed", sessionError);
                    return clientJson(
                        res,
                        500,
                        { error: "Failed to create session" },
                        { detail: sessionError?.message }
                    );
                }

                let userSafe;
                try {
                    userSafe = await prisma.user.findUnique({
                        where: { id: existingUser.id },
                        select: selectUserSafe,
                    });
                } catch (userError: any) {
                    safeError("[/auth/login] user load failed", userError);
                    return clientJson(
                        res,
                        500,
                        { error: "Failed to fetch user data" },
                        { detail: userError?.message }
                    );
                }

                if (!userSafe) {
                    safeError("[/auth/login] user missing after session");
                    return res.status(500).json({ error: "User data error" });
                }

                try {
                    const token = sign(existingUser.id, session.jwtId);
                    devInfo("[/auth/login] ok (db password)");
                    return res.json({ token, user: userSafe });
                } catch (signError: any) {
                    safeError("[/auth/login] jwt sign failed", signError);
                    return clientJson(
                        res,
                        500,
                        { error: "Failed to generate token" },
                        { detail: signError?.message }
                    );
                }
            } else {
                // Password doesn't match in database, continue to Shopify validation
            }
        } else if (existingUser && !existingUser.passwordHash) {
            if (isDeletedAccountBlockedUser(existingUser)) {
                return res.status(403).json({ error: "Account deleted. Sign in is disabled for this account." });
            }
            // User exists but no password hash, must validate with Shopify
        }

        // For regular users, validate with Shopify
        const tokenMutation = `mutation customerAccessTokenCreate($input: CustomerAccessTokenCreateInput!) {
            customerAccessTokenCreate(input: $input) {
                customerAccessToken { accessToken expiresAt }
                customerUserErrors { code field message }
            }
        }`;

        let tokenResponse;
        try {
            tokenResponse = await sf<{
                customerAccessTokenCreate?: {
                    customerAccessToken?: { accessToken: string; expiresAt: string | null } | null;
                    customerUserErrors?: Array<{ message: string }>;
                };
            }>(tokenMutation, {
                input: { email, password },
            });
        } catch (_sfError: unknown) {
            safeError("[/auth/login] Shopify token request failed", _sfError);
            // If user exists in DB but Shopify validation fails, return proper error
            if (existingUser) {
                return res.status(401).json({ error: "Invalid credentials" });
            }
            return res.status(401).json({ error: "Invalid credentials" });
        }

        const tokenData = tokenResponse?.customerAccessTokenCreate;
        const tokenErrors = tokenData?.customerUserErrors ?? [];
        const customerAccessToken = tokenData?.customerAccessToken?.accessToken;

        if (!customerAccessToken || tokenErrors.length) {
            const message =
                tokenErrors.map((e) => e.message).join("; ") || "Invalid credentials";
            return clientJson(
                res,
                401,
                { error: IS_PRODUCTION ? "Invalid credentials" : message },
                IS_PRODUCTION ? undefined : { messages: tokenErrors }
            );
        }

        let customer: GetCustomer["customer"];
        try {
            customer = await getCustomerFromAccessToken(customerAccessToken);
        } catch (_err: unknown) {
            safeError("[/auth/login] Shopify customer load failed", _err);
            return res.status(401).json({ error: "Invalid credentials" });
        }

        const shopifyId = customer?.id ?? null;
        const normalizedEmail = customer?.email?.trim().toLowerCase() || email;
        const fullName =
            [customer?.firstName, customer?.lastName].filter(Boolean).join(" ") || null;

        let user;
        try {
            user = (await prisma.user.findFirst({
                where: {
                    OR: [
                        { email: normalizedEmail },
                        shopifyId ? { shopifyCustomer: shopifyId } : undefined,
                    ].filter(Boolean) as any,
                },
            })) ?? null;
        } catch (dbError: any) {
            safeError("[/auth/login] db lookup failed (post-Shopify)", dbError);
            return clientJson(res, 500, { error: "Database error" }, { detail: dbError?.message });
        }

        if (!user) {
            try {
                user = await prisma.user.create({
                    data: {
                        email: normalizedEmail,
                        name: fullName,
                        shopifyCustomer: shopifyId,
                        passwordHash: await hash(password),
                    },
                });
            } catch (createError: any) {
                safeError("[/auth/login] user create failed", createError);
                return clientJson(res, 500, { error: "Failed to create user" }, { detail: createError?.message });
            }
        } else {
            if (isDeletedAccountBlockedUser(user)) {
                return res.status(403).json({ error: "Account deleted. Sign in is disabled for this account." });
            }
            try {
                user = await prisma.user.update({
                    where: { id: user.id },
                    data: {
                        name: fullName ?? user.name,
                        shopifyCustomer: shopifyId ?? user.shopifyCustomer,
                        passwordHash: await hash(password),
                    },
                });
            } catch (updateError: any) {
                safeError("[/auth/login] user update failed", updateError);
                return clientJson(res, 500, { error: "Failed to update user" }, { detail: updateError?.message });
            }
        }

        let session;
        try {
            session = await createSessionForUser(user.id);
        } catch (sessionError: any) {
            safeError("[/auth/login] session create failed", sessionError);
            return clientJson(res, 500, { error: "Failed to create session" }, { detail: sessionError?.message });
        }

        let userSafe;
        try {
            userSafe = await prisma.user.findUnique({
                where: { id: user.id },
                select: selectUserSafe,
            });
        } catch (userError: any) {
            safeError("[/auth/login] user load failed", userError);
            return clientJson(res, 500, { error: "Failed to fetch user data" }, { detail: userError?.message });
        }

        if (!userSafe) {
            safeError("[/auth/login] user safe null");
            return res.status(500).json({ error: "User data not found" });
        }

        // No daily login bonus; loyalty is purchase-only

        try {
            const token = sign(user.id, session.jwtId);
            devInfo("[/auth/login] ok (Shopify)");
            return res.json({ token, user: userSafe });
        } catch (signError: any) {
            safeError("[/auth/login] jwt sign failed", signError);
            return clientJson(res, 500, { error: "Failed to generate token" }, { detail: signError?.message });
        }
    } catch (_err) {
        safeError("[/auth/login] failed", _err);
        return res.status(500).json({ error: "Login failed" });
    }
});

// ---------- (C) Shopify login via customerAccessToken ----------
r.post("/shopify/login", rateLimitAuthShopifyLogin, validateBody(authShopifyLoginBody), async (req: Request, res: Response) => {
    try {
        const { customerAccessToken } = req.body as { customerAccessToken: string };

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
            safeError("[/auth/shopify/login] storefront customer query failed", e);
            return clientJson(
                res,
                401,
                { error: "Shopify auth failed" },
                { detail: e instanceof Error ? e.message : String(e) }
            );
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
        } else if (isDeletedAccountBlockedUser(user)) {
            return res.status(403).json({ error: "Account deleted. Sign in is disabled for this account." });
        } else if (!user.shopifyCustomer) {
            user = await prisma.user.update({
                where: { id: user.id },
                data: { shopifyCustomer: shopifyId },
            });
        }

        const session = await createSessionForUser(user.id);

        const userSafe = await prisma.user.findUnique({
            where: { id: user.id },
            select: selectUserSafe,
        });

        // No daily login bonus; loyalty is purchase-only

        return res.json({ token: sign(user.id, session.jwtId), user: userSafe });
    } catch (_err) {
        safeError("[/auth/shopify/login] failed", _err);
        return res.status(500).json({ error: "Shopify login failed" });
    }
});

export default r;
