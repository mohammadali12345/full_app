import { Router } from "express";
import { prisma } from "../lib/prisma";
import { auth } from "../middleware/auth";
import { adminOnly } from "../middleware/adminOnly";
import { safeError } from "../lib/runtimeGuard";
import { DELETED_ACCOUNT_BLOCK_MARKER } from "../lib/appUsers";
import { selectBroadcastTokens } from "../lib/pushTargets";
import { broadcastState } from "../lib/broadcastGuard";
import { computeOverview, OVERVIEW_RANGES } from "../lib/adminOverview";

const r = Router();

/** GET /admin/overview?days=7|30|90|365 — read-only dashboard metrics from stored data. */
r.get("/overview", auth, adminOnly, async (req, res) => {
    const requested = Number(req.query.days ?? 30);
    const days = (OVERVIEW_RANGES as readonly number[]).includes(requested) ? requested : 30;
    try {
        const [users, devices, points, orders, pushes, giveaways, wishlist, reachableRows] = await Promise.all([
            prisma.user.findMany({
                select: {
                    id: true,
                    email: true,
                    name: true,
                    role: true,
                    passwordHash: true,
                    shopifyCustomer: true,
                    pushNotificationsEnabled: true,
                    createdAt: true,
                },
            }),
            prisma.deviceToken.findMany({ select: { userId: true, platform: true, createdAt: true } }),
            prisma.loyaltyPoint.findMany({ select: { delta: true, reason: true, createdAt: true } }),
            prisma.appOrder.findMany({
                select: {
                    orderName: true,
                    totalAmount: true,
                    currency: true,
                    financialStatus: true,
                    customerEmail: true,
                    customerName: true,
                    orderCreatedAt: true,
                    createdAt: true,
                },
            }),
            prisma.pushNotification.findMany({ orderBy: { createdAt: "desc" }, take: 500 }),
            prisma.giveawayDraw.findMany({ orderBy: { drawnAt: "desc" }, take: 50 }),
            prisma.wishlistItem.findMany({ select: { productGid: true, title: true } }),
            // Same selection as a real broadcast (opted-in, not deleted, each token once).
            prisma.deviceToken.findMany({
                where: { user: { pushNotificationsEnabled: true, NOT: { name: DELETED_ACCOUNT_BLOCK_MARKER } } },
                select: { id: true, userId: true, platform: true, expoToken: true, createdAt: true },
                orderBy: { createdAt: "desc" },
            }),
        ]);

        res.json(
            computeOverview({
                now: new Date(),
                days,
                users: users.map((u) => ({
                    id: u.id,
                    email: u.email,
                    name: u.name,
                    role: u.role,
                    hasPassword: Boolean(u.passwordHash),
                    shopifyLinked: Boolean(u.shopifyCustomer?.trim()),
                    pushNotificationsEnabled: u.pushNotificationsEnabled,
                    createdAt: u.createdAt,
                })),
                devices,
                reachableDevices: selectBroadcastTokens(reachableRows).length,
                points,
                orders: orders.map((o) => ({ ...o, at: o.orderCreatedAt ?? o.createdAt })),
                pushes: pushes.map((p) => ({
                    id: p.id,
                    title: p.title,
                    createdAt: p.createdAt,
                    sentCount: p.sentCount,
                    failedCount: p.failedCount,
                    totalCount: p.totalCount,
                    state: broadcastState(p),
                })),
                giveaways,
                wishlist,
            })
        );
    } catch (err) {
        safeError("[admin.overview] failed", err);
        res.status(500).json({ error: "Failed to load overview" });
    }
});

export default r;
