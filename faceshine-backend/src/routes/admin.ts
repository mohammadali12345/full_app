import { Router } from "express";
import { prisma } from "../lib/prisma";
import { auth } from "../middleware/auth";
import { adminOnly } from "../middleware/adminOnly";
import { sendPush, type ExpoPushTicket } from "../lib/push";
import { sf } from "../lib/shopify";
import { validateBody } from "../middleware/validateBody";
import { adminPushBroadcastBody } from "../validation/bodies";
import { devInfo, opInfo, safeError } from "../lib/runtimeGuard";
import adminAppUsers from "./adminAppUsers";
import adminAppSales from "./adminAppSales";

const SHOPIFY_DOMAIN = process.env.SHOPIFY_STORE_DOMAIN!;
const API_VERSION = process.env.SHOPIFY_API_VERSION || "2023-10";
const ADMIN_TOKEN = process.env.SHOPIFY_ADMIN_TOKEN || "";
const ADMIN_API_URL = `https://${SHOPIFY_DOMAIN}/admin/api/${API_VERSION}`;

const r = Router();

function normalizeProductGid(raw: unknown): string | null {
    if (typeof raw !== "string") return null;
    const v = raw.trim();
    if (!v) return null;
    if (v.startsWith("gid://shopify/Product/")) return v;
    if (/^\d+$/.test(v)) return `gid://shopify/Product/${v}`;
    return null;
}

async function productExistsInShopify(productGid: string): Promise<boolean> {
    const query = `
        query ProductExists($id: ID!) {
            product(id: $id) { id }
        }
    `;
    const data = await sf<{ product: { id: string } | null }>(query, { id: productGid });
    return !!data.product?.id;
}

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
        console.error("Shopify Admin API HTTP error", { status: res.status, bodyLength: errorText.length });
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
        console.error("[/admin/products/sync] failed");
        res.status(500).json({ error: "Failed to sync products from Shopify" });
    }
});

/** Products list from Shopify */
r.get("/products", auth, adminOnly, async (req, res) => {
    try {
        const firstRaw = Number(req.query.first ?? req.query.limit ?? 20);
        const first = Number.isFinite(firstRaw) ? Math.min(Math.max(Math.floor(firstRaw), 1), 250) : 20;
        const afterCursor = typeof req.query.after === "string" && req.query.after.trim() ? req.query.after.trim() : null;
        const search = typeof req.query.search === "string" && req.query.search.trim() ? req.query.search.trim() : null;
        const storefrontOnly =
            req.query.storefrontOnly === "1" ||
            req.query.storefrontOnly === "true" ||
            req.query.forPush === "1" ||
            req.query.forPush === "true";

        /**
         * Push picker / mobile-aligned catalog: same Storefront `products` connection the app uses.
         * Excludes draft/archived (never returned here) and products not for sale on this storefront.
         */
        if (storefrontOnly) {
            const sfListQuery = `
                query StorefrontProductsForPushPicker($first: Int!, $after: String, $query: String) {
                    products(first: $first, after: $after, query: $query) {
                        edges {
                            node {
                                id
                                title
                                handle
                                availableForSale
                                priceRange {
                                    minVariantPrice {
                                        amount
                                        currencyCode
                                    }
                                }
                                images(first: 1) {
                                    edges {
                                        node {
                                            url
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
            const esc = search ? search.replace(/\\/g, "\\\\").replace(/"/g, '\\"') : "";
            const searchFilter =
                search && search.length
                    ? `available_for_sale:true title:*${esc}*`
                    : "available_for_sale:true";
            const data = await sf<{
                products: {
                    edges: Array<{
                        node: {
                            id: string;
                            title: string;
                            handle: string;
                            availableForSale: boolean;
                            priceRange: { minVariantPrice: { amount: string; currencyCode: string } };
                            images: { edges: Array<{ node: { url: string } }> };
                        };
                    }>;
                    pageInfo: { hasNextPage: boolean; endCursor: string | null };
                };
            }>(sfListQuery, {
                first,
                after: afterCursor,
                query: searchFilter,
            });

            const products = data.products.edges
                .map((e) => e.node)
                .filter((node) => node.availableForSale)
                .map((node) => {
                    const image = node.images?.edges?.[0]?.node?.url ?? null;
                    const price = parseFloat(node.priceRange?.minVariantPrice?.amount || "0");
                    return {
                        id: node.id,
                        title: node.title,
                        handle: node.handle,
                        image,
                        price,
                        sku: null as string | null,
                        inventory: null as number | null,
                        status: "active" as const,
                    };
                });

            res.json({
                products,
                pageInfo: {
                    hasNextPage: data.products.pageInfo.hasNextPage,
                    endCursor: data.products.pageInfo.endCursor ?? null,
                },
            });
            return;
        }

        const query = `
            query GetProducts($first: Int!, $after: String, $query: String) {
                products(first: $first, after: $after, query: $query) {
                    edges {
                        node {
                            id
                            title
                            handle
                            featuredImage {
                                url
                            }
                            publishedAt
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

        const data = await adminGraphQL<{
            products: {
                edges: Array<{
                    node: {
                        id: string;
                        title: string;
                        handle: string;
                        featuredImage: { url: string } | null;
                        publishedAt: string | null;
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
        }>(query, { first, after: afterCursor, query: search });

        const products = data.products.edges.map((edge: any) => {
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
                handle: edge.node.handle,
                image: edge.node.featuredImage?.url || null,
                price: price,
                sku: firstVariant?.sku || null,
                inventory: totalInventory,
                status: edge.node.publishedAt ? 'active' : 'draft',
            };
        });

        res.json({
            products,
            pageInfo: {
                hasNextPage: data.products.pageInfo.hasNextPage,
                endCursor: data.products.pageInfo.endCursor ?? null,
            },
        });
        return;
    } catch (err) {
        console.error("[/admin/products] failed");
        res.status(500).json({ error: "Failed to fetch products" });
    }
});

/** Collections list from Shopify */
r.get("/collections", auth, adminOnly, async (req, res) => {
    try {
        const firstRaw = Number(req.query.first ?? req.query.limit ?? 20);
        const first = Number.isFinite(firstRaw) ? Math.min(Math.max(Math.floor(firstRaw), 1), 250) : 20;
        const after = typeof req.query.after === "string" && req.query.after.trim() ? req.query.after.trim() : null;
        const search = typeof req.query.search === "string" && req.query.search.trim() ? req.query.search.trim() : null;
        const shopifyQuery = search ? `title:*${search.replace(/"/g, "").trim()}*` : null;

        const query = `
            query GetCollections($first: Int!, $after: String, $query: String) {
                collections(first: $first, after: $after, query: $query) {
                    edges {
                        node {
                            id
                            handle
                            title
                            image {
                                url
                            }
                            products(first: 1) {
                                edges {
                                    node {
                                        featuredImage {
                                            url
                                        }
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

        const data = await adminGraphQL<{
            collections: {
                edges: Array<{
                    node: {
                        id: string;
                        handle: string;
                        title: string;
                        image: { url: string } | null;
                        products: {
                            edges: Array<{ node: { featuredImage: { url: string } | null } }>;
                        };
                    };
                }>;
                pageInfo: { hasNextPage: boolean; endCursor: string };
            };
        }>(query, { first, after, query: shopifyQuery });

        let collections = data.collections.edges.map((e) => ({
            id: e.node.id,
            handle: e.node.handle,
            title: e.node.title,
            image:
                e.node.image?.url ||
                e.node.products?.edges?.[0]?.node?.featuredImage?.url ||
                null,
        }));
        let pageInfo: { hasNextPage: boolean; endCursor: string | null } = {
            hasNextPage: data.collections.pageInfo.hasNextPage,
            endCursor: data.collections.pageInfo.endCursor ?? null,
        };

        // Fallback for stores/API versions where GraphQL collection search can behave unexpectedly.
        if (collections.length === 0 && !after) {
            const params = new URLSearchParams();
            params.set("limit", String(Math.min(first, 250)));
            if (search) params.set("title", search);
            const restRes = await fetch(`${ADMIN_API_URL}/custom_collections.json?${params.toString()}`, {
                headers: {
                    "Content-Type": "application/json",
                    "X-Shopify-Access-Token": ADMIN_TOKEN,
                },
            });
            if (restRes.ok) {
                const restJson = (await restRes.json()) as {
                    custom_collections?: Array<{
                        id: number;
                        title: string;
                        handle: string;
                        image?: { src?: string | null } | null;
                    }>;
                };
                const rows = Array.isArray(restJson.custom_collections) ? restJson.custom_collections : [];
                collections = rows.map((c) => ({
                    id: `gid://shopify/Collection/${c.id}`,
                    title: c.title,
                    handle: c.handle,
                    image: c.image?.src || null,
                }));
                pageInfo = { hasNextPage: false, endCursor: null };
            }
        }

        res.json(
            {
                collections,
                pageInfo,
            }
        );
    } catch (err) {
        console.error("[/admin/collections] failed");
        res.status(500).json({ error: "Failed to fetch collections" });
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
        console.error("[/admin/users] failed");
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
        console.error("[/admin/users/:userId] delete failed");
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

/** Push: broadcast to all registered devices */
r.post("/push/broadcast", auth, adminOnly, validateBody(adminPushBroadcastBody), async (req, res) => {
    const { title, body, data } = req.body as { title: string; body: string; data?: Record<string, unknown> };
    const payloadData: Record<string, unknown> = data && typeof data === "object" ? { ...data } : {};
    const destination =
        typeof payloadData.destination === "string" ? payloadData.destination : undefined;
    const productId =
        typeof payloadData.productId === "string" ? payloadData.productId : undefined;
    const collectionHandle =
        typeof payloadData.collectionHandle === "string" ? payloadData.collectionHandle : undefined;

    opInfo("[admin.push/broadcast] incoming", {
        title,
        bodyPreview: body?.slice(0, 120),
        data: payloadData,
        destination,
        productId,
        collectionHandle,
    });

    if (payloadData.destination === "product") {
        const originalProductId = payloadData.productId;
        const normalized = normalizeProductGid(payloadData.productId);
        if (!normalized) {
            return res.status(400).json({
                error: "Invalid productId for product push. Expected Shopify Product GID.",
                details: {
                    destination: payloadData.destination,
                    productId: originalProductId ?? null,
                    normalizedProductId: null,
                    reason: "invalid_product_id_format",
                },
            });
        }

        let verificationResult: "exists" | "not_found" | "verification_error" = "verification_error";
        try {
            const exists = await productExistsInShopify(normalized);
            verificationResult = exists ? "exists" : "not_found";
        } catch (err) {
            safeError("[admin.push/broadcast] product verification failed", err);
            verificationResult = "verification_error";
        }

        if (verificationResult !== "exists") {
            opInfo("[push][product] verification_failed_but_sending", {
                originalProductId,
                normalizedProductId: normalized,
                verificationResult,
            });
        } else {
            opInfo("[push][product] verification_ok", {
                originalProductId,
                normalizedProductId: normalized,
                verificationResult,
            });
        }

        payloadData.productId = normalized;
        devInfo("[admin.push/broadcast] product payload validated", {
            originalProductId,
            normalizedProductId: normalized,
            verificationResult,
        });
    }

    const tokens = await prisma.deviceToken.findMany({
        where: {
            user: {
                pushNotificationsEnabled: true,
            },
        },
        select: {
            id: true,
            userId: true,
            platform: true,
            expoToken: true,
            createdAt: true,
        },
        orderBy: { createdAt: "desc" },
    });
    // Guard against stale duplicates: keep latest token per user + platform.
    const latestByUserPlatform = new Map<string, (typeof tokens)[number]>();
    for (const t of tokens) {
        const key = `${t.userId}:${t.platform}`;
        if (!latestByUserPlatform.has(key)) {
            latestByUserPlatform.set(key, t);
        }
    }
    const selectedTokens = Array.from(latestByUserPlatform.values());
    const expoTokens = selectedTokens.map((t) => t.expoToken);
    if (expoTokens.length === 0) {
        devInfo("[admin.push/broadcast] No devices registered (neither authenticated nor guest)");
        return res.json({ sent: 0, message: "No devices registered" });
    }

    devInfo(`[admin.push/broadcast] Sending to ${expoTokens.length} latest user-platform tokens`);

    const chunkSize = 90;
    const results: any[] = [];
    let successCount = 0;
    let errorCount = 0;

    for (let i = 0; i < selectedTokens.length; i += chunkSize) {
        const selectedBatch = selectedTokens.slice(i, i + chunkSize);
        const batch = selectedBatch.map((t) => t.expoToken);
        try {
            const resPush = await sendPush(batch, { title, body, data: payloadData });
            results.push(resPush);
            const tickets: ExpoPushTicket[] = Array.isArray(resPush.data) ? resPush.data : [];
            if (tickets.length === 0) {
                errorCount += batch.length;
            } else {
                for (let j = 0; j < tickets.length; j += 1) {
                    const t = tickets[j];
                    if (t?.status === "ok") {
                        successCount++;
                        continue;
                    }
                    errorCount++;
                    const failedToken = selectedBatch[j];
                    const expoError = t?.details?.error;
                    if (failedToken && expoError === "DeviceNotRegistered") {
                        await prisma.deviceToken.deleteMany({
                            where: { expoToken: failedToken.expoToken },
                        });
                    }
                }
                if (tickets.length < batch.length) {
                    errorCount += batch.length - tickets.length;
                }
            }
        } catch (e) {
            results.push({ error: (e as Error).message, batchSize: batch.length });
            errorCount += batch.length;
        }
    }

    devInfo(
        `[admin.push/broadcast] done: ${successCount} delivered, ${errorCount} failed (check response.results for Expo ticket errors)`
    );

    res.json({
        sent: successCount,
        failed: errorCount,
        total: expoTokens.length,
        results,
    });
});

/** Push: history placeholder (no PushNotification model yet) */
r.get("/push/history", auth, adminOnly, async (_req, res) => {
    res.json([]);
});

/** Orders list (derived from loyaltyPoint "order_paid") */
r.get("/orders", auth, adminOnly, async (_req, res) => {
    const rows = await prisma.loyaltyPoint.findMany({
        where: { reason: "order_paid" },
        include: { user: true },
        orderBy: { createdAt: "desc" },
        take: 500,
    });
    devInfo("[/admin/orders] source", {
        source: "db:loyaltyPoint.reason=order_paid",
        rowsLength: rows.length,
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
    devInfo("[/admin/orders] mapped", {
        mappedOrdersLength: orders.length,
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
        console.error("[/admin/orders/:id/cancel] failed");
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

r.use(adminAppUsers);
r.use(adminAppSales);

export default r;
