"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
// src/routes/loyalty.ts
const express_1 = require("express");
const prisma_1 = require("../lib/prisma");
const auth_1 = require("../middleware/auth");
const adminOnly_1 = require("../middleware/adminOnly");
const r = (0, express_1.Router)();
// Helper to determine tier based on balance
function getTier(balance) {
    if (balance >= 1000)
        return { name: "Glow Expert", minPoints: 1000 };
    if (balance >= 501)
        return { name: "Glow Pro", minPoints: 501 };
    if (balance >= 101)
        return { name: "Glow Up", minPoints: 101 };
    if (balance >= 0)
        return { name: "Glow Ready", minPoints: 0 };
    return null;
}
// current user's balance
r.get("/balance", auth_1.auth, async (req, res) => {
    const uid = req.userId;
    const [user, agg] = await Promise.all([
        prisma_1.prisma.user.findUnique({ where: { id: uid }, select: { id: true, shopifyCustomer: true } }),
        prisma_1.prisma.loyaltyPoint.aggregate({
            where: { userId: uid },
            _sum: { delta: true },
        }),
    ]);
    const balance = agg._sum.delta ?? 0;
    const tier = getTier(balance);
    // Get the most recent loyalty point update time
    const lastUpdate = await prisma_1.prisma.loyaltyPoint.findFirst({
        where: { userId: uid },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true },
    });
    res.json({
        customerId: user?.shopifyCustomer || user?.id || uid,
        balance,
        tier,
        updatedAt: lastUpdate?.createdAt.toISOString() || new Date().toISOString(),
    });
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
// ledger with pagination
r.get("/ledger", auth_1.auth, async (req, res) => {
    const uid = req.userId;
    const cursor = req.query.cursor;
    const limit = Math.min(parseInt(req.query.limit) || 20, 50);
    // Get total balance first
    const agg = await prisma_1.prisma.loyaltyPoint.aggregate({
        where: { userId: uid },
        _sum: { delta: true },
    });
    const totalBalance = agg._sum.delta ?? 0;
    // Get all points ordered by createdAt desc (newest first for display)
    const allPoints = await prisma_1.prisma.loyaltyPoint.findMany({
        where: { userId: uid },
        orderBy: { createdAt: "desc" },
        select: { id: true, delta: true, reason: true, meta: true, createdAt: true },
    });
    // Calculate balanceAfter: work backwards from total balance
    // Since we're showing newest first, balanceAfter = balance at that point in time
    let currentBalance = totalBalance;
    const ledgerItems = allPoints.map((point) => {
        const balanceAfter = currentBalance;
        currentBalance -= point.delta; // Move backwards in time
        return {
            id: point.id,
            delta: point.delta,
            reason: point.reason,
            referenceId: point.meta?.orderId || point.meta?.referenceId || null,
            balanceAfter,
            createdAt: point.createdAt.toISOString(),
        };
    });
    // Apply cursor-based pagination
    let startIndex = 0;
    if (cursor) {
        const cursorIndex = ledgerItems.findIndex((item) => item.createdAt === cursor);
        startIndex = cursorIndex >= 0 ? cursorIndex + 1 : 0;
    }
    const paginatedItems = ledgerItems.slice(startIndex, startIndex + limit);
    const nextCursor = startIndex + limit < ledgerItems.length
        ? paginatedItems[paginatedItems.length - 1]?.createdAt
        : null;
    res.json({
        items: paginatedItems,
        nextCursor,
    });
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