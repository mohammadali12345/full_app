"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildAppOrderUpsertData = buildAppOrderUpsertData;
exports.upsertAppOrderFromWebhook = upsertAppOrderFromWebhook;
const prisma_1 = require("./prisma");
const appUsers_1 = require("./appUsers");
const runtimeGuard_1 = require("./runtimeGuard");
function pickMoneyAmount(order) {
    const pick = (v) => typeof v === "number" ? String(v) : typeof v === "string" ? v : undefined;
    const candidates = [
        order.total_price,
        order.current_total_price,
        order.total_price_set?.shop_money
            ?.amount,
        order.current_total_price_set
            ?.shop_money?.amount,
    ]
        .map(pick)
        .filter(Boolean);
    return candidates[0] ?? "0";
}
function parseOrderCreatedAt(order) {
    const raw = order.created_at ?? order.processed_at;
    if (typeof raw !== "string" || !raw.trim())
        return null;
    const d = new Date(raw);
    return Number.isFinite(d.getTime()) ? d : null;
}
function mapLineItems(order) {
    const items = order.line_items;
    if (!Array.isArray(items))
        return [];
    return items.map((li) => ({
        shopifyLineItemId: li.id != null ? String(li.id) : null,
        title: typeof li.title === "string" ? li.title : String(li.name ?? "Item"),
        quantity: Number(li.quantity) > 0 ? Number(li.quantity) : 1,
        unitPrice: typeof li.price === "string"
            ? li.price
            : typeof li.price === "number"
                ? String(li.price)
                : null,
        sku: typeof li.sku === "string" ? li.sku : null,
        variantId: li.variant_id != null
            ? String(li.variant_id)
            : li.admin_graphql_api_id != null
                ? String(li.admin_graphql_api_id)
                : null,
    }));
}
function shopifyCustomerGidFromOrder(order) {
    const c = order.customer;
    if (c?.id == null)
        return null;
    if (typeof c.id === "string" && c.id.startsWith("gid://"))
        return c.id;
    return `gid://shopify/Customer/${c.id}`;
}
function buildAppOrderUpsertData(order) {
    if (!(0, appUsers_1.isMobileAppOrder)(order)) {
        return null;
    }
    const shopifyOrderId = order.id != null ? String(order.id) : "";
    if (!shopifyOrderId)
        return null;
    const customer = (order.customer ?? {});
    const customerName = [customer.first_name, customer.last_name].filter(Boolean).join(" ").trim() ||
        null;
    const customerEmail = (typeof order.email === "string" && order.email.trim()) ||
        (typeof order.contact_email === "string" && order.contact_email.trim()) ||
        (typeof customer.email === "string" && customer.email.trim()) ||
        null;
    const currency = (typeof order.currency === "string" && order.currency) ||
        order.presentment_currency ||
        "USD";
    return {
        shopifyOrderId,
        orderNumber: typeof order.order_number === "number"
            ? order.order_number
            : order.order_number != null
                ? parseInt(String(order.order_number), 10) || null
                : null,
        orderName: typeof order.name === "string"
            ? order.name
            : order.order_number != null
                ? `#${order.order_number}`
                : null,
        source: appUsers_1.FACE_SHINE_APP_SOURCE,
        customerName,
        customerEmail: customerEmail?.toLowerCase() ?? null,
        shopifyCustomerId: shopifyCustomerGidFromOrder(order),
        totalAmount: pickMoneyAmount(order),
        currency,
        financialStatus: typeof order.financial_status === "string"
            ? order.financial_status
            : null,
        fulfillmentStatus: typeof order.fulfillment_status === "string"
            ? order.fulfillment_status
            : null,
        orderCreatedAt: parseOrderCreatedAt(order),
        lineItems: mapLineItems(order),
    };
}
/** Idempotent upsert by Shopify order ID. Returns true if an app order was written. */
async function upsertAppOrderFromWebhook(order) {
    const data = buildAppOrderUpsertData(order);
    if (!data)
        return false;
    const shopifyOrderId = String(data.shopifyOrderId);
    await prisma_1.prisma.appOrder.upsert({
        where: { shopifyOrderId },
        create: { ...data, shopifyOrderId },
        update: {
            orderNumber: data.orderNumber ?? null,
            orderName: data.orderName ?? null,
            customerName: data.customerName ?? null,
            customerEmail: data.customerEmail ?? null,
            shopifyCustomerId: data.shopifyCustomerId ?? null,
            totalAmount: data.totalAmount,
            currency: data.currency ?? "USD",
            financialStatus: data.financialStatus ?? null,
            fulfillmentStatus: data.fulfillmentStatus ?? null,
            orderCreatedAt: data.orderCreatedAt ?? null,
            lineItems: data.lineItems,
            source: data.source ?? appUsers_1.FACE_SHINE_APP_SOURCE,
        },
    });
    (0, runtimeGuard_1.devInfo)("[appOrder] upserted", { shopifyOrderId: data.shopifyOrderId });
    return true;
}
//# sourceMappingURL=appOrderSync.js.map