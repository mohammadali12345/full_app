"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.rateLimit = rateLimit;
const WINDOW_MS = 60_000; // 1 minute
const MAX_REQUESTS = 120;
const buckets = new Map();
function getKey(req) {
    if (req.userId)
        return `user:${req.userId}`;
    return `ip:${req.ip || req.socket?.remoteAddress || "unknown"}`;
}
function rateLimit(req, res, next) {
    const now = Date.now();
    const key = getKey(req);
    const bucket = buckets.get(key);
    if (!bucket || bucket.expiresAt <= now) {
        buckets.set(key, { count: 1, expiresAt: now + WINDOW_MS });
        return next();
    }
    if (bucket.count >= MAX_REQUESTS) {
        const retryAfter = Math.ceil((bucket.expiresAt - now) / 1000);
        res.set("Retry-After", retryAfter.toString());
        return res
            .status(429)
            .json({ error: "Too many requests. Please slow down." });
    }
    bucket.count += 1;
    return next();
}
//# sourceMappingURL=rateLimit.js.map