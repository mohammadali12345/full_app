import { Router, type Request, type Response } from "express";
import { randomInt } from "node:crypto";
import { prisma } from "../lib/prisma";
import { escapeCsvCell } from "../lib/csv";
import { opInfo } from "../lib/runtimeGuard";
import { auth } from "../middleware/auth";
import { adminOnly } from "../middleware/adminOnly";
import { validateBody } from "../middleware/validateBody";
import { appUserWhere } from "../lib/appUsers";
import { adminGiveawayDrawBody } from "../validation/bodies";

const r = Router();

const userSelect = {
  id: true,
  email: true,
  name: true,
  shopifyCustomer: true,
  createdAt: true,
  updatedAt: true,
} as const;

async function devicePlatformsByUserIds(
  userIds: string[]
): Promise<Map<string, string[]>> {
  if (!userIds.length) return new Map();
  const tokens = await prisma.deviceToken.findMany({
    where: { userId: { in: userIds }, platform: { in: ["ios", "android"] } },
    select: { userId: true, platform: true },
    orderBy: { createdAt: "desc" },
  });
  const map = new Map<string, Set<string>>();
  for (const t of tokens) {
    if (!map.has(t.userId)) map.set(t.userId, new Set());
    map.get(t.userId)!.add(t.platform);
  }
  const out = new Map<string, string[]>();
  for (const [uid, set] of map) {
    out.set(uid, Array.from(set).sort());
  }
  return out;
}

function mapUserRow(
  u: {
    id: string;
    email: string;
    name: string | null;
    shopifyCustomer: string | null;
    createdAt: Date;
    updatedAt: Date;
  },
  platforms: string[]
) {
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


/** GET /admin/app-users — paginated list */
r.get("/app-users", auth, adminOnly, async (req: Request, res: Response) => {
  try {
    const page = Math.max(1, parseInt(String(req.query.page ?? "1"), 10) || 1);
    const limit = Math.min(
      100,
      Math.max(1, parseInt(String(req.query.limit ?? "25"), 10) || 25)
    );
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";

    const where = appUserWhere(
      q
        ? {
            OR: [
              { email: { contains: q, mode: "insensitive" } },
              { name: { contains: q, mode: "insensitive" } },
            ],
          }
        : undefined
    );

    const [total, users] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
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
      items: users.map((u) =>
        mapUserRow(u, platformMap.get(u.id) ?? [])
      ),
    });
  } catch {
    res.status(500).json({ error: "Failed to fetch app users" });
  }
});

/** GET /admin/app-users/summary */
r.get("/app-users/summary", auth, adminOnly, async (_req, res) => {
  try {
    const total = await prisma.user.count({ where: appUserWhere() });
    res.json({ totalEligible: total });
  } catch {
    res.status(500).json({ error: "Failed to fetch summary" });
  }
});

/** GET /admin/app-users/export.csv */
r.get("/app-users/export.csv", auth, adminOnly, async (req, res) => {
  try {
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const where = appUserWhere(
      q
        ? {
            OR: [
              { email: { contains: q, mode: "insensitive" } },
              { name: { contains: q, mode: "insensitive" } },
            ],
          }
        : undefined
    );

    const users = await prisma.user.findMany({
      where,
      select: userSelect,
      orderBy: { email: "asc" },
    });
    const platformMap = await devicePlatformsByUserIds(users.map((u) => u.id));

    const header =
      "Name,Email,Created At,Updated At,Shopify Linked,Device Platforms\n";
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
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="faceshine_app_users.csv"'
    );
    res.send(header + lines.join("\n"));
  } catch {
    res.status(500).json({ error: "Failed to export app users" });
  }
});

/** POST /admin/app-users/giveaway/draw */
r.post(
  "/app-users/giveaway/draw",
  auth,
  adminOnly,
  validateBody(adminGiveawayDrawBody),
  async (req, res) => {
    try {
      const { winnerCount, selectionMode, selectedUserIds } = req.body as {
        winnerCount: number;
        selectionMode?: "selected" | "allEligible";
        selectedUserIds?: string[];
      };
      // "selected": draw only among the users the admin picked (still limited to eligible app users).
      // Previously the selection was dropped by validation and winners came from every app user.
      const onlySelected = selectionMode === "selected";

      const eligible = await prisma.user.findMany({
        where: onlySelected
          ? appUserWhere({ id: { in: [...new Set(selectedUserIds ?? [])] } })
          : appUserWhere(),
        select: { id: true, email: true, name: true },
        orderBy: { id: "asc" },
      });

      if (eligible.length === 0) {
        return res.status(400).json({ error: "No eligible app users for giveaway" });
      }

      const pool = [...eligible];
      const winners: { userId: string; email: string; name: string | null }[] =
        [];
      const count = Math.min(winnerCount, pool.length);

      for (let i = 0; i < count; i++) {
        const idx = randomInt(0, pool.length);
        const picked = pool.splice(idx, 1)[0]!;
        winners.push({
          userId: picked.id,
          email: picked.email,
          name: picked.name,
        });
      }

      const draw = await prisma.giveawayDraw.create({
        data: {
          eligibleCount: eligible.length,
          winnerCount: winners.length,
          winners,
        },
      });

      opInfo("[admin.giveaway] drawn", {
        drawId: draw.id,
        by: (req as { userId?: string }).userId ?? null,
        selectionMode: onlySelected ? "selected" : "allEligible",
        eligibleCount: eligible.length,
        winnerCount: winners.length,
      });

      res.json({
        drawId: draw.id,
        drawnAt: draw.drawnAt.toISOString(),
        eligibleCount: eligible.length,
        winnerCount: winners.length,
        winners: winners.map((w) => ({
          name: w.name,
          email: w.email,
        })),
      });
    } catch {
      res.status(500).json({ error: "Giveaway draw failed" });
    }
  }
);

/** GET /admin/app-users/giveaway/history */
r.get("/app-users/giveaway/history", auth, adminOnly, async (_req, res) => {
  try {
    const rows = await prisma.giveawayDraw.findMany({
      orderBy: { drawnAt: "desc" },
      take: 50,
    });
    res.json(
      rows.map((d) => ({
        id: d.id,
        drawnAt: d.drawnAt.toISOString(),
        eligibleCount: d.eligibleCount,
        winnerCount: d.winnerCount,
        winners: d.winners,
      }))
    );
  } catch {
    res.status(500).json({ error: "Failed to load giveaway history" });
  }
});

/** GET /admin/app-users/giveaway/:drawId/export.csv */
r.get(
  "/app-users/giveaway/:drawId/export.csv",
  auth,
  adminOnly,
  async (req, res) => {
    try {
      const drawId = req.params.drawId;
      if (!drawId) {
        return res.status(400).json({ error: "Draw ID is required" });
      }
      const draw = await prisma.giveawayDraw.findUnique({
        where: { id: drawId },
      });
      if (!draw) {
        return res.status(404).json({ error: "Draw not found" });
      }

      const winners = Array.isArray(draw.winners)
        ? (draw.winners as { name?: string | null; email?: string }[])
        : [];

      const header = "Draw ID,Drawn At,Name,Email\n";
      const lines = winners.map((w) =>
        [
          escapeCsvCell(draw.id),
          escapeCsvCell(draw.drawnAt.toISOString()),
          escapeCsvCell(w.name ?? ""),
          escapeCsvCell(w.email ?? ""),
        ].join(",")
      );

      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="giveaway_${draw.id}.csv"`
      );
      res.send(header + lines.join("\n"));
    } catch {
      res.status(500).json({ error: "Failed to export giveaway winners" });
    }
  }
);

export default r;
