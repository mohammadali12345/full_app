"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.optionalAuth = optionalAuth;
const jwt_1 = require("../lib/jwt");
const prisma_1 = require("../lib/prisma");
async function optionalAuth(req, _res, next) {
    const hdr = req.headers.authorization;
    if (!hdr?.startsWith("Bearer ")) {
        return next();
    }
    try {
        const token = hdr.slice(7);
        const { sub, jti } = (0, jwt_1.verify)(token);
        const session = await prisma_1.prisma.session.findUnique({
            where: { jwtId: jti },
        });
        if (!session || session.userId !== sub) {
            return next();
        }
        req.userId = sub;
    }
    catch {
        // Ignore invalid tokens for optional auth paths
    }
    return next();
}
//# sourceMappingURL=optionalAuth.js.map