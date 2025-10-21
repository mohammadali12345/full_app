"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
// src/routes/loyalty.ts
const express_1 = require("express");
const prisma_1 = require("../lib/prisma");
const auth_1 = require("../middleware/auth");
const adminOnly_1 = require("../middleware/adminOnly");
const r = (0, express_1.Router)();
// current user's balance
r.get("/balance", auth_1.auth, async (req, res) => {
    const uid = req.userId;
    const agg = await prisma_1.prisma.loyaltyPoint.aggregate({
        where: { userId: uid },
        _sum: { delta: true },
    });
    res.json({ balance: agg._sum.delta ?? 0 });
});
// add points (admin or system)
r.post("/add", auth_1.auth, adminOnly_1.adminOnly, async (req, res) => {
    const { userId, delta, reason, meta } = req.body;
    if (!userId || typeof delta !== "number" || !reason) {
        return res.status(400).json({ error: "userId, delta, reason required" });
    }
    const entry = await prisma_1.prisma.loyaltyPoint.create({
        data: { userId, delta, reason, meta: meta },
    });
    res.json(entry);
});
// redeem points (current user)
r.post("/redeem", auth_1.auth, async (req, res) => {
    const uid = req.userId;
    const { amount } = req.body;
    if (!amount || amount <= 0)
        return res.status(400).json({ error: "amount > 0 required" });
    const agg = await prisma_1.prisma.loyaltyPoint.aggregate({
        where: { userId: uid },
        _sum: { delta: true },
    });
    const bal = agg._sum.delta ?? 0;
    if (bal < amount)
        return res.status(400).json({ error: "Insufficient points" });
    const entry = await prisma_1.prisma.loyaltyPoint.create({
        data: { userId: uid, delta: -amount, reason: "redeem" },
    });
    res.json({ redeemed: amount, entry });
});
exports.default = r;
//# sourceMappingURL=loyalty.js.map