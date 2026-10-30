import type { Prisma } from "@prisma/client";
export type AppOrderLineItem = {
    shopifyLineItemId: string | null;
    title: string;
    quantity: number;
    unitPrice: string | null;
    sku: string | null;
    variantId: string | null;
};
export declare function buildAppOrderUpsertData(order: Record<string, unknown>): Prisma.AppOrderCreateInput | null;
/** Idempotent upsert by Shopify order ID. Returns true if an app order was written. */
export declare function upsertAppOrderFromWebhook(order: Record<string, unknown>): Promise<boolean>;
//# sourceMappingURL=appOrderSync.d.ts.map