import type { Response } from "express";

export const IS_PRODUCTION = process.env.NODE_ENV === "production";

/** Verbose / success logs — development only (avoids noisy + identifying logs in prod). */
export function devInfo(...args: unknown[]): void {
    if (!IS_PRODUCTION) {
        console.log(...args);
    }
}

/** Warnings: in production log a short tag only when extra context is an object with safe keys. */
export function safeWarn(tag: string, extra?: unknown): void {
    if (IS_PRODUCTION) {
        if (extra && typeof extra === "object" && !Array.isArray(extra)) {
            const o = extra as Record<string, unknown>;
            const safe = { ...o };
            delete safe.email;
            delete safe.password;
            console.warn(tag, JSON.stringify(safe).slice(0, 200));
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
