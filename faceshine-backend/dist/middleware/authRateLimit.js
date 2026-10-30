"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.rateLimitAuthForgotPassword = exports.rateLimitAuthShopifyLogin = exports.rateLimitAuthSignup = exports.rateLimitAuthLogin = void 0;
const node_crypto_1 = require("node:crypto");
/**
 * Client IP after Express `trust proxy` (Render: set trust proxy to 1 in app.ts).
 * Do not trust raw X-Forwarded-For from clients without trust proxy.
 */
function clientIp(req) {
    return req.ip || req.socket?.remoteAddress || "unknown";
}
function hashEmail(email) {
    return (0, node_crypto_1.createHash)("sha256").update(email.trim().toLowerCase()).digest("hex").slice(0, 16);
}
function createEmailIpLimiter(options) {
    const buckets = new Map();
    return function emailIpRateLimit(req, res, next) {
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
function createIpLimiter(options) {
    const buckets = new Map();
    return function ipRateLimit(req, res, next) {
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
exports.rateLimitAuthLogin = createEmailIpLimiter({
    windowMs: WINDOW_MS,
    max: 12,
    name: "auth-login",
    emailFromBody: (req) => {
        const email = req.body?.email;
        return typeof email === "string" && email.trim() ? email : null;
    },
});
/** Signup: 10 attempts / 15 min / normalized email + IP (after body validation). */
exports.rateLimitAuthSignup = createEmailIpLimiter({
    windowMs: WINDOW_MS,
    max: 10,
    name: "auth-signup",
    emailFromBody: (req) => {
        const email = req.body?.email;
        return typeof email === "string" && email.trim() ? email : null;
    },
});
/** Shopify token login: 10 / 15 min / IP (no email in body). */
exports.rateLimitAuthShopifyLogin = createIpLimiter({
    windowMs: WINDOW_MS,
    max: 10,
    name: "auth-shopify-login",
});
/** Forgot password: 5 / 15 min / normalized email + IP (after body validation). */
exports.rateLimitAuthForgotPassword = createEmailIpLimiter({
    windowMs: WINDOW_MS,
    max: 5,
    name: "auth-forgot-password",
    emailFromBody: (req) => {
        const email = req.body?.email;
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
//# sourceMappingURL=authRateLimit.js.map