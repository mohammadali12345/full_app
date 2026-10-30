"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.auth = auth;
exports.optionalAuth = optionalAuth;
// src/middleware/auth.ts
const jwt_1 = require("../lib/jwt");
const prisma_1 = require("../lib/prisma");
async function loadValidSession(jti, sub) {
    const session = await prisma_1.prisma.session.findUnique({ where: { jwtId: jti } });
    if (!session || session.userId !== sub)
        return null;
    if (session.expiresAt <= new Date()) {
        await prisma_1.prisma.session.deleteMany({ where: { jwtId: jti } }).catch(() => undefined);
        return null;
    }
    return session;
}
async function auth(req, res, next) {
    const hdr = req.headers.authorization;
    if (!hdr?.startsWith('Bearer '))
        return res.status(401).json({ error: 'Auth required' });
    try {
        const token = hdr.slice(7);
        const { sub, jti } = (0, jwt_1.verify)(token);
        const session = await loadValidSession(jti, sub);
        if (!session)
            return res.status(401).json({ error: 'Invalid session' });
        req.userId = sub;
        next();
    }
    catch {
        res.status(401).json({ error: 'Invalid token' });
    }
}
async function optionalAuth(req, res, next) {
    const hdr = req.headers.authorization;
    if (!hdr?.startsWith('Bearer ')) {
        delete req.userId;
        return next();
    }
    try {
        const token = hdr.slice(7);
        const { sub, jti } = (0, jwt_1.verify)(token);
        const session = await loadValidSession(jti, sub);
        if (session) {
            req.userId = sub;
        }
        else {
            delete req.userId;
        }
        next();
    }
    catch {
        delete req.userId;
        next();
    }
}
//# sourceMappingURL=auth.js.map