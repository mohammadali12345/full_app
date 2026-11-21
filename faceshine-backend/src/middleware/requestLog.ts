import type { RequestHandler } from "express";
import { opInfo } from "../lib/runtimeGuard";

const SLOW_MS = 3000;

/**
 * One log line for every failed (5xx) or slow (>= 3 s) request: method, path without the query string,
 * status and duration. Nothing from headers or bodies is logged. Gives Render's log search something to
 * alert on without adding a monitoring service.
 */
export const requestLog: RequestHandler = (req, res, next) => {
  const started = process.hrtime.bigint();
  res.on("finish", () => {
    const ms = Number((process.hrtime.bigint() - started) / 1_000_000n);
    if (res.statusCode >= 500 || ms >= SLOW_MS) {
      opInfo(res.statusCode >= 500 ? "[http] request_failed" : "[http] request_slow", {
        method: req.method,
        path: (req.originalUrl || req.url).split("?")[0],
        status: res.statusCode,
        ms,
      });
    }
  });
  next();
};
