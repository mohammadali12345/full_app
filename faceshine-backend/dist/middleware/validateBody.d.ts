import type { Request, Response, NextFunction } from "express";
import type { ZodType } from "zod";
/**
 * Parses `req.body` with the given Zod schema.
 * On failure: 400 with a generic message in production; flattened issues in development.
 */
export declare function validateBody<T extends ZodType>(schema: T): (req: Request, res: Response, next: NextFunction) => void;
//# sourceMappingURL=validateBody.d.ts.map