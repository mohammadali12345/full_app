-- CreateTable
CREATE TABLE "public"."AppOrder" (
    "id" TEXT NOT NULL,
    "shopifyOrderId" TEXT NOT NULL,
    "orderNumber" INTEGER,
    "orderName" TEXT,
    "source" TEXT NOT NULL DEFAULT 'mobile_app',
    "customerName" TEXT,
    "customerEmail" TEXT,
    "shopifyCustomerId" TEXT,
    "totalAmount" TEXT NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "financialStatus" TEXT,
    "fulfillmentStatus" TEXT,
    "orderCreatedAt" TIMESTAMP(3),
    "lineItems" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AppOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."GiveawayDraw" (
    "id" TEXT NOT NULL,
    "drawnAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "eligibleCount" INTEGER NOT NULL,
    "winnerCount" INTEGER NOT NULL,
    "winners" JSONB NOT NULL,

    CONSTRAINT "GiveawayDraw_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AppOrder_shopifyOrderId_key" ON "public"."AppOrder"("shopifyOrderId");

-- CreateIndex
CREATE INDEX "AppOrder_orderCreatedAt_idx" ON "public"."AppOrder"("orderCreatedAt");

-- CreateIndex
CREATE INDEX "AppOrder_customerEmail_idx" ON "public"."AppOrder"("customerEmail");

-- CreateIndex
CREATE INDEX "AppOrder_source_idx" ON "public"."AppOrder"("source");
