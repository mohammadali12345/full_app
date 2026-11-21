import type { ErrorRequestHandler } from "express";
import { safeError } from "../lib/runtimeGuard";

/**
 * Last-resort handler. Express 5 forwards errors thrown (or rejected) in any route here; the default
 * handler answered with an HTML page. This keeps the same status codes but always answers JSON
 * (`{ error }`), never with a stack trace or database detail, and logs the error once.
 */
export const jsonErrorHandler: ErrorRequestHandler = (err, req, res, next) => {
    if (res.headersSent) return next(err);
    const raw = Number((err as { status?: unknown; statusCode?: unknown })?.status ?? (err as { statusCode?: unknown })?.statusCode);
    const status = Number.isInteger(raw) && raw >= 400 && raw <= 599 ? raw : 500;
    if (status >= 500) safeError(`[http] unhandled error ${req.method} ${req.path}`, err);
    // 4xx from body parsing/CORS carry safe, user-facing messages (`expose`); 5xx never leak detail.
    const exposed = status < 500 && (err as { expose?: boolean })?.expose && typeof (err as Error)?.message === "string";
    res.status(status).json({ error: exposed ? (err as Error).message : status < 500 ? "Bad request" : "Internal server error" });
};
