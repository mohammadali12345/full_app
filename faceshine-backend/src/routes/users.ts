import { Router, type Request, type Response } from "express";
import { prisma } from "../lib/prisma";
import { auth } from "../middleware/auth";
import { validateBody } from "../middleware/validateBody";
import { wishlistUpsertBody } from "../validation/bodies";

const r = Router();

const DELETED_ACCOUNT_BLOCK_MARKER = "__DELETED_ACCOUNT_BLOCKED__";

function isDeletedAccountBlockedUser(u: { name?: string | null } | null | undefined): boolean {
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
} as const;

/** Current user (for app sync of notification preference, etc.). */
r.get("/me", auth, async (req: Request, res: Response) => {
    const userId = req.userId;
    if (!userId) {
        return res.status(401).json({ error: "Unauthorized" });
    }
    try {
        const user = await prisma.user.findUnique({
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
    } catch {
        return res.status(500).json({ error: "Failed to load user" });
    }
});

/** Authenticated user: update push notification preference (admin broadcast respects this). */
r.patch("/me/notifications", auth, async (req: Request, res: Response) => {
    const userId = req.userId;
    if (!userId) {
        return res.status(401).json({ error: "Unauthorized" });
    }
    const raw = (req.body as { pushNotificationsEnabled?: unknown })?.pushNotificationsEnabled;
    if (typeof raw !== "boolean") {
        return res.status(400).json({ error: "pushNotificationsEnabled (boolean) required" });
    }
    try {
        const user = await prisma.user.update({
            where: { id: userId },
            data: { pushNotificationsEnabled: raw },
            select: selectUserPublic,
        });
        return res.json({ user });
    } catch {
        return res.status(500).json({ error: "Failed to update notification preference" });
    }
});

// Wishlist CRUD
r.get("/wishlist", auth, async (req, res) => {
    // @ts-ignore
    const userId = req.userId as string;
    const items = await prisma.wishlistItem.findMany({ where: { userId } });
    res.json(items);
});

r.post("/wishlist", auth, validateBody(wishlistUpsertBody), async (req, res) => {
    // @ts-ignore
    const userId = req.userId as string;
    const { productGid, title, imageUrl, price } = req.body as {
        productGid: string;
        title?: string;
        imageUrl?: string;
        price?: string;
    };
    const item = await prisma.wishlistItem.upsert({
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

r.delete("/wishlist/:productGid", auth, async (req, res) => {
    // @ts-ignore
    const userId = req.userId as string;
    const { productGid } = req.params as { productGid?: string };
    if (!productGid) return res.status(400).json({ error: "productGid required" });
    await prisma.wishlistItem.delete({ where: { userId_productGid: { userId, productGid } } });
    res.json({ ok: true });
});

export default r;

