-- PROPOSED (not applied anywhere, not in prisma/migrations). Needs owner approval before production.
--
-- Why: PostgreSQL does not index foreign-key columns automatically. Every app call to GET /loyalty/balance
-- and /loyalty/ledger (and the admin member sheet) filters "LoyaltyPoint" by "userId" with a full table scan.
-- Measured on the isolated test database (20,000 users, 200,000 ledger rows):
--     50 balance lookups without index: 4,230 ms (~85 ms each)
--     50 balance lookups with index:       91 ms (~1.8 ms each)
-- The other indexes cover per-user device/session lookups (push test, logout, account deletion cascade).
--
-- Behaviour: none. Indexes do not change results, only speed. They add a little write cost.
-- Safety: CONCURRENTLY builds without locking writes; run each statement on its own (not in a transaction).
-- Rollback: DROP INDEX CONCURRENTLY IF EXISTS <name>;
--
-- To adopt it through Prisma instead, add @@index([userId]) to LoyaltyPoint, DeviceToken and Session in
-- schema.prisma and create a migration; Prisma's migration would build the indexes without CONCURRENTLY.

CREATE INDEX CONCURRENTLY IF NOT EXISTS "LoyaltyPoint_userId_idx" ON "LoyaltyPoint" ("userId");
CREATE INDEX CONCURRENTLY IF NOT EXISTS "LoyaltyPoint_reason_createdAt_idx" ON "LoyaltyPoint" ("reason", "createdAt");
CREATE INDEX CONCURRENTLY IF NOT EXISTS "DeviceToken_userId_idx" ON "DeviceToken" ("userId");
CREATE INDEX CONCURRENTLY IF NOT EXISTS "Session_userId_idx" ON "Session" ("userId");

-- Read-only query to measure the duplicate-credit problem (R2) in production before deciding on cleanup.
-- It lists orders that received more than one order_paid credit. Run it read-only; it changes nothing.
--
-- SELECT "userId", meta->>'order_id' AS order_id, count(*) AS credits, sum(delta) AS points
-- FROM "LoyaltyPoint"
-- WHERE reason = 'order_paid'
-- GROUP BY "userId", meta->>'order_id'
-- HAVING count(*) > 1
-- ORDER BY credits DESC;
