// src/routes/loyalty.ts
import { Router } from "express";
import { prisma } from "../lib/prisma";
import { auth } from "../middleware/auth";
import { adminOnly } from "../middleware/adminOnly";
import { validateBody } from "../middleware/validateBody";
import { opInfo } from "../lib/runtimeGuard";
import { loyaltyAddBody, loyaltyRedeemBody } from "../validation/bodies";

const r = Router();

// Helper to determine tier based on balance
function getTier(balance: number): { name: string; minPoints: number } | null {
    if (balance >= 1000) return { name: "Glow Expert", minPoints: 1000 };
    if (balance >= 501) return { name: "Glow Pro", minPoints: 501 };
    if (balance >= 101) return { name: "Glow Up", minPoints: 101 };
    if (balance >= 0) return { name: "Glow Ready", minPoints: 0 };
    return null;
}

// current user's balance
r.get("/balance", auth, async (req, res) => {
    const uid = (req as any).userId as string;

    const [user, agg] = await Promise.all([
        prisma.user.findUnique({ where: { id: uid }, select: { id: true, shopifyCustomer: true } }),
        prisma.loyaltyPoint.aggregate({
            where: { userId: uid },
            _sum: { delta: true },
        }),
    ]);

    const balance = agg._sum.delta ?? 0;
    const tier = getTier(balance);

    // Get the most recent loyalty point update time
    const lastUpdate = await prisma.loyaltyPoint.findFirst({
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
r.post("/add", auth, adminOnly, validateBody(loyaltyAddBody), async (req, res) => {
    const { userId, delta, reason, meta } = req.body as {
        userId: string;
        delta: number;
        reason: string;
        meta?: unknown;
    };
    const entry = await prisma.loyaltyPoint.create({
        data: { userId, delta, reason, meta: meta as any },
    });
    opInfo("[admin.loyalty/add] points written", { entryId: entry.id, userId, delta, reason, by: (req as any).userId ?? null });
    res.json(entry);
});

// ledger with pagination
r.get("/ledger", auth, async (req, res) => {
    const uid = (req as any).userId as string;
    const cursor = req.query.cursor as string | undefined;
    const limit = Math.min(parseInt(req.query.limit as string) || 20, 50);

    // Get total balance first
    const agg = await prisma.loyaltyPoint.aggregate({
        where: { userId: uid },
        _sum: { delta: true },
    });
    const totalBalance = agg._sum.delta ?? 0;

    // Get all points ordered by createdAt desc (newest first for display)
    const allPoints = await prisma.loyaltyPoint.findMany({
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
            referenceId: (point.meta as any)?.orderId || (point.meta as any)?.referenceId || null,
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
r.post("/redeem", auth, validateBody(loyaltyRedeemBody), async (req, res) => {
    const uid = (req as any).userId as string;
    const { amount } = req.body as { amount: number };

    // One redeem per customer at a time: without the lock two simultaneous requests could both pass the
    // balance check and overdraw. Same rule and response as before.
    const entry = await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"loyalty-redeem:" + uid}))`;
        const agg = await tx.loyaltyPoint.aggregate({
            where: { userId: uid },
            _sum: { delta: true },
        });
        const bal = agg._sum.delta ?? 0;
        if (bal < amount) return null;
        return tx.loyaltyPoint.create({
            data: { userId: uid, delta: -amount, reason: "redeem" },
        });
    });
    if (!entry) return res.status(400).json({ error: "Insufficient points" });
    res.json({ redeemed: amount, entry });
});

export default r;
