/**
 * FaceShine ADMIN PREVIEW guard — preloaded with `node -r` in front of the production backend code.
 * It never ships: the production server is started without it.
 *
 * Guarantees (the process exits if any precondition fails):
 *  1. The database is the local preview cluster (127.0.0.1:5434/faceshine_admin_preview), never production.
 *  2. No production secrets are present (Shopify Admin token, webhook secret, Expo access token, debug flags).
 *  3. Every server listens on 127.0.0.1 only.
 *  4. Outbound HTTP is intercepted:
 *     - Expo push send/receipts  -> answered locally with fake tickets. NOTHING is delivered to any phone.
 *     - Shopify Storefront API   -> read-only queries pass through; any GraphQL mutation is refused.
 *     - Shopify Admin API        -> never contacted. Read queries for products/collections are answered
 *                                   from the Storefront API (read-only); everything else is refused.
 *     - Any other host           -> refused.
 */
"use strict";
const net = require("node:net");

function die(msg) {
    console.error(`\n[preview-guard] REFUSING TO START: ${msg}\n`);
    process.exit(1);
}

const dbUrl = process.env.DATABASE_URL || "";
if (!/^postgresql:\/\/preview@127\.0\.0\.1:5434\/faceshine_admin_preview(\?|$)/.test(dbUrl)) {
    die("DATABASE_URL is not the local admin preview database (127.0.0.1:5434/faceshine_admin_preview).");
}
if (process.env.NODE_ENV === "production") die("NODE_ENV=production is not allowed in preview.");
for (const v of [
    "SHOPIFY_ADMIN_TOKEN",
    "SHOPIFY_WEBHOOK_SECRET",
    "EXPO_ACCESS_TOKEN",
    "SKIP_HMAC",
    "ALLOW_NONPAID",
    "ENABLE_DEBUG_ROUTES",
]) {
    if (process.env[v]) die(`${v} must not be set in preview.`);
}

// 3) Loopback only, whatever host the app asks for.
const origListen = net.Server.prototype.listen;
net.Server.prototype.listen = function patchedListen(...args) {
    if (typeof args[0] === "number" || typeof args[0] === "string") {
        if (typeof args[1] === "string") args[1] = "127.0.0.1";
        else args.splice(1, 0, "127.0.0.1");
    } else if (args[0] && typeof args[0] === "object") {
        args[0] = { ...args[0], host: "127.0.0.1" };
    }
    return origListen.apply(this, args);
};

// 4) Outbound HTTP.
const realFetch = globalThis.fetch;
const SHOP = (process.env.SHOPIFY_STORE_DOMAIN || "").toLowerCase();
const stats = { pushMocked: 0, storefrontReads: 0, refused: 0 };
globalThis.__previewGuardStats = stats;

const json = (obj, status = 200) =>
    new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json" } });

function refuse(what) {
    stats.refused++;
    console.warn(`[preview-guard] refused outbound call: ${what}`);
    return Promise.reject(new Error(`Blocked by admin preview guard: ${what}`));
}

function isMutation(query) {
    return /^\s*mutation\b/m.test(String(query || "").replace(/#[^\n]*/g, ""));
}

async function storefront(query, variables) {
    stats.storefrontReads++;
    const res = await realFetch(`https://${SHOP}/api/2023-10/graphql.json`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "X-Shopify-Storefront-Access-Token": process.env.SHOPIFY_STOREFRONT_TOKEN || "",
        },
        body: JSON.stringify({ query, variables }),
    });
    const body = await res.json();
    if (body.errors?.length) throw new Error(`Storefront: ${body.errors[0].message}`);
    return body.data;
}

/** Admin GraphQL reads answered from the (read-only) Storefront API, shaped like Admin responses. */
async function adminFromStorefront(query, variables) {
    if (/\bcollections\s*\(/.test(query)) {
        const d = await storefront(
            `query($first:Int!,$after:String,$query:String){collections(first:$first,after:$after,query:$query){
               edges{node{id handle title image{url} products(first:1){edges{node{featuredImage{url}}}}}}
               pageInfo{hasNextPage endCursor}}}`,
            { first: variables.first ?? 20, after: variables.after ?? null, query: variables.query ?? null }
        );
        return { data: d };
    }
    if (/\bproducts\s*\(/.test(query)) {
        const d = await storefront(
            `query($first:Int!,$after:String,$query:String){products(first:$first,after:$after,query:$query){
               edges{node{id title handle featuredImage{url} publishedAt
                 variants(first:100){edges{node{id price{amount} sku availableForSale}}}}}
               pageInfo{hasNextPage endCursor}}}`,
            { first: Math.min(variables.first ?? 20, 100), after: variables.after ?? null, query: variables.query ?? null }
        );
        return {
            data: {
                products: {
                    pageInfo: d.products.pageInfo,
                    edges: d.products.edges.map((e) => ({
                        node: {
                            ...e.node,
                            // Inventory needs the Admin API, which preview never calls: reported as not tracked.
                            tracksInventory: false,
                            totalInventory: null,
                            variants: {
                                edges: e.node.variants.edges.map((v) => ({
                                    node: {
                                        id: v.node.id,
                                        price: v.node.price?.amount ?? "0",
                                        sku: v.node.sku,
                                        // Inventory needs the Admin API, which preview never calls: null = unknown.
                                        inventoryQuantity: null,
                                        inventoryPolicy: "DENY",
                                    },
                                })),
                            },
                        },
                    })),
                },
            },
        };
    }
    if (/\bcustomer\s*\(/.test(query)) return { data: { customer: null } };
    return null;
}

globalThis.fetch = async function guardedFetch(input, init = {}) {
    const url = new URL(typeof input === "string" ? input : input.url ?? String(input));
    const host = url.hostname.toLowerCase();
    const bodyText = typeof init.body === "string" ? init.body : "";

    // Expo push: never contacted.
    if (host === "exp.host") {
        if (url.pathname.endsWith("/push/send")) {
            const msgs = JSON.parse(bodyText || "[]");
            stats.pushMocked += msgs.length;
            console.log(`[preview-guard] push MOCKED: ${msgs.length} message(s), nothing delivered`);
            return json({
                data: msgs.map((m, i) =>
                    /Unregistered/i.test(m.to)
                        ? { status: "error", message: "preview: device not registered", details: { error: "DeviceNotRegistered" } }
                        : { status: "ok", id: `preview-ticket-${Date.now().toString(36)}-${i}` }
                ),
            });
        }
        if (url.pathname.endsWith("/push/getReceipts")) {
            const { ids = [] } = JSON.parse(bodyText || "{}");
            return json({ data: Object.fromEntries(ids.map((id) => [id, { status: "ok" }])) });
        }
        return refuse(`exp.host${url.pathname}`);
    }

    if (SHOP && host === SHOP) {
        let payload = {};
        try {
            payload = JSON.parse(bodyText || "{}");
        } catch {
            /* not JSON */
        }
        if (isMutation(payload.query)) return refuse(`Shopify mutation on ${url.pathname}`);

        if (/^\/api\/[^/]+\/graphql\.json$/.test(url.pathname)) {
            stats.storefrontReads++;
            return realFetch(input, init); // Storefront read-only query
        }
        if (/^\/admin\/api\/[^/]+\/graphql\.json$/.test(url.pathname)) {
            const answer = await adminFromStorefront(String(payload.query || ""), payload.variables || {});
            return answer ? json(answer) : refuse("Shopify Admin GraphQL query not supported in preview");
        }
        if (/^\/admin\/api\/[^/]+\/custom_collections\.json$/.test(url.pathname)) return json({ custom_collections: [] });
        if (/^\/admin\/api\/[^/]+\/files\.json$/.test(url.pathname)) return json({ files: [] });
        return refuse(`Shopify ${init.method || "GET"} ${url.pathname}`);
    }

    return refuse(`${init.method || "GET"} ${host}${url.pathname}`);
};

console.log(
    "[preview-guard] active: DB=127.0.0.1:5434/faceshine_admin_preview, loopback only, push mocked, Shopify read-only"
);
