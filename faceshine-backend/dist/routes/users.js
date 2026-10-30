"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const prisma_1 = require("../lib/prisma");
const auth_1 = require("../middleware/auth");
const validateBody_1 = require("../middleware/validateBody");
const bodies_1 = require("../validation/bodies");
const r = (0, express_1.Router)();
const DELETED_ACCOUNT_BLOCK_MARKER = "__DELETED_ACCOUNT_BLOCKED__";
function isDeletedAccountBlockedUser(u) {
    return (u?.name ?? "") === DELETED_ACCOUNT_BLOCK_MARKER;
}
const selectUserPublic = {
    id: true,
    email: true,
    name: true,
    role: true,
    shopifyCustomer: true,
    pushNotificationsEnabled: true,
    createdAt: true,
    updatedAt: true,
};
/** Current user (for app sync of notification preference, etc.). */
r.get("/me", auth_1.auth, async (req, res) => {
    const userId = req.userId;
    if (!userId) {
        return res.status(401).json({ error: "Unauthorized" });
    }
    try {
        const user = await prisma_1.prisma.user.findUnique({
            where: { id: userId },
            select: selectUserPublic,
        });
        if (!user) {
            return res.status(404).json({ error: "User not found" });
        }
        if (isDeletedAccountBlockedUser(user)) {
            return res.status(403).json({ error: "Account deleted. Sign in is disabled for this account." });
        }
        return res.json({ user });
    }
    catch {
        return res.status(500).json({ error: "Failed to load user" });
    }
});
/** Authenticated user: update push notification preference (admin broadcast respects this). */
r.patch("/me/notifications", auth_1.auth, async (req, res) => {
    const userId = req.userId;
    if (!userId) {
        return res.status(401).json({ error: "Unauthorized" });
    }
    const raw = req.body?.pushNotificationsEnabled;
    if (typeof raw !== "boolean") {
        return res.status(400).json({ error: "pushNotificationsEnabled (boolean) required" });
    }
    try {
        const user = await prisma_1.prisma.user.update({
            where: { id: userId },
            data: { pushNotificationsEnabled: raw },
            select: selectUserPublic,
        });
        return res.json({ user });
    }
    catch {
        return res.status(500).json({ error: "Failed to update notification preference" });
    }
});
// Wishlist CRUD
r.get("/wishlist", auth_1.auth, async (req, res) => {
    // @ts-ignore
    const userId = req.userId;
    const items = await prisma_1.prisma.wishlistItem.findMany({ where: { userId } });
    res.json(items);
});
r.post("/wishlist", auth_1.auth, (0, validateBody_1.validateBody)(bodies_1.wishlistUpsertBody), async (req, res) => {
    // @ts-ignore
    const userId = req.userId;
    const { productGid, title, imageUrl, price } = req.body;
    const item = await prisma_1.prisma.wishlistItem.upsert({
        where: { userId_productGid: { userId, productGid } },
        update: {
            ...(title !== undefined ? { title } : {}),
            ...(imageUrl !== undefined ? { imageUrl } : {}),
            ...(price !== undefined ? { price } : {}),
        },
        create: {
            userId,
            productGid,
            title: title ?? null,
            imageUrl: imageUrl ?? null,
            price: price ?? null,
        },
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