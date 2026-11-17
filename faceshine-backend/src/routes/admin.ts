import { Router } from "express";
import type { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { auth } from "../middleware/auth";
import { adminOnly } from "../middleware/adminOnly";
import { sendPush, type ExpoPushTicket } from "../lib/push";
import { checkBroadcastReceipts, historyRow, type BroadcastTicket } from "../lib/pushHistory";
import { sf } from "../lib/shopify";
import { validateBody } from "../middleware/validateBody";
import { adminPushBroadcastBody } from "../validation/bodies";
import { devInfo, opInfo, safeError } from "../lib/runtimeGuard";
import { GUEST_USER_EMAIL, notDeletedAccountWhere } from "../lib/appUsers";
import { selectBroadcastTokens } from "../lib/pushTargets";
import {
    broadcastFingerprint,
    broadcastState,
    findByIdempotencyKey,
    findRecentDuplicate,
    IDEMPOTENCY_WINDOW_MS,
    releaseBroadcastLock,
    tryAcquireBroadcastLock,
    validIdempotencyKey,
} from "../lib/broadcastGuard";
import adminAppUsers from "./adminAppUsers";
import adminAppSales from "./adminAppSales";
import adminPushTest from "./adminPushTest";
import adminOverview from "./adminOverview";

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

    // Refuse accounts whose removal breaks the service: admins (lock-out) and the shared guest
    // account (it owns every signed-out device; deleting it would drop them from broadcasts).
    const target = await prisma.user.findUnique({ where: { id: userId }, select: { role: true, email: true } });
    if (!target) return res.status(404).json({ error: "User not found" });
    if (target.role === "ADMIN") {
        return res.status(400).json({ code: "ADMIN_ACCOUNT", error: "Admin accounts cannot be deleted from the admin panel." });
    }
    if (target.email === GUEST_USER_EMAIL) {
        return res
            .status(400)
            .json({ code: "GUEST_ACCOUNT", error: "The shared guest account holds every signed-out device and cannot be deleted." });
    }

    try {
        await prisma.user.delete({
            where: { id: userId },
        });
        opInfo("[admin.users] deleted", { userId, by: (req as { userId?: string }).userId ?? null });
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

/** Devices a broadcast goes to right now: opted-in, not deleted, each token once. */
async function broadcastRecipients() {
    const tokens = await prisma.deviceToken.findMany({
        where: {
            // NULL-safe "not deleted": customers without a name were excluded before.
            user: { AND: [{ pushNotificationsEnabled: true }, notDeletedAccountWhere()] },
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
    // Every registered device once: guests and customers with several phones are all included.
    return selectBroadcastTokens(tokens);
}

/** Recent history rows (for idempotency keys and the duplicate guard). */
async function recentBroadcastRows() {
    const since = new Date(Date.now() - IDEMPOTENCY_WINDOW_MS);
    const rows = await prisma.pushNotification.findMany({
        where: { createdAt: { gte: since } },
        orderBy: { createdAt: "desc" },
        take: 500,
    });
    return rows.filter((row: { createdAt: Date }) => row.createdAt.getTime() >= since.getTime());
}

/** Stored outcome of a broadcast, in the same shape as a fresh send. */
function broadcastResult(row: {
    id: string;
    createdAt: Date;
    data: unknown;
    sentCount: number;
    failedCount: number;
    totalCount: number;
}) {
    const d = (row.data && typeof row.data === "object" ? row.data : {}) as {
        ticketErrors?: Record<string, number>;
        removedDeadTokens?: number;
    };
    return {
        id: row.id,
        state: broadcastState(row),
        sent: row.sentCount,
        failed: row.failedCount,
        total: row.totalCount,
        partial: row.sentCount > 0 && row.failedCount > 0,
        ticketErrors: d.ticketErrors ?? {},
        removedDeadTokens: d.removedDeadTokens ?? 0,
        sentAt: row.createdAt.toISOString(),
    };
}

/**
 * Push: who a broadcast would reach right now. Read-only; used by the admin confirmation dialog.
 * The audience selector in the admin does not filter recipients: every opted-in device is included.
 */
r.get("/push/broadcast/preview", auth, adminOnly, async (_req, res) => {
    try {
        const recipients = await broadcastRecipients();
        const guestUser = await prisma.user.findUnique({ where: { email: GUEST_USER_EMAIL }, select: { id: true } });
        const byPlatform: Record<string, number> = {};
        let guests = 0;
        for (const t of recipients) {
            byPlatform[t.platform] = (byPlatform[t.platform] ?? 0) + 1;
            if (guestUser && t.userId === guestUser.id) guests++;
        }
        const optedOutDevices = await prisma.deviceToken.count({
            where: { user: { pushNotificationsEnabled: false } },
        });
        res.json({
            recipients: recipients.length,
            byPlatform,
            guestDevices: guests,
            customerDevices: recipients.length - guests,
            excludedOptedOutDevices: optedOutDevices,
            audienceFiltering: false,
            note: "Every opted-in device receives a broadcast, including guests (not signed in). The audience setting is only a label.",
        });
    } catch (err) {
        safeError("[admin.push/broadcast/preview] failed", err);
        res.status(500).json({ error: "Could not count recipients" });
    }
});

/** Push: broadcast to all registered devices (once per idempotency key; never two at the same time) */
r.post("/push/broadcast", auth, adminOnly, validateBody(adminPushBroadcastBody), async (req, res) => {
    const { title, body, data, allowRepeat } = req.body as {
        title: string;
        body: string;
        data?: Record<string, unknown>;
        idempotencyKey?: string;
        allowRepeat?: boolean;
    };
    const idempotencyKey =
        validIdempotencyKey(req.body?.idempotencyKey) ?? validIdempotencyKey(req.get("Idempotency-Key"));

    // Synchronous, before any await: a second request arriving meanwhile is refused, never queued.
    if (!tryAcquireBroadcastLock()) {
        opInfo("[admin.push/broadcast] refused: another broadcast is in progress", {});
        return res.status(409).json({
            code: "BROADCAST_IN_PROGRESS",
            error: "Another broadcast is being sent right now. Nothing new was sent. Check the history in a minute.",
        });
    }

    let historyId: string | null = null;
    try {
        const payloadData: Record<string, unknown> = data && typeof data === "object" ? { ...data } : {};
        // "category" is a label. Published app versions read data.category as a collection handle and
        // opened an empty collection, so the label travels as notificationCategory instead.
        if (typeof payloadData.category === "string") {
            if (typeof payloadData.notificationCategory !== "string") {
                payloadData.notificationCategory = payloadData.category;
            }
            delete payloadData.category;
        }
        const destination = typeof payloadData.destination === "string" ? payloadData.destination : undefined;
        const productId = typeof payloadData.productId === "string" ? payloadData.productId : undefined;
        const collectionHandle =
            typeof payloadData.collectionHandle === "string" ? payloadData.collectionHandle : undefined;

        opInfo("[admin.push/broadcast] incoming", {
            title,
            bodyPreview: body?.slice(0, 120),
            data: payloadData,
            destination,
            productId,
            collectionHandle,
            hasIdempotencyKey: Boolean(idempotencyKey),
            allowRepeat: Boolean(allowRepeat),
        });

        // 1) Same key again (double-click, retry after a timeout): never send twice.
        const recent = await recentBroadcastRows();
        if (idempotencyKey) {
            const previous = findByIdempotencyKey(recent, idempotencyKey);
            if (previous) {
                const state = broadcastState(previous);
                opInfo("[admin.push/broadcast] idempotent replay", { id: previous.id, state });
                if (state === "sending") {
                    return res.status(409).json({
                        code: "BROADCAST_IN_PROGRESS",
                        id: previous.id,
                        error: "This broadcast is still being sent. Nothing new was sent.",
                    });
                }
                return res.json({ ...broadcastResult(previous), replayed: true });
            }
        }

        // 2) Same content recently (any client, with or without a key): needs explicit confirmation.
        const fingerprint = broadcastFingerprint(title, body, payloadData);
        if (!allowRepeat) {
            const dup = findRecentDuplicate(recent, fingerprint);
            if (dup) {
                opInfo("[admin.push/broadcast] refused: duplicate content", { id: dup.id });
                return res.status(409).json({
                    code: "DUPLICATE_BROADCAST",
                    id: dup.id,
                    sentAt: dup.createdAt.toISOString(),
                    state: broadcastState(dup),
                    error:
                        "The same notification was already sent in the last 30 minutes. Nothing was sent. " +
                        "Confirm explicitly if you really want to send it again.",
                });
            }
        }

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

            opInfo(
                verificationResult === "exists"
                    ? "[push][product] verification_ok"
                    : "[push][product] verification_failed_but_sending",
                { originalProductId, normalizedProductId: normalized, verificationResult }
            );
            payloadData.productId = normalized;
        }

        const selectedTokens = await broadcastRecipients();
        if (selectedTokens.length === 0) {
            devInfo("[admin.push/broadcast] No devices registered (neither authenticated nor guest)");
            return res.json({ sent: 0, failed: 0, total: 0, message: "No devices registered" });
        }

        // 3) Record the broadcast BEFORE sending, so a retry finds it by key or content.
        //    If it cannot be recorded, nothing is sent.
        const baseData = { payload: payloadData, idempotencyKey, fingerprint, audience: "all" };
        try {
            const row = await prisma.pushNotification.create({
                data: {
                    title,
                    body,
                    data: { ...baseData, state: "sending" } as Prisma.InputJsonValue,
                    sentCount: 0,
                    failedCount: 0,
                    totalCount: selectedTokens.length,
                    sentBy: (req as { userId?: string }).userId ?? null,
                },
                select: { id: true },
            });
            historyId = row.id;
        } catch (historyErr) {
            safeError("[admin.push/broadcast] history save failed; not sending", historyErr);
            return res.status(500).json({ error: "Could not record the broadcast, so nothing was sent. Try again." });
        }

        devInfo(`[admin.push/broadcast] Sending to ${selectedTokens.length} registered devices`);

        const chunkSize = 90;
        let successCount = 0;
        let errorCount = 0;
        // Ticket ids (with the device row id, never the token) so delivery receipts can be checked later.
        const tickets: BroadcastTicket[] = [];
        const ticketErrors: Record<string, number> = {};
        let removedDeadTokens = 0;

        for (let i = 0; i < selectedTokens.length; i += chunkSize) {
            const selectedBatch = selectedTokens.slice(i, i + chunkSize);
            const batch = selectedBatch.map((t) => t.expoToken);
            try {
                const resPush = await sendPush(batch, { title, body, data: payloadData });
                const batchTickets: ExpoPushTicket[] = Array.isArray(resPush.data) ? resPush.data : [];
                if (batchTickets.length === 0) {
                    errorCount += batch.length;
                    ticketErrors.NoTicket = (ticketErrors.NoTicket ?? 0) + batch.length;
                } else {
                    for (let j = 0; j < batchTickets.length; j += 1) {
                        const t = batchTickets[j];
                        const device = selectedBatch[j];
                        if (t?.status === "ok") {
                            successCount++;
                            if (device) tickets.push({ id: t.id, deviceId: device.id, platform: device.platform });
                            continue;
                        }
                        errorCount++;
                        const expoError = (t?.status === "error" && t.details?.error) || "Unknown";
                        ticketErrors[expoError] = (ticketErrors[expoError] ?? 0) + 1;
                        if (device && expoError === "DeviceNotRegistered") {
                            const del = await prisma.deviceToken.deleteMany({ where: { id: device.id } });
                            removedDeadTokens += del.count;
                        }
                    }
                    if (batchTickets.length < batch.length) {
                        errorCount += batch.length - batchTickets.length;
                        ticketErrors.NoTicket = (ticketErrors.NoTicket ?? 0) + batch.length - batchTickets.length;
                    }
                }
            } catch (e) {
                safeError("[admin.push/broadcast] batch failed", e);
                errorCount += batch.length;
                const code = isTimeoutError(e) ? "RequestTimedOut" : "RequestFailed";
                ticketErrors[code] = (ticketErrors[code] ?? 0) + batch.length;
            }
        }

        const state = successCount > 0 ? "sent" : "failed";
        opInfo("[admin.push/broadcast] done", {
            id: historyId,
            state,
            accepted: successCount,
            failed: errorCount,
            total: selectedTokens.length,
            ticketErrors,
            removedDeadTokens,
        });

        try {
            await prisma.pushNotification.update({
                where: { id: historyId },
                data: {
                    data: { ...baseData, state, tickets, ticketErrors, removedDeadTokens } as Prisma.InputJsonValue,
                    sentCount: successCount,
                    failedCount: errorCount,
                },
            });
        } catch (historyErr) {
            // The row still blocks a resend (stays "sending", later reported as interrupted).
            safeError("[admin.push/broadcast] history update failed", historyErr);
        }

        // "sent" = accepted by Expo (tickets ok). Delivery to Apple/Google is known only from receipts.
        res.json({
            id: historyId,
            state,
            sent: successCount,
            failed: errorCount,
            total: selectedTokens.length,
            partial: successCount > 0 && errorCount > 0,
            ticketErrors,
            removedDeadTokens,
            note: "Accepted by Expo. Check delivery receipts after about 15 minutes.",
        });
    } catch (err) {
        safeError("[admin.push/broadcast] failed", err);
        if (!res.headersSent) {
            res.status(500).json({
                id: historyId,
                error: historyId
                    ? "The broadcast stopped part-way. Check the history before trying again; it will not be resent automatically."
                    : "Broadcast failed before anything was sent.",
            });
        }
    } finally {
        releaseBroadcastLock();
    }
});

function isTimeoutError(e: unknown): boolean {
    const name = (e as { name?: unknown })?.name;
    const message = e instanceof Error ? e.message : String(e);
    return name === "TimeoutError" || name === "AbortError" || /timed out|timeout/i.test(message);
}

/** Push: broadcast history, newest first (fields kept compatible with the admin table). */
r.get("/push/history", auth, adminOnly, async (req, res) => {
    try {
        const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit ?? "50"), 10) || 50));
        const rows = await prisma.pushNotification.findMany({ orderBy: { createdAt: "desc" }, take: limit });
        res.json(rows.map(historyRow));
    } catch (err) {
        safeError("[admin.push/history] failed", err);
        res.status(500).json({ error: "Failed to load push history" });
    }
});

/** Push: check Expo delivery receipts for one broadcast; removes devices Apple/Google report as gone. */
r.post("/push/history/:id/receipts", auth, adminOnly, async (req, res) => {
    try {
        const result = await checkBroadcastReceipts(String(req.params.id));
        if (!result) return res.status(404).json({ error: "Broadcast not found" });
        res.json(result);
    } catch (err) {
        safeError("[admin.push/receipts] failed", err);
        res.status(502).json({ error: "Could not fetch delivery receipts from Expo. Try again later." });
    }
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

/**
 * User loyalty details. Registered after /loyalty/users and /loyalty/stats: as the first /loyalty/* route
 * it matched "users" and "stats" as a user id, so both overview endpoints answered 404.
 */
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

r.use(adminOverview);
r.use(adminAppUsers);
r.use(adminAppSales);
r.use(adminPushTest);

export default r;
