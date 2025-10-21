import { Router } from "express";
import { prisma } from "../lib/prisma";
import { auth } from "../middleware/auth";

const r = Router();

// Wishlist CRUD
r.get("/wishlist", auth, async (req, res) => {
    // @ts-ignore
    const userId = req.userId as string;
    const items = await prisma.wishlistItem.findMany({ where: { userId } });
    res.json(items);
});

r.post("/wishlist", auth, async (req, res) => {
    // @ts-ignore
    const userId = req.userId as string;
    const { productGid, title, imageUrl, price } = req.body;
    if (!productGid) return res.status(400).json({ error: "productGid required" });
    const item = await prisma.wishlistItem.upsert({
        where: { userId_productGid: { userId, productGid } },
        update: { title, imageUrl, price },
        create: { userId, productGid, title, imageUrl, price },
    });
    res.json(item);
});

r.delete("/wishlist/:productGid", auth, async (req, res) => {
    // @ts-ignore
    const userId = req.userId as string;
    const { productGid } = req.params as { productGid?: string };
    if (!productGid) return res.status(400).json({ error: "productGid required" });
    await prisma.wishlistItem.delete({ where: { userId_productGid: { userId, productGid } } });
    res.json({ ok: true });
});

export default r;

