import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { orderIdMetaWhere } from "./orderMeta";

class AlreadyCredited extends Error {}

export type OrderCreditResult = { result: "credited"; loyaltyPointId: string } | { result: "duplicate" };

/**
 * Credit order points at most once per Shopify order (webhook rule unchanged: same points, same reason).
 *
 * 1. Earlier credits live only in the ledger, so look there first (same check as before, number-or-string id).
 * 2. Write the ledger row and claim the order in LoyaltyOrderCredit in one transaction. The claim's primary key
 *    makes a simultaneous delivery wait for the first one; when it commits, the second finds the claim taken
 *    and rolls back its own ledger row. If the first fails, its claim rolls back too and a retry can credit.
 */
export async function creditOrderPointsOnce(input: {
  userId: string;
  orderId: string;
  points: number;
  meta: Prisma.InputJsonValue;
}): Promise<OrderCreditResult> {
  const { userId, orderId, points, meta } = input;
  try {
    return await prisma.$transaction(
      async (tx) => {
        const existing = await tx.loyaltyPoint.findFirst({
          where: { AND: [{ userId }, { reason: "order_paid" }, orderIdMetaWhere(orderId)] },
          select: { id: true },
        });
        if (existing) return { result: "duplicate" as const };

        const point = await tx.loyaltyPoint.create({
          data: { userId, delta: points, reason: "order_paid", meta },
          select: { id: true },
        });
        const claimed = await tx.$executeRaw`
          INSERT INTO "LoyaltyOrderCredit" ("shopifyOrderId", "userId", "loyaltyPointId")
          VALUES (${orderId}, ${userId}, ${point.id})
          ON CONFLICT ("shopifyOrderId") DO NOTHING`;
        if (claimed === 0) throw new AlreadyCredited();
        return { result: "credited" as const, loyaltyPointId: point.id };
      },
      { maxWait: 10_000, timeout: 20_000 }
    );
  } catch (e) {
    if (e instanceof AlreadyCredited) return { result: "duplicate" };
    throw e;
  }
}
