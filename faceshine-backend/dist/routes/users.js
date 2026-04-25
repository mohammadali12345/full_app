"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const prisma_1 = require("../lib/prisma");
const auth_1 = require("../middleware/auth");
const r = (0, express_1.Router)();
// Wishlist CRUD
r.get("/wishlist", auth_1.auth, async (req, res) => {
    // @ts-ignore
    const userId = req.userId;
    const items = await prisma_1.prisma.wishlistItem.findMany({ where: { userId } });
    res.json(items);
});
r.post("/wishlist", auth_1.auth, async (req, res) => {
    // @ts-ignore
    const userId = req.userId;
    const { productGid, title, imageUrl, price } = req.body;
    if (!productGid)
        return res.status(400).json({ error: "productGid required" });
    const item = await prisma_1.prisma.wishlistItem.upsert({
        where: { userId_productGid: { userId, productGid } },
        update: { title, imageUrl, price },
        create: { userId, productGid, title, imageUrl, price },
    });
    res.json(item);
});
r.delete("/wishlist/:productGid", auth_1.auth, async (req, res) => {
    // @ts-ignore
    const userId = req.userId;
    const { productGid } = req.params;
    if (!productGid)
        return res.status(400).json({ error: "productGid required" });
    await prisma_1.prisma.wishlistItem.delete({ where: { userId_productGid: { userId, productGid } } });
    res.json({ ok: true });
});
exports.default = r;
//# sourceMappingURL=users.js.map