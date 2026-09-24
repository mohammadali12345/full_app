import type { Request, Response, NextFunction } from "express";
import { createHash } from "node:crypto";

type Bucket = { count: number; expiresAt: number };

/**
 * Client IP after Express `trust proxy` (Render: set trust proxy to 1 in app.ts).
 * Do not trust raw X-Forwarded-For from clients without trust proxy.
 */
function clientIp(req: Request): string {
    return req.ip || req.socket?.remoteAddress || "unknown";
}

function hashEmail(email: string): string {
    return createHash("sha256").update(email.trim().toLowerCase()).digest("hex").slice(0, 16);
}

function createEmailIpLimiter(options: {
    windowMs: number;
    max: number;
    name: string;
    emailFromBody: (req: Request) => string | null;
}) {
    const buckets = new Map<string, Bucket>();

    return function emailIpRateLimit(req: Request, res: Response, next: NextFunction) {
        const email = options.emailFromBody(req);
        if (!email) {
            return next();
        }

        const ip = clientIp(req);
        const key = `${options.name}:${hashEmail(email)}:${ip}`;
        const now = Date.now();
        const bucket = buckets.get(key);

        if (!bucket || bucket.expiresAt <= now) {
            buckets.set(key, { count: 1, expiresAt: now + options.windowMs });
            return next();
        }

        if (bucket.count >= options.max) {
            const retryAfter = Math.ceil((bucket.expiresAt - now) / 1000);
            res.set("Retry-After", String(retryAfter));
            return res.status(429).json({
                error: "Too many attempts. Please wait before trying again.",
            });
        }

        bucket.count += 1;
        return next();
    };
}

function createIpLimiter(options: { windowMs: number; max: number; name: string }) {
    const buckets = new Map<string, Bucket>();

    return function ipRateLimit(req: Request, res: Response, next: NextFunction) {
        const ip = clientIp(req);
        const key = `${options.name}:${ip}`;
        const now = Date.now();
        const bucket = buckets.get(key);

        if (!bucket || bucket.expiresAt <= now) {
            buckets.set(key, { count: 1, expiresAt: now + options.windowMs });
            return next();
        }

        if (bucket.count >= options.max) {
            const retryAfter = Math.ceil((bucket.expiresAt - now) / 1000);
            res.set("Retry-After", String(retryAfter));
            return res.status(429).json({
                error: "Too many attempts. Please wait before trying again.",
            });
        }

        bucket.count += 1;
        return next();
    };
}

const WINDOW_MS = 15 * 60 * 1000;

/** Login: 12 attempts / 15 min / normalized email + IP (after body validation). */
export const rateLimitAuthLogin = createEmailIpLimiter({
    windowMs: WINDOW_MS,
    max: 12,
    name: "auth-login",
    emailFromBody: (req) => {
        const email = (req.body as { email?: string })?.email;
        return typeof email === "string" && email.trim() ? email : null;
    },
});

/** Signup: 10 attempts / 15 min / normalized email + IP (after body validation). */
export const rateLimitAuthSignup = createEmailIpLimiter({
    windowMs: WINDOW_MS,
    max: 10,
    name: "auth-signup",
    emailFromBody: (req) => {
        const email = (req.body as { email?: string })?.email;
        return typeof email === "string" && email.trim() ? email : null;
    },
});

/** Shopify token login: 10 / 15 min / IP (no email in body). */
export const rateLimitAuthShopifyLogin = createIpLimiter({
    windowMs: WINDOW_MS,
    max: 10,
    name: "auth-shopify-login",
});

/** Forgot password: 5 / 15 min / normalized email + IP (after body validation). */
export const rateLimitAuthForgotPassword = createEmailIpLimiter({
    windowMs: WINDOW_MS,
    max: 5,
    name: "auth-forgot-password",
    emailFromBody: (req) => {
        const email = (req.body as { email?: string })?.email;
        return typeof email === "string" && email.trim() ? email : null;
    },
});

/**
 * Rate limit configuration (documented):
 * - Signup: 10 req / 15 min / SHA256(email)+IP
 * - Login: 12 req / 15 min / SHA256(email)+IP
 * - Forgot password: 5 req / 15 min / SHA256(email)+IP
 * - Shopify login: 10 req / 15 min / IP
 * - IP from req.ip with trust proxy enabled (Render)
 */
