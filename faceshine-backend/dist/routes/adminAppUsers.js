"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const node_crypto_1 = require("node:crypto");
const prisma_1 = require("../lib/prisma");
const auth_1 = require("../middleware/auth");
const adminOnly_1 = require("../middleware/adminOnly");
const validateBody_1 = require("../middleware/validateBody");
const appUsers_1 = require("../lib/appUsers");
const bodies_1 = require("../validation/bodies");
const r = (0, express_1.Router)();
const userSelect = {
    id: true,
    email: true,
    name: true,
    shopifyCustomer: true,
    createdAt: true,
    updatedAt: true,
};
async function devicePlatformsByUserIds(userIds) {
    if (!userIds.length)
        return new Map();
    const tokens = await prisma_1.prisma.deviceToken.findMany({
        where: { userId: { in: userIds }, platform: { in: ["ios", "android"] } },
        select: { userId: true, platform: true },
        orderBy: { createdAt: "desc" },
    });
    const map = new Map();
    for (const t of tokens) {
        if (!map.has(t.userId))
            map.set(t.userId, new Set());
        map.get(t.userId).add(t.platform);
    }
    const out = new Map();
    for (const [uid, set] of map) {
        out.set(uid, Array.from(set).sort());
    }
    return out;
}
function mapUserRow(u, platforms) {
    return {
        id: u.id,
        email: u.email,
        name: u.name,
        createdAt: u.createdAt.toISOString(),
        updatedAt: u.updatedAt.toISOString(),
        shopifyLinked: Boolean(u.shopifyCustomer?.trim()),
        devicePlatforms: platforms,
    };
}
function escapeCsvCell(value) {
    if (/[",\n\r]/.test(value)) {
        return `"${value.replace(/"/g, '""')}"`;
    }
    return value;
}
/** GET /admin/app-users — paginated list */
r.get("/app-users", auth_1.auth, adminOnly_1.adminOnly, async (req, res) => {
    try {
        const page = Math.max(1, parseInt(String(req.query.page ?? "1"), 10) || 1);
        const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit ?? "25"), 10) || 25));
        const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
        const where = (0, appUsers_1.appUserWhere)(q
            ? {
                OR: [
                    { email: { contains: q, mode: "insensitive" } },
                    { name: { contains: q, mode: "insensitive" } },
                ],
            }
            : undefined);
        const [total, users] = await Promise.all([
            prisma_1.prisma.user.count({ where }),
            prisma_1.prisma.user.findMany({
                where,
                select: userSelect,
                orderBy: { createdAt: "desc" },
                skip: (page - 1) * limit,
                take: limit,
            }),
        ]);
        const platformMap = await devicePlatformsByUserIds(users.map((u) => u.id));
        res.json({
            total,
            page,
            limit,
            items: users.map((u) => mapUserRow(u, platformMap.get(u.id) ?? [])),
        });
    }
    catch {
        res.status(500).json({ error: "Failed to fetch app users" });
    }
});
/** GET /admin/app-users/summary */
r.get("/app-users/summary", auth_1.auth, adminOnly_1.adminOnly, async (_req, res) => {
    try {
        const total = await prisma_1.prisma.user.count({ where: (0, appUsers_1.appUserWhere)() });
        res.json({ totalEligible: total });
    }
    catch {
        res.status(500).json({ error: "Failed to fetch summary" });
    }
});
/** GET /admin/app-users/export.csv */
r.get("/app-users/export.csv", auth_1.auth, adminOnly_1.adminOnly, async (req, res) => {
    try {
        const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
        const where = (0, appUsers_1.appUserWhere)(q
            ? {
                OR: [
                    { email: { contains: q, mode: "insensitive" } },
                    { name: { contains: q, mode: "insensitive" } },
                ],
            }
            : undefined);
        const users = await prisma_1.prisma.user.findMany({
            where,
            select: userSelect,
            orderBy: { email: "asc" },
        });
        const platformMap = await devicePlatformsByUserIds(users.map((u) => u.id));
        const header = "Name,Email,Created At,Updated At,Shopify Linked,Device Platforms\n";
        const lines = users.map((u) => {
            const platforms = (platformMap.get(u.id) ?? []).join("; ");
            return [
                escapeCsvCell(u.name ?? ""),
                escapeCsvCell(u.email),
                escapeCsvCell(u.createdAt.toISOString()),
                escapeCsvCell(u.updatedAt.toISOString()),
                u.shopifyCustomer ? "yes" : "no",
                escapeCsvCell(platforms),
            ].join(",");
        });
        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader("Content-Disposition", 'attachment; filename="faceshine_app_users.csv"');
        res.send(header + lines.join("\n"));
    }
    catch {
        res.status(500).json({ error: "Failed to export app users" });
    }
});
/** POST /admin/app-users/giveaway/draw */
r.post("/app-users/giveaway/draw", auth_1.auth, adminOnly_1.adminOnly, (0, validateBody_1.validateBody)(bodies_1.adminGiveawayDrawBody), async (req, res) => {
    try {
        const body = req.body;
        const { winnerCount } = body;
        let participants;
        if (body.selectionMode === "allEligible") {
            participants = await prisma_1.prisma.user.findMany({
                where: (0, appUsers_1.appUserWhere)(),
                select: { id: true, email: true, name: true },
                orderBy: { id: "asc" },
            });
        }
        else {
            const uniqueIds = [
                ...new Set(body.selectedUserIds.map((id) => id.trim()).filter(Boolean)),
            ];
            if (uniqueIds.length === 0) {
                return res.status(400).json({ error: "No participant IDs provided" });
            }
            participants = await prisma_1.prisma.user.findMany({
                where: {
                    ...(0, appUsers_1.appUserWhere)(),
                    id: { in: uniqueIds },
                },
                select: { id: true, email: true, name: true },
                orderBy: { id: "asc" },
            });
        }
        if (participants.length === 0) {
            return res.status(400).json({
                error: "No eligible participants in selection (IDs invalid or no longer eligible)",
            });
        }
        if (winnerCount > participants.length) {
            return res.status(400).json({
                error: `Winner count cannot exceed validated participant count (${participants.length})`,
            });
        }
        const pool = [...participants];
        const winners = [];
        for (let i = 0; i < winnerCount; i++) {
            const idx = (0, node_crypto_1.randomInt)(0, pool.length);
            const picked = pool.splice(idx, 1)[0];
            winners.push({
                userId: picked.id,
                email: picked.email,
                name: picked.name,
            });
        }
        const draw = await prisma_1.prisma.giveawayDraw.create({
            data: {
                eligibleCount: participants.length,
                winnerCount: winners.length,
                winners,
            },
        });
        res.json({
            drawId: draw.id,
            drawnAt: draw.drawnAt.toISOString(),
            eligibleCount: participants.length,
            winnerCount: winners.length,
            winners: winners.map((w) => ({
                userId: w.userId,
                name: w.name,
                email: w.email,
            })),
        });
    }
    catch {
        res.status(500).json({ error: "Giveaway draw failed" });
    }
});
/** GET /admin/app-users/giveaway/history */
r.get("/app-users/giveaway/history", auth_1.auth, adminOnly_1.adminOnly, async (_req, res) => {
    try {
        const rows = await prisma_1.prisma.giveawayDraw.findMany({
            orderBy: { drawnAt: "desc" },
            take: 50,
        });
        res.json(rows.map((d) => ({
            id: d.id,
            drawnAt: d.drawnAt.toISOString(),
            eligibleCount: d.eligibleCount,
            winnerCount: d.winnerCount,
            winners: d.winners,
        })));
    }
    catch {
        res.status(500).json({ error: "Failed to load giveaway history" });
    }
});
/** GET /admin/app-users/giveaway/:drawId/export.csv */
r.get("/app-users/giveaway/:drawId/export.csv", auth_1.auth, adminOnly_1.adminOnly, async (req, res) => {
    try {
        const drawId = req.params.drawId;
        if (!drawId) {
            return res.status(400).json({ error: "Draw ID is required" });
        }
        const draw = await prisma_1.prisma.giveawayDraw.findUnique({
            where: { id: drawId },
        });
        if (!draw) {
            return res.status(404).json({ error: "Draw not found" });
        }
        const winners = Array.isArray(draw.winners)
            ? draw.winners
            : [];
        const header = "Draw ID,Drawn At,Name,Email\n";
        const lines = winners.map((w) => [
            escapeCsvCell(draw.id),
            escapeCsvCell(draw.drawnAt.toISOString()),
            escapeCsvCell(w.name ?? ""),
            escapeCsvCell(w.email ?? ""),
        ].join(","));
        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader("Content-Disposition", `attachment; filename="giveaway_${draw.id}.csv"`);
        res.send(header + lines.join("\n"));
    }
    catch {
        res.status(500).json({ error: "Failed to export giveaway winners" });
    }
});
exports.default = r;
//# sourceMappingURL=adminAppUsers.js.map