"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.auth = auth;
// src/middleware/auth.ts
const jwt_1 = require("../lib/jwt");
const prisma_1 = require("../lib/prisma");
async function auth(req, res, next) {
    const hdr = req.headers.authorization;
    if (!hdr?.startsWith('Bearer '))
        return res.status(401).json({ error: 'Auth required' });
    try {
        const token = hdr.slice(7);
        const { sub, jti } = (0, jwt_1.verify)(token);
        const session = await prisma_1.prisma.session.findUnique({ where: { jwtId: jti } });
        if (!session || session.userId !== sub)
            return res.status(401).json({ error: 'Invalid session' });
        req.userId = sub; // definite string assigned
        next();
    }
    catch {
        res.status(401).json({ error: 'Invalid token' });
    }
}
//# sourceMappingURL=auth.js.map