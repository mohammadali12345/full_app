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

## 4. Final test results (final code, commit after `9d99a43`)

| Suite | Result |
|---|---|
| Backend unit (vitest) | 120 / 120 |
| Backend on real PostgreSQL (`vitest.integration.config.mts`) | 36 / 36 (admin 15, contracts 10, webhook 6, security 5) |
| Scale test (20k users, 200k ledger rows, `SCALE=1`) | pass; app balance 84 → 1.8 ms per lookup with the new index |
| Admin unit | 21 / 21 |
| Type checks (backend `tsc`, admin `tsc -b`), admin ESLint | clean |
| Production builds (admin `vite build`, backend `tsc`) | pass |
| Browser end-to-end regression (`e2e.mjs`) | 66 / 66 |
| Feature verification, UI vs API (`verify.mjs`) | 55 / 55 |
| All 17 pages × light/dark × desktop/tablet/phone (`shots.mjs`) | 102 / 102, 0 overflow, 0 console errors |
| Interaction states (`shots-states.mjs`) | 41 / 41 |
| Accessibility, axe-core WCAG 2.1 AA (`a11y.mjs`) | 0 violations in 60 runs |
| Webhook duplicate + concurrency | 6 / 6 (simultaneous ×10, new customer ×6 + retries, pending→paid, pre-release order, different orders, filters) |
| Previously reported defects R1–R7 | all re-checked by their regression tests: pass |
| Migration vs schema (`prisma migrate diff`) | empty on preview and test databases |

## 5. Feature matrix (this release)

Every row of `FINAL-REPORT.md` §1 was re-run on the final code and passes, with these updates:

| Feature | Status | Evidence |
|---|---|---|
| Products against the real Shopify Admin API | **PASS (read-only)** — was NOT TESTED | live query, 897 products, stock compared old vs new |
| Webhook: one credit per order under simultaneous delivery | PASS | `webhook.pg.test.ts` |
| Redeem cannot overdraw | PASS | `security.pg.test.ts` |
| Every admin route refuses non-admins | PASS (31 + 1 routes) | `security.pg.test.ts` |
| Mobile API contracts | PASS | `contracts.pg.test.ts`; `shopifyApp/` identical to production `3237a72` tree |
| Real Shopify webhooks reaching the new code | **NOT TESTED** | happens only after deploy; smoke check in the runbook |
| Real push delivery to phones | **NOT TESTED** | forbidden during testing; push code is unchanged in this release except the recipient filter (0 devices affected) |
| Migration on the production database | **NOT TESTED** | runs at deploy; tested on two identical-schema copies |

This is not "100 % verified": the three NOT TESTED rows need production.

## 6. Remaining risks (none blocks this release; owner decisions in §8)

1. **Historical duplicate credits**: 10,243 extra points across 151 customers remain in balances (not reversed, by instruction). The fix stops new ones only.
2. **Admin sessions**: 30-day tokens kept in browser storage, no idle timeout, no two-factor sign-in. Revocation, per-request role checks, HS256 pinning and login rate limits are in place. Same as production today; not made worse.
3. **Broadcast lock is per process**: safe while Render runs one instance (check in the runbook). Idempotency keys and the 30-minute repeat guard work across instances.
4. **Shopify API version 2023-10** (local env; confirm Render's value): Shopify serves unsupported versions as the oldest supported one; today's live queries succeeded. Plan an upgrade.
5. **Monitoring**: logs only (new 5xx/slow line); no alerting service. Render log alerts or Sentry would need approval.
6. **Overview at large scale**: 4–5 s at 20k customers (production has 1,682); fine for now.
7. Webhook still answers 500 if two first-ever orders for a brand-new customer create the user at the same instant; Shopify retries and points stay single (tested). Unchanged behaviour.

## 7. Mobile and loyalty confirmations

- `shopifyApp/` is byte-identical to production `3237a72`'s tree; no OTA, no build, no native change.
- 75/75 production routes kept; mobile endpoints answer the same shapes (tests).
- Loyalty: nothing activated or expanded; no flag added; earning rule, pending rule and amounts unchanged; no record changed or deleted.

## 8. Decisions only the owner can make (not done)

1. Whether to correct the 10,243 duplicate points (would change customer balances visible in the app).
2. Whether loyalty should keep showing/earning in the app at all (hiding needs an OTA; stopping earning is a backend change).
3. Admin session hardening (shorter admin-only sessions, idle timeout, 2FA) — changes sign-in behaviour.
4. Pending-order earning rule (unchanged).

## 9. Rating and verdict

**Rating: 80 / 100** (was 73): duplicate-credit race closed at the database level, products verified live, authorization
proven for every admin route, indexes, logging; held back by session security, no alerting, historical duplicates.

**Verdict: READY TO PUBLISH** (backend + admin), subject to your explicit deployment authorization and the
pre-deploy checks in `DEPLOYMENT-RUNBOOK.md` §1. Not deployed.
