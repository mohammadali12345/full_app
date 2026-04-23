import type { Response } from "express";

export const IS_PRODUCTION = process.env.NODE_ENV === "production";
const DEBUG_LOGS_ENABLED = process.env.BACKEND_DEBUG_LOGS === "1";

const REDACT_KEYS = new Set([
    "email",
    "password",
    "token",
    "authorization",
    "secret",
    "webhook_secret",
    "accessToken",
    "refreshToken",
    "payload",
    "body",
]);

function sanitizeForLogs(extra?: unknown): unknown {
    if (!extra || typeof extra !== "object" || Array.isArray(extra)) return extra;
    const o = extra as Record<string, unknown>;
    const safe: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(o)) {
        safe[k] = REDACT_KEYS.has(k) ? "[REDACTED]" : v;
    }
    return safe;
}

/** Always-on production operational logs (concise + scrubbed). */
export function opInfo(tag: string, extra?: unknown): void {
    if (extra === undefined) {
        console.log(tag);
        return;
    }
    console.log(tag, sanitizeForLogs(extra));
}

/** Verbose debug logs — enabled only when BACKEND_DEBUG_LOGS=1. */
export function devInfo(...args: unknown[]): void {
    if (DEBUG_LOGS_ENABLED) {
        console.log(...args);
    }
}

/** Warnings: in production log a short tag only when extra context is an object with safe keys. */
export function safeWarn(tag: string, extra?: unknown): void {
    if (IS_PRODUCTION) {
        if (extra !== undefined) {
            console.warn(tag, JSON.stringify(sanitizeForLogs(extra)).slice(0, 200));
        } else {
            console.warn(tag);
        }
    } else {
        console.warn(tag, extra);
    }
}

/** Errors: production logs message only (no stack object dump to stdout). */
export function safeError(tag: string, err?: unknown): void {
    if (IS_PRODUCTION) {
        const m = err instanceof Error ? err.message : String(err ?? "");
        console.error(tag, m.slice(0, 400));
    } else {
        console.error(tag, err);
    }
}

/**
 * JSON to client: in production send only `publicBody`.
 * In development, merge `devExtras` (e.g. upstream detail) for debugging.
 */
export function clientJson<T extends Record<string, unknown>>(
    res: Response,
    status: number,
    publicBody: T,
    devExtras?: Record<string, unknown>
): Response {
    if (!IS_PRODUCTION && devExtras && Object.keys(devExtras).length > 0) {
        return res.status(status).json({ ...publicBody, ...devExtras });
    }
    return res.status(status).json(publicBody);
}
