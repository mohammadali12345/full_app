"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const node_crypto_1 = require("node:crypto");
const prisma_1 = require("../lib/prisma");
const hash_1 = require("../lib/hash");
const jwt_1 = require("../lib/jwt");
const shopify_1 = require("../lib/shopify");
const authRateLimit_1 = require("../middleware/authRateLimit");
const runtimeGuard_1 = require("../lib/runtimeGuard");
const validateBody_1 = require("../middleware/validateBody");
const bodies_1 = require("../validation/bodies");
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
    pushNotificationsEnabled: true,
    createdAt: true,
    updatedAt: true,
};
const SHOPIFY_DOMAIN = process.env.SHOPIFY_STORE_DOMAIN;
const SHOPIFY_API_VERSION = process.env.SHOPIFY_API_VERSION || "2023-10";
const SHOPIFY_ADMIN_TOKEN = process.env.SHOPIFY_ADMIN_TOKEN || "";
async function createShopifyCustomer(email, password, fullName) {
    if (!SHOPIFY_ADMIN_TOKEN) {
        (0, runtimeGuard_1.safeError)("[createShopifyCustomer] missing SHOPIFY_ADMIN_TOKEN");
        throw new Error("Missing SHOPIFY_ADMIN_TOKEN");
    }
    if (!SHOPIFY_DOMAIN) {
        (0, runtimeGuard_1.safeError)("[createShopifyCustomer] missing SHOPIFY_STORE_DOMAIN");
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
    let json = null;
    try {
        json = text ? JSON.parse(text) : null;
    }
    catch {
        json = text;
    }
    if (!response.ok) {
        if (response.status === 422) {
            (0, runtimeGuard_1.safeError)("[createShopifyCustomer] customer exists (422)");
            throw Object.assign(new Error("Customer already exists"), { status: 409, detail: json });
        }
        const message = typeof json === "object" && json?.errors
            ? JSON.stringify(json.errors)
            : text || "Failed to create Shopify customer";
        (0, runtimeGuard_1.safeError)("[createShopifyCustomer] Shopify API error", new Error(`status ${response.status}`));
        throw Object.assign(new Error(message), { status: response.status, detail: json });
    }
    const customerId = json?.customer?.id;
    if (!customerId) {
        (0, runtimeGuard_1.safeError)("[createShopifyCustomer] success response missing customer id");
        throw new Error("Shopify customer creation succeeded without id");
    }
    const gid = `gid://shopify/Customer/${customerId}`;
    (0, runtimeGuard_1.devInfo)("[createShopifyCustomer] ok");
    // REST Admin returns numeric ID; convert to GraphQL gid for consistency
    return gid;
}
async function getCustomerFromAccessToken(customerAccessToken) {
    const query = `query GetCustomer($token: String!) {
        customer(customerAccessToken: $token) {
            id
            email
            firstName
            lastName
        }
    }`;
    const data = await (0, shopify_1.sf)(query, { token: customerAccessToken });
    const customer = data?.customer;
    if (!customer?.email) {
        throw new Error("Invalid customer token");
    }
    return customer;
}
r.post("/logout", async (req, res) => {
    const hdr = req.headers.authorization;
    if (hdr?.startsWith("Bearer ")) {
        try {
            const token = hdr.slice(7);
            const { sub, jti } = (0, jwt_1.verify)(token);
            await prisma_1.prisma.session.deleteMany({
                where: { jwtId: jti, userId: sub },
            });
        }
        catch {
            /* Expired/malformed JWT or session already gone — still 204 for client */
        }
    }
    res.status(204).send();
});
// ---------- (A) Email/password signup ----------
r.post("/signup", authRateLimit_1.rateLimitAuthSignup, (0, validateBody_1.validateBody)(bodies_1.authSignupBody), async (req, res) => {
    try {
        const { email, password, name } = req.body;
        const nameNorm = name ?? null;
        const exists = await prisma_1.prisma.user.findUnique({ where: { email } });
        if (exists)
            return res.status(409).json({ error: "Email in use" });
        let shopifyCustomerId = null;
        try {
            shopifyCustomerId = await createShopifyCustomer(email, password, nameNorm);
            (0, runtimeGuard_1.devInfo)("[/auth/signup] Shopify customer ok");
        }
        catch (err) {
            const status = err?.status ?? 500;
            (0, runtimeGuard_1.safeError)("[/auth/signup] Shopify customer failed", new Error(`status ${status}`));
            if (status === 409) {
                return (0, runtimeGuard_1.clientJson)(res, 409, { error: "A Shopify customer already exists for this email." }, { detail: err?.detail });
            }
            return (0, runtimeGuard_1.clientJson)(res, status, { error: "Shopify customer creation failed" }, { message: err?.message || "Unknown error", detail: err?.detail });
        }
        const user = await prisma_1.prisma.user.create({
            data: {
                email,
                name: nameNorm,
                passwordHash: await (0, hash_1.hash)(password),
                shopifyCustomer: shopifyCustomerId,
            },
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
        (0, runtimeGuard_1.safeError)("[/auth/signup] failed", err);
        return res.status(500).json({ error: "Signup failed" });
    }
});
// ---------- (B) Email/password login ----------
r.post("/login", authRateLimit_1.rateLimitAuthLogin, (0, validateBody_1.validateBody)(bodies_1.authLoginBody), async (req, res) => {
    try {
        const { email, password } = req.body;
        // Check if user exists in database first (for admin users who might not be in Shopify)
        let existingUser;
        try {
            existingUser = await prisma_1.prisma.user.findUnique({
                where: { email },
            });
        }
        catch (dbError) {
            (0, runtimeGuard_1.safeError)("[/auth/login] db lookup failed", dbError);
            return res.status(500).json({ error: "Database error" });
        }
        // If user exists in database with passwordHash, validate against database password first
        // This handles cases where user exists in app but not in Shopify
        if (existingUser && existingUser.passwordHash) {
            let isValidPassword = false;
            try {
                isValidPassword = await (0, hash_1.compare)(password, existingUser.passwordHash);
            }
            catch (_hashError) {
                // If password comparison fails due to error, try Shopify validation
                (0, runtimeGuard_1.safeWarn)("[/auth/login] password compare error; trying Shopify");
            }
            if (isValidPassword) {
                // Create session
                let session;
                try {
                    session = await prisma_1.prisma.session.create({
                        data: { userId: existingUser.id, jwtId: (0, node_crypto_1.randomUUID)(), expiresAt: exp30d() },
                    });
                }
                catch (sessionError) {
                    (0, runtimeGuard_1.safeError)("[/auth/login] session create failed", sessionError);
                    return (0, runtimeGuard_1.clientJson)(res, 500, { error: "Failed to create session" }, { detail: sessionError?.message });
                }
                let userSafe;
                try {
                    userSafe = await prisma_1.prisma.user.findUnique({
                        where: { id: existingUser.id },
                        select: selectUserSafe,
                    });
                }
                catch (userError) {
                    (0, runtimeGuard_1.safeError)("[/auth/login] user load failed", userError);
                    return (0, runtimeGuard_1.clientJson)(res, 500, { error: "Failed to fetch user data" }, { detail: userError?.message });
                }
                if (!userSafe) {
                    (0, runtimeGuard_1.safeError)("[/auth/login] user missing after session");
                    return res.status(500).json({ error: "User data error" });
                }
                try {
                    const token = (0, jwt_1.sign)(existingUser.id, session.jwtId);
                    (0, runtimeGuard_1.devInfo)("[/auth/login] ok (db password)");
                    return res.json({ token, user: userSafe });
                }
                catch (signError) {
                    (0, runtimeGuard_1.safeError)("[/auth/login] jwt sign failed", signError);
                    return (0, runtimeGuard_1.clientJson)(res, 500, { error: "Failed to generate token" }, { detail: signError?.message });
                }
            }
            else {
                // Password doesn't match in database, continue to Shopify validation
            }
        }
        else if (existingUser && !existingUser.passwordHash) {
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
            tokenResponse = await (0, shopify_1.sf)(tokenMutation, {
                input: { email, password },
            });
        }
        catch (_sfError) {
            (0, runtimeGuard_1.safeError)("[/auth/login] Shopify token request failed", _sfError);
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
            const message = tokenErrors.map((e) => e.message).join("; ") || "Invalid credentials";
            return (0, runtimeGuard_1.clientJson)(res, 401, { error: runtimeGuard_1.IS_PRODUCTION ? "Invalid credentials" : message }, runtimeGuard_1.IS_PRODUCTION ? undefined : { messages: tokenErrors });
        }
        let customer;
        try {
            customer = await getCustomerFromAccessToken(customerAccessToken);
        }
        catch (_err) {
            (0, runtimeGuard_1.safeError)("[/auth/login] Shopify customer load failed", _err);
            return res.status(401).json({ error: "Invalid credentials" });
        }
        const shopifyId = customer?.id ?? null;
        const normalizedEmail = customer?.email?.trim().toLowerCase() || email;
        const fullName = [customer?.firstName, customer?.lastName].filter(Boolean).join(" ") || null;
        let user;
        try {
            user = (await prisma_1.prisma.user.findFirst({
                where: {
                    OR: [
                        { email: normalizedEmail },
                        shopifyId ? { shopifyCustomer: shopifyId } : undefined,
                    ].filter(Boolean),
                },
            })) ?? null;
        }
        catch (dbError) {
            (0, runtimeGuard_1.safeError)("[/auth/login] db lookup failed (post-Shopify)", dbError);
            return (0, runtimeGuard_1.clientJson)(res, 500, { error: "Database error" }, { detail: dbError?.message });
        }
        if (!user) {
            try {
                user = await prisma_1.prisma.user.create({
                    data: {
                        email: normalizedEmail,
                        name: fullName,
                        shopifyCustomer: shopifyId,
                        passwordHash: await (0, hash_1.hash)(password),
                    },
                });
            }
            catch (createError) {
                (0, runtimeGuard_1.safeError)("[/auth/login] user create failed", createError);
                return (0, runtimeGuard_1.clientJson)(res, 500, { error: "Failed to create user" }, { detail: createError?.message });
            }
        }
        else {
            try {
                user = await prisma_1.prisma.user.update({
                    where: { id: user.id },
                    data: {
                        name: fullName ?? user.name,
                        shopifyCustomer: shopifyId ?? user.shopifyCustomer,
                        passwordHash: await (0, hash_1.hash)(password),
                    },
                });
            }
            catch (updateError) {
                (0, runtimeGuard_1.safeError)("[/auth/login] user update failed", updateError);
                return (0, runtimeGuard_1.clientJson)(res, 500, { error: "Failed to update user" }, { detail: updateError?.message });
            }
        }
        let session;
        try {
            session = await prisma_1.prisma.session.create({
                data: { userId: user.id, jwtId: (0, node_crypto_1.randomUUID)(), expiresAt: exp30d() },
            });
        }
        catch (sessionError) {
            (0, runtimeGuard_1.safeError)("[/auth/login] session create failed", sessionError);
            return (0, runtimeGuard_1.clientJson)(res, 500, { error: "Failed to create session" }, { detail: sessionError?.message });
        }
        let userSafe;
        try {
            userSafe = await prisma_1.prisma.user.findUnique({
                where: { id: user.id },
                select: selectUserSafe,
            });
        }
        catch (userError) {
            (0, runtimeGuard_1.safeError)("[/auth/login] user load failed", userError);
            return (0, runtimeGuard_1.clientJson)(res, 500, { error: "Failed to fetch user data" }, { detail: userError?.message });
        }
        if (!userSafe) {
            (0, runtimeGuard_1.safeError)("[/auth/login] user safe null");
            return res.status(500).json({ error: "User data not found" });
        }
        // No daily login bonus; loyalty is purchase-only
        try {
            const token = (0, jwt_1.sign)(user.id, session.jwtId);
            (0, runtimeGuard_1.devInfo)("[/auth/login] ok (Shopify)");
            return res.json({ token, user: userSafe });
        }
        catch (signError) {
            (0, runtimeGuard_1.safeError)("[/auth/login] jwt sign failed", signError);
            return (0, runtimeGuard_1.clientJson)(res, 500, { error: "Failed to generate token" }, { detail: signError?.message });
        }
    }
    catch (_err) {
        (0, runtimeGuard_1.safeError)("[/auth/login] failed", _err);
        return res.status(500).json({ error: "Login failed" });
    }
});
// ---------- (C) Shopify login via customerAccessToken ----------
r.post("/shopify/login", authRateLimit_1.rateLimitAuthShopifyLogin, (0, validateBody_1.validateBody)(bodies_1.authShopifyLoginBody), async (req, res) => {
    try {
        const { customerAccessToken } = req.body;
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
            (0, runtimeGuard_1.safeError)("[/auth/shopify/login] storefront customer query failed", e);
            return (0, runtimeGuard_1.clientJson)(res, 401, { error: "Shopify auth failed" }, { detail: e instanceof Error ? e.message : String(e) });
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
    catch (_err) {
        (0, runtimeGuard_1.safeError)("[/auth/shopify/login] failed", _err);
        return res.status(500).json({ error: "Shopify login failed" });
    }
});
exports.default = r;
//# sourceMappingURL=auth.js.map