import type { Prisma } from "@prisma/client";

/**
 * Ledger rows store `meta.order_id` exactly as Shopify sent it: a JSON **number** for real webhook orders
 * (REST `order.id`), while older/manual rows may hold a string. A JSON-path `equals` on Postgres compares
 * type and value, so a string never matches a number. Match both representations.
 */
export function orderIdMetaWhere(orderId: string | number): Prisma.LoyaltyPointWhereInput {
    const asString = String(orderId).trim();
    const filters: Prisma.LoyaltyPointWhereInput[] = [{ meta: { path: ["order_id"], equals: asString } }];
    if (/^\d+$/.test(asString)) {
        const asNumber = Number(asString);
        if (Number.isSafeInteger(asNumber)) filters.push({ meta: { path: ["order_id"], equals: asNumber } });
    }
    return { OR: filters };
}
