import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { FACE_SHINE_APP_SOURCE, isMobileAppOrder } from "./appUsers";
import { devInfo } from "./runtimeGuard";

export type AppOrderLineItem = {
  shopifyLineItemId: string | null;
  title: string;
  quantity: number;
  unitPrice: string | null;
  sku: string | null;
  variantId: string | null;
};

function pickMoneyAmount(order: Record<string, unknown>): string {
  const pick = (v: unknown) =>
    typeof v === "number" ? String(v) : typeof v === "string" ? v : undefined;
  const candidates = [
    order.total_price,
    order.current_total_price,
    (order.total_price_set as { shop_money?: { amount?: string } })?.shop_money
      ?.amount,
    (order.current_total_price_set as { shop_money?: { amount?: string } })
      ?.shop_money?.amount,
  ]
    .map(pick)
    .filter(Boolean) as string[];
  return candidates[0] ?? "0";
}

function parseOrderCreatedAt(order: Record<string, unknown>): Date | null {
  const raw = order.created_at ?? order.processed_at;
  if (typeof raw !== "string" || !raw.trim()) return null;
  const d = new Date(raw);
  return Number.isFinite(d.getTime()) ? d : null;
}

function mapLineItems(order: Record<string, unknown>): AppOrderLineItem[] {
  const items = order.line_items;
  if (!Array.isArray(items)) return [];
  return items.map((li: Record<string, unknown>) => ({
    shopifyLineItemId:
      li.id != null ? String(li.id) : null,
    title: typeof li.title === "string" ? li.title : String(li.name ?? "Item"),
    quantity: Number(li.quantity) > 0 ? Number(li.quantity) : 1,
    unitPrice:
      typeof li.price === "string"
        ? li.price
        : typeof li.price === "number"
          ? String(li.price)
          : null,
    sku: typeof li.sku === "string" ? li.sku : null,
    variantId:
      li.variant_id != null
        ? String(li.variant_id)
        : li.admin_graphql_api_id != null
          ? String(li.admin_graphql_api_id)
          : null,
  }));
}

function shopifyCustomerGidFromOrder(order: Record<string, unknown>): string | null {
  const c = order.customer as { id?: number | string } | undefined;
  if (c?.id == null) return null;
  if (typeof c.id === "string" && c.id.startsWith("gid://")) return c.id;
  return `gid://shopify/Customer/${c.id}`;
}

export function buildAppOrderUpsertData(
  order: Record<string, unknown>
): Prisma.AppOrderCreateInput | null {
  if (!isMobileAppOrder(order as Parameters<typeof isMobileAppOrder>[0])) {
    return null;
  }

  const shopifyOrderId = order.id != null ? String(order.id) : "";
  if (!shopifyOrderId) return null;

  const customer = (order.customer ?? {}) as {
    first_name?: string;
    last_name?: string;
    email?: string;
  };
  const customerName =
    [customer.first_name, customer.last_name].filter(Boolean).join(" ").trim() ||
    null;
  const customerEmail =
    (typeof order.email === "string" && order.email.trim()) ||
    (typeof order.contact_email === "string" && order.contact_email.trim()) ||
    (typeof customer.email === "string" && customer.email.trim()) ||
    null;

  const currency =
    (typeof order.currency === "string" && order.currency) ||
    (order.presentment_currency as string | undefined) ||
    "USD";

  return {
    shopifyOrderId,
    orderNumber:
      typeof order.order_number === "number"
        ? order.order_number
        : order.order_number != null
          ? parseInt(String(order.order_number), 10) || null
          : null,
    orderName:
      typeof order.name === "string"
        ? order.name
        : order.order_number != null
          ? `#${order.order_number}`
          : null,
    source: FACE_SHINE_APP_SOURCE,
    customerName,
    customerEmail: customerEmail?.toLowerCase() ?? null,
    shopifyCustomerId: shopifyCustomerGidFromOrder(order),
    totalAmount: pickMoneyAmount(order),
    currency,
    financialStatus:
      typeof order.financial_status === "string"
        ? order.financial_status
        : null,
    fulfillmentStatus:
      typeof order.fulfillment_status === "string"
        ? order.fulfillment_status
        : null,
    orderCreatedAt: parseOrderCreatedAt(order),
    lineItems: mapLineItems(order) as unknown as Prisma.InputJsonValue,
  };
}

/** Idempotent upsert by Shopify order ID. Returns true if an app order was written. */
export async function upsertAppOrderFromWebhook(
  order: Record<string, unknown>
): Promise<boolean> {
  const data = buildAppOrderUpsertData(order);
  if (!data) return false;

  const shopifyOrderId = String(data.shopifyOrderId);
  await prisma.appOrder.upsert({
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
      source: data.source ?? FACE_SHINE_APP_SOURCE,
    },
  });

  devInfo("[appOrder] upserted", { shopifyOrderId: data.shopifyOrderId });
  return true;
}
