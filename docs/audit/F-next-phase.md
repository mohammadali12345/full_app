# Report F — Recommended Next Development Phase

## Recommendation: "Trust & Speed" sprint, about 2–3 weeks, no store submission needed

This phase combines **Phase 1 (all items)** with the **OTA quick wins of Phase 2** (2.1, 2.2, 2.3, 2.9, 2.10, 2.13) and the first slice of **5.1 tests / 5.3 CI** that protects them. It was chosen because:

- It fixes every **Critical** finding: loyalty integrity, account deletion, migration safety, and the live POST-retry bug.
- Everything ships through **backend deploy + OTA + admin deploy**, so all installed copies (runtime `1.0.10`) benefit without waiting for App Review.
- It is a prerequisite for the most valuable business feature, **loyalty redemption (4.1)**. Redemption on top of today's ledger would turn duplicate points into real discounts.

### Scope

| Track | Items | Ships via |
|---|---|---|
| Data integrity | 1.1, 1.2, 1.10, 2.11 (indexes) | Backend + Shopify webhooks |
| Compliance and privacy | 1.3, 1.6, 1.9 | Backend |
| Platform safety | 1.4, 1.7, 1.8, 1.11 | Backend config, process |
| Mobile quick wins | 1.5 (working tree), 2.1 splash, 2.2 search, 2.3 out-of-stock, 2.13 logs/toasts | One OTA to `production` (staged) |
| Admin honesty | 2.9 KPIs, 2.10 hide dead features | Backend + Admin |
| Safety net | Backend tests for webhook/loyalty/auth/deletion/RBAC; GitHub Actions running `tsc`, tests, `prisma migrate diff` | CI |

### Suggested order

1. **Day 1:** 1.11 (commit and tag the current state), 1.4 (stop auto-migrations, separate dev DB), 1.8 (dependency fixes).
2. **Days 2–5:** 1.1 + 1.2 with tests first (webhook replay, both topics, refund, concurrency). Run the read-only duplicate query, review the result, then apply the backfill under a backup.
3. **Days 5–7:** 1.3, 1.6, 1.9, 1.10, 1.7.
4. **Days 7–10:** the OTA bundle (1.5 + 2.1 + 2.2 + 2.3 + 2.13) → preview channel QA → staged production rollout.
5. **Days 10–12:** 2.9, 2.10 admin deploy; CI pipeline.

### Acceptance criteria

| Area | Criterion (measurable) |
|---|---|
| Loyalty | Replaying the same `orders/paid` webhook 5 times (same `X-Shopify-Webhook-Id`), and sending `orders/create` + `orders/paid` for one order, results in **exactly one** award row (automated test). A unique-constraint violation is impossible to bypass: 10 parallel deliveries in a test → 1 row. |
| Loyalty | A refund of 40% of an order creates a negative entry equal to 40% of the awarded points. `pending` orders award 0 until paid. |
| Loyalty data | The duplicate query from B-C1 returns **0 rows** in production after the backfill. Before/after balances are archived. |
| Account deletion | For a dev-store customer with ≥ 1 order: `DELETE /api/delete-account` returns 200; the Shopify customer is anonymized or tagged; the local user has no devices, sessions, wishlist or real email; the next broadcast does not target them; login is blocked. |
| Push | Registering 3 guest devices on the same platform leaves 3 rows. The broadcast `total` equals eligible devices (logged-in + guests, excluding deleted and opted-out users). |
| Migrations | `npm install` no longer runs migrations. `prisma migrate diff` in CI exits 0. The schema contains `PushNotification`. Local `.env` points to a non-production database. |
| Mobile (OTA) | Cold start reaches the first home content without the fixed 3 s delay (target: splash ≤ 1 s beyond first data; measure on one mid-range Android with a stopwatch or Sentry once installed). Typing "serum" quickly triggers ≤ 2 search requests, and results always match the final query. Out-of-stock variants show "Sold out" and cannot be added. POST requests are not retried (verify with a proxy or backend logs). |
| Admin | Dashboard "App users" equals the App Users page total; "Sales" equals the App Sales summary for the same range. No visible button calls a missing endpoint. |
| Observability | Backend errors appear in the error tracker with request id and route. `/health` uptime check alerting is configured. |
| Release | Every deployed artifact (backend deploy, OTA update, store build) maps to a git tag. The working tree is clean. |

### Expected results

- Loyalty balances and admin sales figures become trustworthy, which unblocks redemption (4.1).
- Store-compliant account deletion and fewer privacy risks.
- Noticeably faster cold start (the fixed 3 s is gone) and correct search results.
- Marketing pushes reach all guest devices, not one per platform.
- Production failures become visible, and the critical paths are covered by tests.
- Estimated score after this phase: **about 55–58 / 100**. After Phase 2 + native release 1.1.0: about **65–70 / 100**.

### Next phase after this one: native release 1.1.0

Bundle everything that requires a build into one submission: Sentry RN, `expo-secure-store` + `allowBackup=false`, `expo-image`, permission and notification-icon clean-up, Expo SDK 54 patch versions, runtime `1.1.0` (or the fingerprint policy), a decision on `android/` vs CNG, and optionally Shopify Checkout Sheet Kit. Then loyalty redemption (4.1) and buyer-identity checkout (4.2) as OTA + backend work.

---

## Final question

> "If FaceShine were your responsibility as a senior software architect, what exactly would you improve first, second, and third?"

**First: make the money and data trustworthy (backend, about 1 week).**
Fix loyalty idempotency with a database constraint and webhook-id dedupe, award points only on paid orders and reverse them on refunds. Fix account deletion so it actually works and actually deletes. Stop automatic migrations and separate the dev database from production. Today these are silent failures: nobody would notice until a customer complains, Apple rejects an update, or a laptop `npm install` touches production. None of them needs App Review.

**Second: ship what is already written, safely, and make failures visible (OTA + backend, about 1 week).**
Commit and tag the 75-file working tree, QA it on the preview channel, and roll it out by OTA. That removes the POST retries and adds forgot-password. Bundle the cheap, high-impact mobile fixes into the same OTA: remove the forced 3 s splash, debounce search, block sold-out variants. On the backend, turn on the logging and error tracking you already have installed, and add the first tests and CI around webhook, auth and deletion. From then on, every release is traceable and every regression is caught or seen.

**Third: build a faster, more native shopping experience in one planned store release, then turn loyalty into revenue (about 3–5 weeks).**
Ship native 1.1.0 with crash reporting, secure token storage, `expo-image`, permission clean-up and a computed runtime version. Then use the now-trustworthy ledger to launch **points redemption through Shopify discount codes** and **logged-in checkout**. Together these are the most direct path from "has a loyalty program" to "loyalty drives repeat purchases", which is the commercial reason a dedicated app should outperform the mobile website.
