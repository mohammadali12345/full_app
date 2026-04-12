import type { Request, Response, NextFunction } from "express";

type Bucket = { count: number; expiresAt: number };

function clientIp(req: Request): string {
    const xf = req.headers["x-forwarded-for"];
    if (typeof xf === "string" && xf.trim()) {
        return xf.split(",")[0]?.trim() || "unknown";
    }
    if (Array.isArray(xf) && xf[0]) return xf[0].trim();
    return req.socket?.remoteAddress || req.ip || "unknown";
}

function createAuthIpLimiter(options: { windowMs: number; max: number; name: string }) {
    const buckets = new Map<string, Bucket>();

    return function authIpRateLimit(req: Request, res: Response, next: NextFunction) {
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

/** Login: 5 attempts / 15 minutes / IP (credential stuffing mitigation). */
export const rateLimitAuthLogin = createAuthIpLimiter({
    windowMs: 15 * 60 * 1000,
    max: 5,
    name: "auth-login",
});

/** Signup: 3 attempts / 15 minutes / IP. */
export const rateLimitAuthSignup = createAuthIpLimiter({
    windowMs: 15 * 60 * 1000,
    max: 3,
    name: "auth-signup",
});

/** Shopify token login: 10 attempts / 15 minutes / IP. */
export const rateLimitAuthShopifyLogin = createAuthIpLimiter({
    windowMs: 15 * 60 * 1000,
    max: 10,
    name: "auth-shopify-login",
});
