"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateBody = validateBody;
const runtimeGuard_1 = require("../lib/runtimeGuard");
/**
 * Parses `req.body` with the given Zod schema.
 * On failure: 400 with a generic message in production; flattened issues in development.
 */
function validateBody(schema) {
    return (req, res, next) => {
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) {
            if (runtimeGuard_1.IS_PRODUCTION) {
                res.status(400).json({ error: "Invalid request body" });
                return;
            }
            res.status(400).json({
                error: "Invalid request body",
                issues: parsed.error.flatten(),
            });
            return;
        }
        req.body = parsed.data;
        next();
    };
}
//# sourceMappingURL=validateBody.js.map