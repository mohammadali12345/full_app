import { Router, type Request, type Response } from "express";
import { randomUUID } from "node:crypto";
import { prisma } from "../lib/prisma";
import { hash, compare } from "../lib/hash";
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
    pushNotificationsEnabled: true,
    createdAt: true,
    updatedAt: true,
} as const;

const SHOPIFY_DOMAIN = process.env.SHOPIFY_STORE_DOMAIN!;
const SHOPIFY_API_VERSION = process.env.SHOPIFY_API_VERSION || "2023-10";
const SHOPIFY_ADMIN_TOKEN = process.env.SHOPIFY_ADMIN_TOKEN || "";

async function createShopifyCustomer(email: string, password: string, fullName: string | null) {
    if (!SHOPIFY_ADMIN_TOKEN) {
        console.error("[createShopifyCustomer] missing SHOPIFY_ADMIN_TOKEN");
        throw new Error("Missing SHOPIFY_ADMIN_TOKEN");
    }

    if (!SHOPIFY_DOMAIN) {
        console.error("[createShopifyCustomer] missing SHOPIFY_STORE_DOMAIN");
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
            console.error("[createShopifyCustomer] customer exists (422)");
            throw Object.assign(new Error("Customer already exists"), { status: 409, detail: json });
        }
        const message = typeof json === "object" && json?.errors
            ? JSON.stringify(json.errors)
            : text || "Failed to create Shopify customer";
        console.error("[createShopifyCustomer] Shopify API error", { status: response.status });
        throw Object.assign(new Error(message), { status: response.status, detail: json });
    }

    const customerId = json?.customer?.id;
    if (!customerId) {
        console.error("[createShopifyCustomer] success response missing customer id");
        throw new Error("Shopify customer creation succeeded without id");
    }

    const gid = `gid://shopify/Customer/${customerId}`;
    console.log("[createShopifyCustomer] ok");

    // REST Admin returns numeric ID; convert to GraphQL gid for consistency
    return gid;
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

r.post("/logout", async (_req: Request, res: Response) => {
    // Client removes token; nothing to invalidate server-side yet
    res.status(204).send();
});

// ---------- (A) Email/password signup ----------
r.post("/signup", async (req: Request, res: Response) => {
    try {
        const rawEmail = (req.body?.email ?? "").trim();
        const email = rawEmail.toLowerCase();
        const password = (req.body?.password ?? "") as string;
        const name = (req.body?.name ?? null) as string | null;

        if (!email) return res.status(400).json({ error: "Email required" });
        if (!password) return res.status(400).json({ error: "Password required" });

        const exists = await prisma.user.findUnique({ where: { email } });
        if (exists) return res.status(409).json({ error: "Email in use" });

        let shopifyCustomerId: string | null = null;
        try {
            shopifyCustomerId = await createShopifyCustomer(email, password, name);
            console.log("[/auth/signup] Shopify customer ok");
        } catch (err: any) {
            const status = err?.status ?? 500;
            console.error("[/auth/signup] Shopify customer failed", { status });

            if (status === 409) {
                return res.status(409).json({
                    error: "A Shopify customer already exists for this email.",
                    detail: err?.detail
                });
            }

            // Return more detailed error for debugging
            return res.status(status).json({
                error: "Shopify customer creation failed",
                message: err?.message || "Unknown error",
                detail: err?.detail
            });
        }

        const user = await prisma.user.create({
            data: {
                email,
                name,
                passwordHash: await hash(password),
                shopifyCustomer: shopifyCustomerId,
            },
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
        console.error("[/auth/signup] failed");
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

        // Check if user exists in database first (for admin users who might not be in Shopify)
        let existingUser;
        try {
            existingUser = await prisma.user.findUnique({
                where: { email },
            });
        } catch (dbError) {
            console.error("[/auth/login] db lookup failed");
            return res.status(500).json({ error: "Database error" });
        }

        // If user exists in database with passwordHash, validate against database password first
        // This handles cases where user exists in app but not in Shopify
        if (existingUser && existingUser.passwordHash) {
            let isValidPassword = false;
            try {
                isValidPassword = await compare(password, existingUser.passwordHash);
            } catch (_hashError: unknown) {
                // If password comparison fails due to error, try Shopify validation
                console.warn("[/auth/login] password compare error; trying Shopify");
            }

            if (isValidPassword) {
                // Create session
                let session;
                try {
                    session = await prisma.session.create({
                        data: { userId: existingUser.id, jwtId: randomUUID(), expiresAt: exp30d() },
                    });
                } catch (sessionError: any) {
                    console.error("[/auth/login] session create failed");
                    return res.status(500).json({ error: "Failed to create session", detail: sessionError?.message });
                }

                let userSafe;
                try {
                    userSafe = await prisma.user.findUnique({
                        where: { id: existingUser.id },
                        select: selectUserSafe,
                    });
                } catch (userError: any) {
                    console.error("[/auth/login] user load failed");
                    return res.status(500).json({ error: "Failed to fetch user data", detail: userError?.message });
                }

                if (!userSafe) {
                    console.error("[/auth/login] user missing after session");
                    return res.status(500).json({ error: "User data error" });
                }

                try {
                    const token = sign(existingUser.id, session.jwtId);
                    console.log("[/auth/login] ok (db password)");
                    return res.json({ token, user: userSafe });
                } catch (signError: any) {
                    console.error("[/auth/login] jwt sign failed");
                    return res.status(500).json({ error: "Failed to generate token", detail: signError?.message });
                }
            } else {
                // Password doesn't match in database, continue to Shopify validation
            }
        } else if (existingUser && !existingUser.passwordHash) {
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
            console.error("[/auth/login] Shopify token request failed");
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
            return res.status(401).json({ error: message });
        }

        let customer: GetCustomer["customer"];
        try {
            customer = await getCustomerFromAccessToken(customerAccessToken);
        } catch (_err: unknown) {
            console.error("[/auth/login] Shopify customer load failed");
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
            console.error("[/auth/login] db lookup failed (post-Shopify)");
            return res.status(500).json({ error: "Database error", detail: dbError?.message });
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
                console.error("[/auth/login] user create failed");
                return res.status(500).json({ error: "Failed to create user", detail: createError?.message });
            }
        } else {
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
                console.error("[/auth/login] user update failed");
                return res.status(500).json({ error: "Failed to update user", detail: updateError?.message });
            }
        }

        let session;
        try {
            session = await prisma.session.create({
                data: { userId: user.id, jwtId: randomUUID(), expiresAt: exp30d() },
            });
        } catch (sessionError: any) {
            console.error("[/auth/login] session create failed");
            return res.status(500).json({ error: "Failed to create session", detail: sessionError?.message });
        }

        let userSafe;
        try {
            userSafe = await prisma.user.findUnique({
                where: { id: user.id },
                select: selectUserSafe,
            });
        } catch (userError: any) {
            console.error("[/auth/login] user load failed");
            return res.status(500).json({ error: "Failed to fetch user data", detail: userError?.message });
        }

        if (!userSafe) {
            console.error("[/auth/login] user safe null");
            return res.status(500).json({ error: "User data not found" });
        }

        // No daily login bonus; loyalty is purchase-only

        try {
            const token = sign(user.id, session.jwtId);
            console.log("[/auth/login] ok (Shopify)");
            return res.json({ token, user: userSafe });
        } catch (signError: any) {
            console.error("[/auth/login] jwt sign failed");
            return res.status(500).json({ error: "Failed to generate token", detail: signError?.message });
        }
    } catch (_err) {
        console.error("[/auth/login] failed");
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
    } catch (_err) {
        console.error("[/auth/shopify/login] failed");
        return res.status(500).json({ error: "Shopify login failed" });
    }
});

export default r;
