    // src/routes/loyalty.ts
    import { Router } from "express";
    import { prisma } from "../lib/prisma";
    import { auth } from "../middleware/auth";
    import { adminOnly } from "../middleware/adminOnly";

    const r = Router();

    // current user's balance
    r.get("/balance", auth, async (req, res) => {
    const uid = (req as any).userId as string;
    const agg = await prisma.loyaltyPoint.aggregate({
        where: { userId: uid },
        _sum: { delta: true },
    });
    res.json({ balance: agg._sum.delta ?? 0 });
    });

    // add points (admin or system)
    r.post("/add", auth, adminOnly, async (req, res) => {
    const { userId, delta, reason, meta } = req.body as {
        userId: string; delta: number; reason: string; meta?: unknown;
    };
    if (!userId || typeof delta !== "number" || !reason) {
        return res.status(400).json({ error: "userId, delta, reason required" });
    }
    const entry = await prisma.loyaltyPoint.create({
        data: { userId, delta, reason, meta: meta as any },
    });
    res.json(entry);
    });

    // redeem points (current user)
    r.post("/redeem", auth, async (req, res) => {
    const uid = (req as any).userId as string;
    const { amount } = req.body as { amount: number };
    if (!amount || amount <= 0) return res.status(400).json({ error: "amount > 0 required" });

    const agg = await prisma.loyaltyPoint.aggregate({
        where: { userId: uid },
        _sum: { delta: true },
    });
    const bal = agg._sum.delta ?? 0;
    if (bal < amount) return res.status(400).json({ error: "Insufficient points" });

    const entry = await prisma.loyaltyPoint.create({
        data: { userId: uid, delta: -amount, reason: "redeem" },
    });
    res.json({ redeemed: amount, entry });
    });

    export default r;
