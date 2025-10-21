"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.adminOnly = adminOnly;
const prisma_1 = require("../lib/prisma");
async function adminOnly(req, res, next) {
    const uid = req.userId;
    if (!uid)
        return res.status(401).json({ error: "Auth required" });
    const u = await prisma_1.prisma.user.findUnique({ where: { id: uid } });
    if (!u || u.role !== "ADMIN")
        return res.status(403).json({ error: "Forbidden" });
    next();
}
//# sourceMappingURL=adminOnly.js.map