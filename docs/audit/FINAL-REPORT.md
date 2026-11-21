# FaceShine Admin — functionality, security and reliability audit (final report)

Date: 2026-11-21 · Branch `redesign/admin-premium` (local only, not pushed, not merged, not deployed)
Environment: isolated preview — PostgreSQL 127.0.0.1:5434 (`faceshine_admin_preview`, plus `faceshine_test` for
integration tests), guarded backend 127.0.0.1:4300 (Expo mocked, Shopify read-only), admin http://127.0.0.1:5180.
Behaviour reference recorded before any change: [BEHAVIOR-BASELINE.md](BEHAVIOR-BASELINE.md).

> **Superseded in part by [RELEASE-READINESS.md](RELEASE-READINESS.md) (same day):** the verdict and rating below are
> replaced there. Correction to R5: a read-only check of the live Shopify API showed the old Products query costs 92 points
> and works; it does **not** exceed the limit. Only the untracked-stock display (1 product) was wrong.

---

## 1. Feature-by-feature verification matrix

Method: every row below was exercised in a real browser (`preview/verify.mjs`, `preview/e2e.mjs`,
`preview/shots-states.mjs`) and/or against real PostgreSQL through the HTTP API (`tests/integration/*.pg.test.ts`).
"Compared with API" means the number on screen was checked against the server's own answer, not just rendered.

| Area | Feature | Status | Evidence |
|---|---|---|---|
| Login & session | Admin sign-in (bcrypt) → dashboard | PASS | verify AUTH-4, e2e, PG test "real login" |
| | Wrong password error, stays signed out | PASS | verify AUTH-2, PG test |
| | Customer account refused, its new session revoked | PASS | verify AUTH-3, e2e |
| | Deleted-in-app account refused (403) | PASS | PG test |
| | Unauthenticated visit → sign-in | PASS | verify AUTH-1, e2e |
| | Session revoked on server → browser returns to sign-in ("session ended") | PASS | verify AUTH-5 |
| | Sign out ends the server session (old token 401) | PASS | verify AUTH-6, e2e, PG test |
| | Expired session refused; forged / unsigned (`alg: none`) tokens refused | PASS | PG tests |
| | Login rate limit (429 after 12 failures / 15 min) | PASS | verify AUTH-7 |
| Permissions | Every admin read route: 401 anonymous, 403 customer, 200 admin (15 routes) | PASS | PG test |
| | Admin write routes refuse customers (broadcast, giveaway, delete, loyalty add) | PASS | PG test |
| | Admin demoted in DB loses access on next request | PASS | PG test |
| Dashboard | 30-day KPIs equal `/admin/overview` | PASS | verify DASH-1 (compared with API) |
| | Range switch re-queries (7D/90D/12M) | PASS | verify DASH-2, e2e |
| | Reach card equals broadcast preview count | PASS | verify DASH-3 |
| | KPI drill-through navigation | PASS | verify DASH-4 |
| | Error state + retry, loading skeleton | PASS | e2e |
| | Counts and revenue reconcile with DB rows (refunded excluded from revenue) | PASS | PG test |
| Analytics | Comparison strip equals API (90 days) | PASS | verify AN-1 |
| | 12M switches to weekly buckets | PASS | states |
| | Daily CSV export: one row per day, revenue total = API | PASS | verify AN-2 |
| App users | Eligible total equals API | PASS | verify USR-1 |
| | Search (name/email) equals API; NULL-name users listed | PASS | verify USR-2, PG test |
| | Pagination | PASS | verify USR-3, PG test |
| | Export selected = exactly the selection | PASS | verify USR-4 |
| | Select all eligible + export = every eligible user | PASS | verify USR-5 |
| | Phone: cards, floating selection bar, jump to draw | PASS | states |
| Giveaways | Draw only among selected eligible users; recorded in history | PASS | verify GIV-1, e2e, PG test |
| | Not eligible (deleted, website-only, guest) excluded; NULL names included | PASS | PG test |
| | Winners CSV | PASS | verify GIV-2 |
| | More winners than participants blocked | PASS | verify GIV-3 |
| | Confirm dialog cancel draws nothing | PASS | states |
| Loyalty | Issued / redeemed / outstanding equal API | PASS | verify LOY-1 |
| | Per-member totals and stats match the ledger (real SQL) | PASS | PG test |
| | Leaderboard order equals API | PASS | verify LOY-2 |
| | Members: count, balance sort, search | PASS | verify LOY-3/3b |
| | Member sheet balance = full-ledger balance (= app balance) | PASS | verify LOY-4, PG test R3 |
| | Keyboard and phone open the member sheet | PASS | states, e2e |
| Accounts | Filter counts equal DB; admins filter; email sort | PASS | verify ACC-1/2 |
| | Self/admin/guest/unknown cannot be deleted | PASS | verify ACC-3, PG test |
| | Typed-email delete removes exactly one account, cascades | PASS | verify ACC-4, PG test |
| App orders | Summary equals API | PASS | verify ORD-1, PG test |
| | Payment filter, search, pagination equal API | PASS | verify ORD-2, PG test |
| | Order drawer shows API items and total; Shopify link | PASS | verify ORD-3, e2e |
| | CSV export has every app order | PASS | verify ORD-4 |
| Point-earning orders | List and totals equal the ledger | PASS | verify PTS-1, PG test |
| | Detail opens for real (numeric) Shopify ids, Shopify link correct | PASS | verify PTS-2, PG test R1 |
| Products (Shopify) | List, paging, search (results equal API), Shopify links | PASS (preview) | verify SHP-1/2 |
| | Stock: tracked → Shopify total, untracked → "—" | PASS (mocked Admin API) | PG test R5 |
| | Real Shopify Admin API response | **NOT TESTED** | needs production credentials; preview emulates Admin reads from the Storefront API |
| Collections | Grouped tabs, search, copy handle | PASS | verify SHP-3, states |
| | No Shopify write attempted | PASS | verify SHP-4 (guard log) |
| Wishlists | Figures and ranking equal API; all-saves view; search | PASS | verify WSH-1/2, PG test |
| Push | Reach count equals server | PASS | verify PSH-1 |
| | Bracketed template text blocks sending; empty title rejected by server | PASS | verify PSH-2, PG test |
| | Confirm shows server count; mocked send recorded with correct total | PASS | verify PSH-3, e2e |
| | Recipients: NULL-name customers + guests in, opted-out + deleted out | PASS | PG test |
| | Idempotency replay; duplicate content needs explicit confirmation; cancel sends nothing | PASS | verify PSH-4, PG test, e2e |
| | Delivery receipts check | PASS (Expo mocked) | verify PSH-5 |
| | Single-customer test (device check → confirm → send) | PASS (Expo mocked) | verify PSH-6 |
| | Product destination picker (Storefront search) | PASS | verify PSH-7 |
| | Every send mocked; nothing reached Expo | PASS | verify PSH-8 (guard log) |
| | Real delivery to phones | **NOT TESTED** | by design: real notifications are forbidden in this phase |
| System | Live API status, environment badge | PASS | verify SYS-1 |
| Navigation | All 11 sidebar destinations, Ctrl+K, 404, legacy redirect, phone drawer | PASS | verify NAV-1/2, e2e |
| | Theme persists across reloads (light/dark/system) | PASS | verify NAV-3 |
| Mobile app contracts | `/loyalty/balance`, `/loyalty/ledger`, `/users/me`, notification preference, device registration (signed in + guest) unchanged | PASS | PG tests |
| Responsive & themes | 17 pages × light/dark × 1440/834/390: no sideways scroll, no console errors | PASS | shots (102 captures) |
| Accessibility | axe-core WCAG 2.0/2.1 A+AA, 15 pages × 2 themes × 2 viewports | PASS (0 violations) | a11y (60 runs) |
| Console | No uncaught script errors in the full verification run | PASS | verify CON-1 |

**Totals:** every in-scope feature PASS, except two items that cannot be verified safely without production
access (marked NOT TESTED): the real Shopify Admin API product response and real push delivery. Because of those
two, this report does **not** claim 100% verified functionality.

---

## 2. Bugs discovered and fixed in this phase

Each has a regression test that failed before the fix (run against real PostgreSQL unless noted).

| # | Severity | Bug | Fix | Test |
|---|---|---|---|---|
| R2 | **Critical** (data integrity, loyalty) | The webhook's "already credited" check compared the stored Shopify order id (a JSON **number**) with a **string**, so it never matched. Every repeated delivery of the same order (Shopify retries on timeouts/cold starts; `orders/create` + `orders/paid` if both are subscribed) credited the points again. Customers see the inflated balance in the app. | Match the id as number or string (`lib/orderMeta.ts`). Points per order unchanged. **Needs your approval before production** (it changes how many times points are written). | `admin.pg.test.ts` R2 |
| R1 | High | Point-earning order detail returned 404 for every real order (same number-vs-string mismatch); "Open in Shopify" was missing for numeric ids. Preview fixtures used string ids, which hid it. | Same matcher in the admin route; client accepts numeric ids; fixtures now use numeric ids like real webhooks. | R1 (PG) + admin unit test |
| R5 | High | Products: stock of untracked products showed a red "0"; and the Admin API query asked `variants(first: 250)` for 25 products — about 6,250 cost points, above Shopify's 1,000-point single-query limit, so the live Products page most likely fails in production today. | Use Shopify's `tracksInventory` + `totalInventory` (untracked → "—"), `variants(first: 1)` for price/SKU. Cost ≈ 50 points. | `contracts.pg.test.ts` R5 (Shopify mocked) |
| R4 | High (security) | CSV/formula injection: customer-controlled names (e.g. `=HYPERLINK(...)`) ran as formulas when admins opened exports in Excel/Sheets. All 4 exports affected (app users, selected users, app orders, giveaway winners). | Formula-like cells get a leading apostrophe (`lib/csv.ts`, client equivalent). | R4 (PG) + admin unit test |
| R3 | Medium | Member sheet balance summed only the latest 100 ledger rows, so it disagreed with the app for active members. | Balance = SUM over the whole ledger (same query as the app). | R3 (PG) |
| R6 | Medium | Errors not caught inside a route (wishlist, orders, analytics routes) answered with Express's HTML page (stack trace outside production). | Last-resort JSON error handler; same status codes; no internals in the body; logged once. | R6 (PG + handler test) |
| R7 | Low | `POST /loyalty/add` (admin-only, unused by the UI) accepted fractional points and then failed in the database (500). | Validation requires an integer (400). | R7 (PG) |
| P1 | Medium (performance) | `/admin/loyalty/users` loaded every customer with every ledger row; `/admin/loyalty/stats` loaded the whole ledger and ran 10 extra queries. | One SQL `GROUP BY` per request; same figures (verified by PG test). At 20k users / 200k rows: **11.8 s → 0.74 s**. | PG test "users and stats match the ledger" + scale test |
| A1 | Medium (a11y) | 231 axe violations: secondary text 4.42:1 on tinted surfaces, placeholder colour used for real text, strips marked up as invalid definition lists, focusable chart inside `aria-hidden`. | `fg-subtle` light #736e62 → #6e695d (≥4.76:1), real text colours, plain containers, non-focusable sparklines. Look unchanged. | a11y: 0 violations |
| H1 | Hardening | JWT verification accepted any algorithm the library allows. | Pinned to HS256 (what the server signs). Existing tokens unaffected. | PG test (forged / `none`) |
| L1 | Observability | Giveaway draws, manual point writes and order-cancel marks left no record of who did it. | Structured operational log lines with the admin's id (no schema change). | code review |
| T1 | Text accuracy | Analytics footnote said "Average order = revenue ÷ orders"; the server divides by paid orders only. | Footnote corrected. | — |

Not a bug, documented: the dashboard's "App orders" counts every app order in range (including refunded), while
revenue and average order exclude refunded/voided — this is the existing rule, now covered by a test.

---

## 3. Previous 65/100 audit — every issue and its status

| Issue (from the 65/100 audit) | Severity | Status now |
|---|---|---|
| Incorrect product stock values (untracked shown as 0) | High | **Fixed** (R5); real Admin API not exercised (no production access) |
| Unbounded queries — `/loyalty/users`, `/loyalty/stats` | High | **Fixed** (SQL aggregation, P1) |
| Unbounded queries — `/admin/users`, `/admin/wishlist` (full lists, client-side search) | Medium | **Open, measured:** 0.7 s / 2.3 MB and 1.3 s / 4.6 MB at 20k users / 30k saves. Server-side pagination changes the API contract → proposed, needs approval |
| `/admin/overview` loads six tables per request | Medium | **Open, measured:** 4.1 s (30 days) / 5.2 s (12 months) at 20k users / 200k ledger / 20k orders. Fine at today's size; SQL rollups proposed |
| N+1 in `/loyalty/stats` | Medium | **Fixed** (P1) |
| Missing error handling in several routes | Medium | **Fixed** (R6 JSON handler; loyalty routes now catch) |
| NULL-name customers excluded (broadcasts, App users, giveaways) | Critical (earlier phase) | **Fixed earlier, now proven on real SQL** (PG tests). Production impact still unmeasured — it changes who receives broadcasts → needs your approval |
| Tests used a fake DB that hides SQL NULL behaviour | High | **Fixed:** 25 integration tests on real PostgreSQL (`vitest.integration.config.mts`) + scale test |
| Backend architecture: `admin.ts` ~1,200 lines, duplicated `adminGraphQL` | Medium | **Open (deliberately):** a split is a refactor with no user-visible gain right before release; shared helpers added (`orderMeta`, `csv`, error handler). Recommended after release |
| Deleted account = magic name value | Medium | **Open:** a `deletedAt` column is a schema change → proposal |
| Session security: token in localStorage, 30-day admin sessions, no idle timeout, no 2FA | High | **Open → needs approval** (changes production auth behaviour). JWT algorithm pinned (H1). Server revocation on sign-out verified |
| Admin authorization: only USER/ADMIN roles | Medium | **Verified correct** (every route checked, PG test); finer roles = new capability → proposal |
| Missing audit logs | Medium | **Partially fixed:** operational log lines for every admin write (L1); broadcasts store `sentBy`; a queryable audit table + viewer = new capability → proposal |
| No rate limit on `/admin/*` | Low | **Open** (login limiter verified, AUTH-7) |
| Hard delete cascade on account deletion | Medium | **Unchanged by design**, guarded by typed email; documented |
| Push reliability: in-memory send lock (single instance), sending inside the HTTP request | Medium | **Open, documented:** safe on one Render instance; queue = architecture change → proposal. Idempotency, duplicate guard, record-before-send all verified |
| Webhook duplicate credits | Critical | **Found and fixed in this phase** (R2) — needs approval |
| Webhook accepts `pending` orders and `orders/create` (runbook says paid only) | Business rule | **Not changed** — your decision (see §5) |
| Customer management limitations (no customer page, no point adjustments UI) | Feature gap | **Open — new capability, needs approval** |
| Dashboard accuracy | Medium | **Verified** against API and DB (DASH-1/2, PG test); footnote corrected |
| Dashboard performance | Medium | **Measured** (see above); acceptable at current volume |
| Accessibility not audited | Medium | **Fixed:** 0 axe violations (60 runs) |
| One 855 KB bundle | Low | **Fixed earlier:** route splitting, main chunk 135 KB gzip |
| Production readiness: no CI, not tested at scale, real Shopify Admin API unexercised | High | **Partially fixed:** scale measured, full local suites; still no CI and no production Admin API check |

---

## 4. Test results (final code, exact counts)

| Suite | Result |
|---|---|
| Backend unit (vitest, fake DB) | **120/120** pass (6 files) |
| Backend integration (real PostgreSQL 15, `faceshine_test`) | **25/25** pass (2 files; scale test run separately with SCALE=1: pass) |
| Backend typecheck / production build (`tsc`) | clean / builds |
| Admin unit (vitest) | **21/21** pass (2 files) |
| Admin typecheck / ESLint | clean / clean |
| Admin production build | builds; only API host `faceshine.onrender.com`; 0 preview logins in bundle; main chunk 135 KB gzip |
| Browser end-to-end regression (`e2e.mjs`) | **66/66** pass |
| Feature verification against the API (`verify.mjs`) | **55/55** pass |
| Visual regression captures (17 pages × 2 themes × 3 viewports) | **102/102**, 0 px overflow, 0 console errors |
| Interaction states (both themes, phone/tablet/desktop) | **41/41** pass |
| Accessibility (axe-core, WCAG 2.1 AA, 60 runs) | **0 violations** (60/60 runs clean; 231 flagged elements before the fixes) |
| Scale test (20k users, 200k ledger, 25k devices, 20k orders, 30k saves) | all endpoints 200; timings in §3 |
| Shopify read-only | guard log: 0 mutation attempts, Admin reads emulated |
| Push | Expo mocked for every send; 0 real deliveries |

Page load on the local **dev** server (unminified Vite, light theme, desktop), ms. Production builds are smaller and faster. (Largest-paint was not captured by this probe, so it is not reported.) Products is slower because it waits for the Shopify catalog:

| Page | Network idle (incl. data) | DOM ready |
|---|---|---|
| login | 772 | 162 |
| dashboard | 1129 | 210 |
| analytics | 1143 | 186 |
| app-users | 1105 | 167 |
| loyalty | 1127 | 169 |
| loyalty-members | 1096 | 162 |
| accounts | 1066 | 162 |
| app-orders | 1086 | 166 |
| orders | 1066 | 158 |
| products | 2760 | 170 |
| collections | 1623 | 158 |
| wishlists | 1153 | 212 |
| push | 1102 | 172 |
| system | 1059 | 161 |
| not-found | 782 | 154 |

---

## 5. Remaining security and operational risks

1. **Admin token in `localStorage`, 30-day sessions, no idle timeout, no 2FA.** An XSS or a stolen laptop session gives
   long-lived admin access. Recommended: short admin sessions + idle timeout, then httpOnly cookies, then 2FA. Needs approval.
2. **Webhook race:** two deliveries of the same order arriving at the same moment can still both pass the check (R2 fixes
   repeats, not exact concurrency). A unique constraint on (user, order id) would close it; schema change → approval.
3. **Duplicate credits already in production** (R2) are not cleaned up. Measure first with the read-only query in
   `PROPOSED-INDEXES.sql`; any correction of customer balances is a business decision.
4. **Points credited on `pending` orders** (code accepts `paid` and `pending`; runbook says paid only). If `orders/create`
   is subscribed, unpaid orders earn points. Please confirm the intended rule.
5. **Broadcast lock is per process.** Safe only while the backend runs as a single Render instance.
6. **No error tracking or alerting** (Sentry or similar); failures are visible only in Render logs.
7. **No CI:** the suites run locally; a broken commit would not be caught automatically.
8. **Missing indexes** on `LoyaltyPoint.userId` etc. slow every app balance call as the ledger grows (85 ms → 1.8 ms
   measured). Proposed SQL ready; needs approval.
9. **Dashboard/accounts/wishlist load full tables** — fine today, seconds at 20k customers.
10. **Not verified without production access:** real Shopify Admin API responses (Products page, push collection
    picker), real Expo/APNs/FCM delivery, production data volumes and the NULL-name recipient change.

---

## 6. Features that would need a mobile OTA or native build

None of the fixes in this phase need an app update: all are backend/admin, and the app's API contracts are unchanged (tested).
Future capabilities from the roadmap that would:

| Capability | Needs |
|---|---|
| Remote config (minimum version, maintenance message, feature flags) | OTA (app must read it) |
| Device "last seen" and app-version reporting | OTA |
| In-app messages / banners controlled from the admin | OTA |
| Usage analytics (active users, retention, funnels) | OTA (event sending) |
| New push permission prompts, icons, native modules | Native store build |

---

## 7. Quality rating (same scale and weights as the 65/100 audit)

| Category | Weight | Before | Now | Why |
|---|---|---|---|---|
| UI/UX | 15% | 80 | 90 | Approved Luminance design, phone layouts, 0 axe violations |
| Functionality | 20% | 66 | 75 | Every feature verified against the API; 7 defects fixed; still read-mostly (no customer page, no point adjustments) |
| Backend | 15% | 64 | 72 | Real-PostgreSQL tests, SQL aggregation, JSON errors, shared helpers; `admin.ts` still monolithic, overview loads tables |
| Security & reliability | 15% | 62 | 69 | CSV injection, duplicate credits, JWT pin, action logs; sessions/2FA/roles unchanged |
| Mobile app management | 10% | 55 | 55 | Unchanged (needs OTA work) |
| Dashboard & analytics | 10% | 68 | 73 | Figures verified against API/DB, wording corrected |
| Production readiness | 15% | 58 | 70 | Scale measured, full suites, a11y; no CI, production integrations unverified |
| **Weighted total** | | **65** | **73** | |

---

## 8. Production readiness verdict: **NOT READY** (for deployment today)

The code on this branch is release-quality for what it covers, but four decisions belong to you before production:

1. Approve the R2 webhook fix (stops duplicate point credits; changes loyalty writes).
2. Approve the NULL-name recipient change from the earlier phase (more customers receive broadcasts — correctly).
3. Decide the `pending`-order points rule (§5.4).
4. Allow one read-only check against production that cannot be done here: open the Products page with the real Admin
   API on a staging/preview deployment, and run the duplicate-credit query read-only.

When 1–3 are approved and 4 passes, the verdict becomes **READY** for the staged rollout below.

---

## 9. Deployment and rollback plan (do not start without your explicit approval)

Production today: backend `3237a72` on Render (branch `hotfix/push-device-retention-live`), admin `1293ffc` on Vercel,
mobile OTA `f51f9841` (unchanged by this work).

**Order matters: backend first.** The new admin needs `/admin/overview`; the new backend is backward compatible with
the current admin (all existing admin and app contracts tested unchanged), so a backend-only state is safe.

1. **Prepare** (no production effect): push `redesign/admin-premium` to a new remote branch `release/admin-2026-11`
   (not `main`, not the Render branch). Tag the current production commits: `prod-backend-before-admin` → `3237a72`,
   `prod-admin-before-admin` → `1293ffc`.
2. **Read-only production checks** (with your approval): run the duplicate-credit query; note current counts
   (users, devices, opted-in devices) for comparison after deploy.
3. **(Optional, approved separately)** create the indexes in `PROPOSED-INDEXES.sql` one by one with `CONCURRENTLY`.
4. **Backend deploy** on Render from the release branch. No Prisma migration is included in this release
   (`prisma migrate deploy` will report nothing to apply).
   Verify within 10 minutes: `/health` ok; app sign-in and `/loyalty/balance` from a real phone; admin (old UI still)
   loads; `/admin/push/broadcast/preview` count compared with step 2 (it should be ≥ before because nameless customers
   are now included); Render logs show no `[http] unhandled error`. **Do not send a broadcast during verification.**
5. **Admin deploy** on Vercel as a *preview* deployment first; sign in, open every page (use the verification matrix),
   then promote to production.
6. **Watch** for 24 hours: Render logs for `[webhook] loyalty skipped (duplicate order_id)` (expected on retries now),
   errors, and the Products page.

**Rollback** (each step independent, minutes):
- Admin: Vercel → Deployments → promote the previous production deployment (`1293ffc`). Instant, no data effect.
- Backend: Render → redeploy commit `3237a72` (or the `prod-backend-before-admin` tag). No schema change to undo.
- Indexes (if created): `DROP INDEX CONCURRENTLY IF EXISTS "<name>";` — no data effect.
- Data: this release writes no new tables or columns; nothing to restore. Points credited while the new backend ran are
  correct single credits.

---

## Files

- Behaviour baseline: `docs/audit/BEHAVIOR-BASELINE.md`
- Raw results: `docs/audit/verification-results.json`, `docs/audit/a11y-results.json`, `docs/design-system/qa/*`
- Proposed SQL (not applied): `docs/audit/PROPOSED-INDEXES.sql`
- Tests: `faceshine-backend/tests/integration/*.pg.test.ts` (`npx vitest run -c vitest.integration.config.mts`),
  `faceshine-admin/tests/regressions.test.ts`, `preview/verify.mjs`, `preview/a11y.mjs`
