-- Additive only: one new table and four indexes. No existing row is changed or deleted.
-- Rolling the code back leaves these in place harmlessly (older code does not read them).
-- The tables are small (production on 2026-11-21: 2,184 ledger rows, 276 devices, 365 sessions),
-- so plain CREATE INDEX finishes in milliseconds.

-- CreateTable: webhook idempotency for order point credits
CREATE TABLE "public"."LoyaltyOrderCredit" (
    "shopifyOrderId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "loyaltyPointId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LoyaltyOrderCredit_pkey" PRIMARY KEY ("shopifyOrderId")
);

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "public"."Session"("userId");

-- CreateIndex
CREATE INDEX "LoyaltyPoint_userId_idx" ON "public"."LoyaltyPoint"("userId");

-- CreateIndex
CREATE INDEX "LoyaltyPoint_reason_createdAt_idx" ON "public"."LoyaltyPoint"("reason", "createdAt");

-- CreateIndex
CREATE INDEX "DeviceToken_userId_idx" ON "public"."DeviceToken"("userId");
