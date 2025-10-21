/*
  Warnings:

  - You are about to drop the `Customer` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `Device` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `PointsLedger` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "public"."Device" DROP CONSTRAINT "Device_customerId_fkey";

-- DropForeignKey
ALTER TABLE "public"."PointsLedger" DROP CONSTRAINT "PointsLedger_customerId_fkey";

-- DropTable
DROP TABLE "public"."Customer";

-- DropTable
DROP TABLE "public"."Device";

-- DropTable
DROP TABLE "public"."PointsLedger";

-- DropEnum
DROP TYPE "public"."CustomerStatus";

-- DropEnum
DROP TYPE "public"."DevicePlatform";
