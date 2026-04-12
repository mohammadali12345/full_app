import type { Request, Response, NextFunction } from "express";
import type { ZodType } from "zod";
import { IS_PRODUCTION } from "../lib/runtimeGuard";

/**
 * Parses `req.body` with the given Zod schema.
 * On failure: 400 with a generic message in production; flattened issues in development.
 */
export function validateBody<T extends ZodType>(schema: T) {
    return (req: Request, res: Response, next: NextFunction): void => {
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) {
            if (IS_PRODUCTION) {
                res.status(400).json({ error: "Invalid request body" });
                return;
            }
            res.status(400).json({
                error: "Invalid request body",
                issues: parsed.error.flatten(),
            });
            return;
        }
        req.body = parsed.data as Request["body"];
        next();
    };
}
