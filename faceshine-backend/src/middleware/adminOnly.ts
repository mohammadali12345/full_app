    import { Request, Response, NextFunction } from "express";
    import { prisma } from "../lib/prisma";

    export async function adminOnly(req: Request, res: Response, next: NextFunction) {
    const uid = (req as Request & { userId?: string }).userId;
    if (!uid) return res.status(401).json({ error: "Auth required" });
    const u = await prisma.user.findUnique({ where: { id: uid } });
    if (!u || u.role !== "ADMIN") return res.status(403).json({ error: "Forbidden" });
    next();
    }
