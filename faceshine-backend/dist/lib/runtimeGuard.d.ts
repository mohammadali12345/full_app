import type { Response } from "express";
export declare const IS_PRODUCTION: boolean;
/** Always-on production operational logs (concise + scrubbed). */
export declare function opInfo(tag: string, extra?: unknown): void;
/** Verbose debug logs — enabled only when BACKEND_DEBUG_LOGS=1. */
export declare function devInfo(...args: unknown[]): void;
/** Warnings: in production log a short tag only when extra context is an object with safe keys. */
export declare function safeWarn(tag: string, extra?: unknown): void;
/** Errors: production logs message only (no stack object dump to stdout). */
export declare function safeError(tag: string, err?: unknown): void;
/**
 * JSON to client: in production send only `publicBody`.
 * In development, merge `devExtras` (e.g. upstream detail) for debugging.
 */
export declare function clientJson<T extends Record<string, unknown>>(res: Response, status: number, publicBody: T, devExtras?: Record<string, unknown>): Response;
//# sourceMappingURL=runtimeGuard.d.ts.map