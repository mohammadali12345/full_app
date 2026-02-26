import { Router } from "express";
import { prisma } from "../lib/prisma";
import { auth } from "../middleware/auth";
import { adminOnly } from "../middleware/adminOnly";
import { sendPush } from "../lib/push";
import { sf } from "../lib/shopify";

const SHOPIFY_DOMAIN = process.env.SHOPIFY_STORE_DOMAIN!;
const API_VERSION = process.env.SHOPIFY_API_VERSION || "2023-10";
const ADMIN_TOKEN = process.env.SHOPIFY_ADMIN_TOKEN || "";
const ADMIN_API_URL = `https://${SHOPIFY_DOMAIN}/admin/api/${API_VERSION}`;

const r = Router();

// Helper function to query Admin API GraphQL (for inventory data)
async function adminGraphQL<T = any>(
    query: string,
    variables: Record<string, unknown> = {}
): Promise<T> {
    const url = `https://${SHOPIFY_DOMAIN}/admin/api/${API_VERSION}/graphql.json`;

    const res = await fetch(url, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "X-Shopify-Access-Token": ADMIN_TOKEN,
        },
        body: JSON.stringify({ query, variables }),
    });

    if (!res.ok) {
        const errorText = await res.text();
        console.error("Shopify Admin API error response:", errorText);
        throw new Error(`Shopify Admin API error ${res.status}: ${errorText}`);
    }

    const json = await res.json() as { data?: T; errors?: Array<{ message: string }> };

    if (json.errors?.length) {
        const firstError = json.errors[0] ?? { message: "Unknown error" };
        throw new Error(`Shopify Admin GraphQL: ${firstError.message}`);
    }

    if (!json.data) {
        throw new Error("Shopify Admin GraphQL: no data returned");
    }

    return json.data as T;
}

/** Sync products from Shopify */
r.post("/products/sync", auth, adminOnly, async (req, res) => {
    try {
        const query = `
            query GetProducts($first: Int!, $after: String) {
                products(first: $first, after: $after) {
                    edges {
                        node {
                            id
                            title
                            handle
                            publishedAt
                            createdAt
                            variants(first: 1) {
                                edges {
                                    node {
                                        price {
                                            amount
                                            currencyCode
                                        }
                                        availableForSale
                                        sku
                                    }
                                }
                            }
                        }
                    }
                    pageInfo {
                        hasNextPage
                        endCursor
                    }
                }
            }
        `;

        let allProducts: any[] = [];
        let hasNextPage = true;
        let after: string | undefined;

        // Fetch all products with pagination
        while (hasNextPage) {
            const data = await sf<{
                products: {
                    edges: Array<{
                        node: {
                            id: string;
                            title: string;
                            handle: string;
                            publishedAt: string;
                            createdAt: string;
                            variants: {
                                edges: Array<{
                                    node: {
                                        price: {
                                            amount: string;
                                            currencyCode: string;
                                        };
                                        availableForSale: boolean;
                                        sku: string | null;
                                        inventoryQuantity: number | null;
                                    };
                                }>;
                            };
                        };
                    }>;
                    pageInfo: {
                        hasNextPage: boolean;
                        endCursor: string;
                    };
                };
            }>(query, { first: 50, after });

            allProducts.push(...data.products.edges);
            hasNextPage = data.products.pageInfo.hasNextPage;
            after = data.products.pageInfo.endCursor;
        }

        // Store products in database (you might want to create a Product model)
        // For now, we'll just return the count
        const imported = allProducts.length;

        res.json({ imported });
    } catch (err) {
        console.error("[/admin/products/sync] error:", err);
        res.status(500).json({ error: "Failed to sync products from Shopify" });
    }
});

/** Products list from Shopify */
r.get("/products", auth, adminOnly, async (req, res) => {
    try {
        // Use Admin API to get inventory quantities
        const query = `
            query GetProducts($first: Int!, $after: String) {
                products(first: $first, after: $after) {
                    edges {
                        node {
                            id
                            title
                            handle
                            publishedAt
                            createdAt
                            variants(first: 250) {
                                edges {
                                    node {
                                        id
                                        price
                                        sku
                                        inventoryQuantity
                                        inventoryPolicy
                                    }
                                }
                            }
                        }
                    }
                    pageInfo {
                        hasNextPage
                        endCursor
                    }
                }
            }
        `;

        let allProducts: any[] = [];
        let hasNextPage = true;
        let after: string | undefined;

        // Fetch all products with pagination (max 250 per request)
        while (hasNextPage) {
            const data = await adminGraphQL<{
                products: {
                    edges: Array<{
                        node: {
                            id: string;
                            title: string;
                            handle: string;
                            publishedAt: string | null;
                            createdAt: string;
                            variants: {
                                edges: Array<{
                                    node: {
                                        id: string;
                                        price: string;
                                        sku: string | null;
                                        inventoryQuantity: number | null;
                                        inventoryPolicy: string;
                                    };
                                }>;
                            };
                        };
                    }>;
                    pageInfo: {
                        hasNextPage: boolean;
                        endCursor: string;
                    };
                };
            }>(query, { first: 250, after });

            allProducts.push(...data.products.edges);
            hasNextPage = data.products.pageInfo.hasNextPage;
            after = data.products.pageInfo.endCursor;
        }

        const products = allProducts.map((edge: any) => {
            const variants = edge.node.variants.edges.map((e: any) => e.node);
            const firstVariant = variants[0];

            // Calculate total inventory across all variants
            // Admin API returns inventoryQuantity as number or null
            const totalInventory = variants.reduce((sum: number, variant: any) => {
                if (variant.inventoryQuantity !== null && variant.inventoryQuantity !== undefined) {
                    return sum + variant.inventoryQuantity;
                }
                // If inventory tracking is disabled (inventoryPolicy === "CONTINUE"), return 0
                return sum;
            }, 0);

            // Parse price (Admin API returns as string like "10.00")
            const price = firstVariant ? parseFloat(firstVariant.price || "0") : 0;

            return {
                id: edge.node.id,
                title: edge.node.title,
                price: price,
                sku: firstVariant?.sku || null,
                inventory: totalInventory,
                status: edge.node.publishedAt ? 'active' : 'draft',
                createdAt: edge.node.createdAt,
            };
        });

        res.json(products);
    } catch (err) {
        console.error("[/admin/products] error:", err);
        res.status(500).json({ error: "Failed to fetch products" });
    }
});

/** Users list */
r.get("/users", auth, adminOnly, async (_req, res) => {
    try {
        const users = await prisma.user.findMany({
            select: {
                id: true,
                email: true,
                name: true,
                createdAt: true,
                role: true,
            },
            orderBy: { createdAt: "desc" },
        });

        res.json(users);
    } catch (err) {
        console.error("[/admin/users] error:", err);
        res.status(500).json({ error: "Failed to fetch users" });
    }
});

/** User loyalty details */
r.get("/loyalty/:userId", auth, adminOnly, async (req, res) => {
    const userId = req.params.userId;

    if (!userId) {
        return res.status(400).json({ error: "User ID is required" });
    }

    const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, email: true, name: true },
    });

    if (!user) {
        return res.status(404).json({ error: "User not found" });
    }

    const points = await prisma.loyaltyPoint.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: 100,
    });

    const balance = points.reduce((sum, p) => sum + p.delta, 0);

    res.json({
        user,
        balance,
        history: points.map(p => ({
            id: p.id,
            delta: p.delta,
            reason: p.reason,
            createdAt: p.createdAt.toISOString(),
        })),
    });
});

/** Delete user */
r.delete("/users/:userId", auth, adminOnly, async (req, res) => {
    const userId = req.params.userId;

    if (!userId) {
        return res.status(400).json({ error: "User ID is required" });
    }

    // Prevent deleting yourself
    if (userId === (req as any).userId) {
        return res.status(400).json({ error: "Cannot delete your own account" });
    }

    try {
        await prisma.user.delete({
            where: { id: userId },
        });
        res.json({ ok: true });
    } catch (err) {
        console.error("[/admin/users/:userId] delete error:", err);
        res.status(500).json({ error: "Failed to delete user" });
    }
});

/** NEW: dashboard summary */
r.get("/analytics/summary", auth, adminOnly, async (_req, res) => {
    const users = await prisma.user.count();

    const paid = await prisma.loyaltyPoint.findMany({
        where: { reason: "order_paid" },
        select: { meta: true },
    });

    const orders = paid.length;
    const sales = paid.reduce((sum, r) => {
        const m = (r.meta ?? {}) as any;
        const v = Number(m.total_price ?? 0);
        return sum + (isFinite(v) ? v : 0);
    }, 0);

    const pointsAgg = await prisma.loyaltyPoint.aggregate({ _sum: { delta: true } });
    const pointsIssued = pointsAgg._sum.delta ?? 0;

    res.json({ users, orders, sales, pointsIssued });
});

/** NEW: sales series */
r.get("/analytics/sales-series", auth, adminOnly, async (req, res) => {
    const range = String(req.query.range ?? "30d");
    const days = range === "7d" ? 7 : range === "90d" ? 90 : 30;

    const from = new Date();
    from.setDate(from.getDate() - days);

    const rows = await prisma.loyaltyPoint.findMany({
        where: { reason: "order_paid", createdAt: { gte: from } },
        select: { createdAt: true, meta: true },
        orderBy: { createdAt: "asc" },
    });

    const bucket: Record<string, number> = {};
    for (const r of rows) {
        const d = r.createdAt.toISOString().slice(0, 10); // YYYY-MM-DD
        const m = (r.meta ?? {}) as any;
        const v = Number(m.total_price ?? 0);
        bucket[d] = (bucket[d] ?? 0) + (isFinite(v) ? v : 0);
    }

    res.json(Object.entries(bucket).map(([x, y]) => ({ x, y })));
});

/** NEW: orders list (derived from loyaltyPoint "order_paid") */
r.get("/orders", auth, adminOnly, async (_req, res) => {
    const rows = await prisma.loyaltyPoint.findMany({
        where: { reason: "order_paid" },
        include: { user: true },
        orderBy: { createdAt: "desc" },
        take: 500,
    });

    /** NEW: broadcast push notification to all devices */
    r.post("/push/broadcast", auth, adminOnly, async (req, res) => {
        const { title, body, data } = req.body as { title?: string; body?: string; data?: any };
        if (!title || !body) return res.status(400).json({ error: "title and body required" });

        const userId = (req as any).userId as string;

        // Get ALL device tokens (both authenticated users and guests)
        const tokens = await prisma.deviceToken.findMany({ select: { expoToken: true } });
        const expoTokens = tokens.map(t => t.expoToken);
        if (expoTokens.length === 0) {
            console.log("[admin.push/broadcast] No devices registered (neither authenticated nor guest)");
            return res.json({ sent: 0, message: "No devices registered" });
        }

        console.log(`[admin.push/broadcast] Sending to ${expoTokens.length} devices (including guests)`);

        const chunkSize = 90; // avoid payload limits
        const results: any[] = [];
        let successCount = 0;
        let errorCount = 0;

        for (let i = 0; i < expoTokens.length; i += chunkSize) {
            const batch = expoTokens.slice(i, i + chunkSize);
            try {
                const resPush = await sendPush(batch, { title, body, data });
                results.push(resPush);
                successCount += batch.length;
            } catch (e) {
                results.push({ error: (e as Error).message, batchSize: batch.length });
                errorCount += batch.length;
            }
        }

        console.log(`[admin.push/broadcast] Sent to ${successCount} devices, ${errorCount} failed`);

        // Store notification history in database
        try {
            await prisma.pushNotification.create({
                data: {
                    title,
                    body,
                    data: data ? (data as any) : null,
                    sentCount: successCount,
                    failedCount: errorCount,
                    totalCount: expoTokens.length,
                    sentBy: userId,
                },
            });
        } catch (dbError) {
            console.error("[admin.push/broadcast] Failed to save notification history:", dbError);
            // Don't fail the request if history save fails
        }

        res.json({
            sent: successCount,
            failed: errorCount,
            total: expoTokens.length,
            results
        });
    });

    /** NEW: get push notification history */
    r.get("/push/history", auth, adminOnly, async (req, res) => {
        try {
            const limit = parseInt(req.query.limit as string) || 50;
            const cursor = req.query.cursor as string | undefined;

            const notifications = await prisma.pushNotification.findMany({
                take: limit + 1, // Fetch one extra to check if there's more
                ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
                orderBy: { createdAt: "desc" },
                select: {
                    id: true,
                    title: true,
                    body: true,
                    data: true,
                    sentCount: true,
                    failedCount: true,
                    totalCount: true,
                    sentBy: true,
                    createdAt: true,
                },
            });

            const hasMore = notifications.length > limit;
            const items = hasMore ? notifications.slice(0, limit) : notifications;
            const nextCursor = hasMore ? items[items.length - 1]?.id : null;

            res.json({
                items,
                nextCursor,
                hasMore,
            });
        } catch (error) {
            console.error("[/admin/push/history] error:", error);
            res.status(500).json({ error: "Failed to fetch notification history" });
        }
    });


    const orders = rows.map((lp) => {
        const meta = (lp.meta ?? {}) as any;
        const total = Number(meta.total_price ?? 0);
        const currency = typeof meta.currency === "string" ? meta.currency : "USD";
        return {
            id: String(meta.order_id ?? lp.id),
            status: "paid" as const,
            total: isFinite(total) ? total : 0,
            currency,
            createdAt: lp.createdAt.toISOString(),
            customerEmail: lp.user?.email,
        };
    });

    res.json(orders);
});

/** Order details */
r.get("/orders/:id", auth, adminOnly, async (req, res) => {
    const orderId = req.params.id;

    if (!orderId) {
        return res.status(400).json({ error: "Order ID is required" });
    }

    const loyaltyPoint = await prisma.loyaltyPoint.findFirst({
        where: {
            reason: "order_paid",
            meta: {
                path: ["order_id"],
                equals: orderId,
            },
        },
        include: { user: true },
    });

    if (!loyaltyPoint) {
        return res.status(404).json({ error: "Order not found" });
    }

    const meta = (loyaltyPoint.meta ?? {}) as any;
    const total = Number(meta.total_price ?? 0);
    const currency = typeof meta.currency === "string" ? meta.currency : "USD";

    res.json({
        id: String(meta.order_id ?? loyaltyPoint.id),
        status: "paid" as const,
        total: isFinite(total) ? total : 0,
        currency,
        createdAt: loyaltyPoint.createdAt.toISOString(),
        customerEmail: loyaltyPoint.user?.email,
        customerName: loyaltyPoint.user?.name,
        items: [], // Would need to fetch from Shopify if needed
        shippingAddress: meta.shipping_address,
        paymentStatus: meta.financial_status,
        notes: meta.notes,
    });
});

/** Cancel order */
r.post("/orders/:id/cancel", auth, adminOnly, async (req, res) => {
    const orderId = req.params.id;

    if (!orderId) {
        return res.status(400).json({ error: "Order ID is required" });
    }

    try {
        // Update the loyalty point to mark order as cancelled
        const loyaltyPoint = await prisma.loyaltyPoint.findFirst({
            where: {
                reason: "order_paid",
                meta: {
                    path: ["order_id"],
                    equals: orderId,
                },
            },
        });

        if (!loyaltyPoint) {
            return res.status(404).json({ error: "Order not found" });
        }

        // Create a new loyalty point entry to mark the order as cancelled
        const meta = (loyaltyPoint.meta ?? {}) as any;
        await prisma.loyaltyPoint.create({
            data: {
                userId: loyaltyPoint.userId,
                delta: 0,
                reason: "order_cancelled",
                meta: {
                    ...meta,
                    cancelled_at: new Date().toISOString(),
                },
            },
        });

        res.json({ ok: true });
    } catch (error) {
        console.error("[/admin/orders/:id/cancel] error:", error);
        res.status(500).json({ error: "Failed to cancel order" });
    }
});

/** Wishlist management */
r.get("/wishlist", auth, adminOnly, async (_req, res) => {
    const wishlistItems = await prisma.wishlistItem.findMany({
        include: {
            user: {
                select: {
                    id: true,
                    email: true,
                    name: true,
                },
            },
        },
        orderBy: { addedAt: 'desc' },
    });

    res.json({ wishlist: wishlistItems });
});

/** Loyalty program overview */
r.get("/loyalty/users", auth, adminOnly, async (_req, res) => {
    const users = await prisma.user.findMany({
        include: {
            loyalty: {
                orderBy: { createdAt: 'desc' },
            },
        },
    });

    const loyaltyUsers = users.map(user => {
        const points = user.loyalty || [];
        const totalEarned = points.filter(p => p.delta > 0).reduce((sum, p) => sum + p.delta, 0);
        const totalSpent = Math.abs(points.filter(p => p.delta < 0).reduce((sum, p) => sum + p.delta, 0));
        const totalPoints = points.reduce((sum, p) => sum + p.delta, 0);
        const orderCount = points.filter(p => p.reason === 'order_paid').length;
        const lastActivity = points.length > 0 && points[0] ? points[0].createdAt.toISOString() : user.createdAt.toISOString();

        return {
            id: user.id,
            email: user.email,
            name: user.name,
            totalPoints,
            totalEarned,
            totalSpent,
            lastActivity,
            orderCount,
        };
    });

    res.json(loyaltyUsers);
});

/** Loyalty statistics */
r.get("/loyalty/stats", auth, adminOnly, async (_req, res) => {
    const users = await prisma.user.count();

    const allPoints = await prisma.loyaltyPoint.findMany({
        select: { delta: true, reason: true, userId: true },
    });

    const totalPointsIssued = allPoints.filter(p => p.delta > 0).reduce((sum, p) => sum + p.delta, 0);
    const totalPointsRedeemed = Math.abs(allPoints.filter(p => p.delta < 0).reduce((sum, p) => sum + p.delta, 0));
    const averagePointsPerUser = users > 0 ? Math.round(totalPointsIssued / users) : 0;

    // Top earners
    const userPoints = new Map<string, { total: number; orders: number }>();
    allPoints.forEach(point => {
        const current = userPoints.get(point.userId) || { total: 0, orders: 0 };
        userPoints.set(point.userId, {
            total: current.total + point.delta,
            orders: current.orders + (point.reason === 'order_paid' ? 1 : 0),
        });
    });

    const topEarners = Array.from(userPoints.entries())
        .sort((a, b) => b[1].total - a[1].total)
        .slice(0, 10)
        .map(([userId, stats]) => ({ userId, ...stats }));

    // Get user details for top earners
    const topEarnersWithDetails = await Promise.all(
        topEarners.map(async (earner) => {
            const user = await prisma.user.findUnique({
                where: { id: earner.userId },
                select: { id: true, email: true, name: true },
            });
            return {
                id: user?.id || earner.userId,
                email: user?.email || 'Unknown',
                name: user?.name,
                totalPoints: earner.total,
                orderCount: earner.orders,
            };
        })
    );

    res.json({
        totalUsers: users,
        totalPointsIssued,
        totalPointsRedeemed,
        averagePointsPerUser,
        topEarners: topEarnersWithDetails,
    });
});

export default r;
