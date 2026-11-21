# FaceShine Admin + backend — final production preparation (2026-11-21)

Branch `redesign/admin-premium` (local; not pushed, merged or deployed). Earlier phase: `FINAL-REPORT.md`
(verification matrix and the 7 defects R1–R7). This file covers the owner's approval of 2026-11-21 and supersedes
the verdict and rating in `FINAL-REPORT.md`. Deployment steps: `DEPLOYMENT-RUNBOOK.md`.

## 1. Loyalty: what the published app does today (checked before any change)

Source of the live OTA `f51f9841` is `a88724e` (release notes, `docs/release/functionality-release-2026-11.md`).

- The app **already shows** loyalty: the Account tab has a "GLOW POINTS" card (balance and tier) and a "Rewards"
  row that opens the Rewards screen and rewards history. It reads only `GET /loyalty/balance` and `/loyalty/ledger`.
- The app **never** calls redeem, earn or burn. There is no feature flag for loyalty in the app or the backend.
- The backend **already credits** points in production: the Shopify order webhook writes `order_paid` rows
  (2,184 rows, 131,057 points, first 2026-04-23, latest 2026-11-21). No other kind of ledger row exists
  (no redemptions, no manual adjustments).

This release keeps all of that exactly as it is: no new screen, flag, reward or earning rule; pending orders still
earn as before; no loyalty record was changed, deleted or reset; the mobile API responses are unchanged.
If you want points hidden or earning stopped, that is a separate decision (see §8); it was not done.

## 2. Fixes implemented

| # | Fix | Behaviour preserved | Regression test (fails on old code) |
|---|---|---|---|
| R2 + D1 | **Duplicate order credits.** (a) the ledger check now matches the numeric order id; (b) new: each Shopify order is claimed in table `LoyaltyOrderCredit` (primary key = order id) in the same transaction as the ledger row, so simultaneous deliveries (orders/create + orders/paid arriving together) wait and then skip. | Same points (⌊total⌋), same statuses (paid + pending), same topics, same responses to Shopify. Old orders still detected through the ledger. | `webhook.pg.test.ts` (6): 10 simultaneous deliveries → 1 credit (old code: 2); pending→paid; pre-release order; no over-blocking; filters unchanged |
| D2 | **Redeem race**: two simultaneous redeems could both pass the balance check and overdraw. Now one per customer at a time (Postgres advisory transaction lock). | Same rule, same 200/400 answers. Not used by the published app. | `security.pg.test.ts`: 8 × 60 from 100 → one success (old code: 3, balance −80) |
| R1, R3–R7 | From the audit phase (order detail 404, member balance, CSV formulas, product stock, JSON errors, integer points). | — | `FINAL-REPORT.md` §2 |
| B1 | Broadcast eligibility: customers without a name are no longer dropped. Opt-out and deleted-account filters unchanged. | Production impact measured: **0** devices change today (all 276 have named owners). | `admin.pg.test.ts` push recipients |
| I1 | Indexes on `LoyaltyPoint(userId)`, `LoyaltyPoint(reason, createdAt)`, `DeviceToken(userId)`, `Session(userId)`. | Results identical; only speed. | scale test: app balance 84 ms → 1.8 ms per lookup at 200k ledger rows |
| S1 | Authorization guard test: every `/admin` route (read from the routers, 31) plus `/loyalty/add` answers 401 anonymous / 403 customer and changes nothing; a new route without `auth, adminOnly` fails the suite. | — | `security.pg.test.ts` |
| L2 | Operational log line for every 5xx or ≥3 s request (method, path without query, status, ms). | No headers, bodies or query strings logged. | `security.pg.test.ts` |
| R5′ | Products: stock now from Shopify `totalInventory` when tracked; untracked → "—". | Checked on the live catalogue (read-only): 896 of 897 products show the **same** number as today; 1 untracked product goes from "−11" to "—". | `contracts.pg.test.ts` R5 |

Migration `20261121120000_webhook_idempotency_and_indexes`: one new table + four indexes, additive only, verified
equal to the Prisma schema (`prisma migrate diff` empty) and applied on the preview and test databases.

## 3. Read-only production checks (approved; every query in a READ ONLY transaction, Shopify `query` only)

| Check | Result |
|---|---|
| Duplicate loyalty credits | **175 orders credited more than once, 151 customers, 184 extra rows, 10,243 extra points** (7.8 % of all points issued). Most pairs arrived **within ~1 s** (orders/create + orders/paid together): only a database guard stops these. Some were days apart (retries). 0 orders credited to two different customers; 0 rows without an order id. **Not reversed.** |
| Broadcast eligibility fix | 276 devices before and after: **0 customers affected today** (no opted-in device belongs to an unnamed account). 0 opted-out, 0 deleted-account devices. |
| Shopify Products API | The live query works: cost 92 of the 1,000-point limit, HTTP 200, no errors. **Correction:** the earlier report said it "most likely fails in production" — that was wrong. 897 products; 896 track inventory (363 at 0, 44 negative/oversold); stock identical old vs new except 1 untracked product. API version in use: 2023-10 (see risks). |
| Schema / migrations | 7 migrations applied, none failed or rolled back = the branch's first 7. Column-by-column schema (62 columns) identical to the branch before the new migration. Existing indexes: only primary/unique keys (the new ones are not present). |
| API compatibility | Every one of the 75 routes in production `3237a72` still exists unchanged in path and method; the branch adds `GET /admin/overview` only. Mobile contracts covered by `contracts.pg.test.ts`. Production `/health` 200. |

Nothing was written to production, Shopify, customers, orders or loyalty balances.

## 4. Final test results

_Filled in from the final run below._

## 5. Remaining risks and release blockers

_See below._
