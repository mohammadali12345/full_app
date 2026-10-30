# Report D — Improvement Roadmap

**Ranking:** within each phase, items are ordered by severity, then business impact, then low effort and low risk.
**Effort** is for one experienced developer: S ≤ 1 day, M = 2–4 days, L = 1–2 weeks.
**Ships via:** **OTA** = EAS Update to runtime `1.0.10`; **Native** = new App Store / Play build; **Backend** = Render deploy; **Admin** = admin SPA deploy; **Shopify** = store settings change; **Verify** = needs verification first.

⚡ = quick win: small effort, low risk, clear payoff.

## Phase 1 — Critical fixes (security, data integrity, reliability)

| ID | What is wrong / missing | Evidence | Why it matters | Recommended solution | Priority | Effort | Risk | Impact | Depends on | Ships via |
|---|---|---|---|---|---|---|---|---|---|---|
| 1.1 | Loyalty duplicate awards | B-C1: `webhooks.ts:227-252`, no unique constraint | Inflated points, KPIs and future redemption cost | Unique `(reason, shopifyOrderId)` + `WebhookEvent` table on `X-Shopify-Webhook-Id`; transactional insert treating P2002 as "done"; reviewed backfill and de-duplication (run the read-only query in B-C1 first) | Critical | M | Medium (data migration) | High | 1.4 (safe migrations) | Backend |
| 1.2 | Loyalty lifecycle (pending, refund, cancel) | B-C2: `webhooks.ts:70,85`; `admin.ts:843-885` | Points for unpaid or refunded orders | Award on `orders/paid` only; handle `orders/cancelled` and `refunds/create` with negative entries; fix or remove admin cancel; document the earning rule | Critical | M | Medium | High | 1.1 | Backend + Shopify (subscriptions) |
| 1.3 | Account deletion broken or incomplete | B-C3: `app.ts:252-311` | Store-policy compliance, privacy, pushes reaching deleted users | Fix `customerUpdate` selection (`customer { id }`), add error handling, delete devices, wishlist and sessions and anonymize email in one transaction; test with a dev-store customer that has orders | Critical | S–M | Low | High | — | Backend |
| 1.4 ⚡ | Migration safety | B-C4: `package.json` postinstall, missing `PushNotification` model, remote DB in local `.env` | Possible production data loss from routine commands | Add the model to the schema; move `migrate deploy` to Render's build or pre-deploy step; separate dev database; never `db push` | Critical | S | Low | High | — | Backend (config) |
| 1.5 ⚡ | Commit and ship the working-tree fixes (mutation retry policy, forgot-password screen, signup and auth hardening, money formatting, smaller banners) | B-H1, B-M18 | The live app duplicates POSTs; fixes are not reproducible | Review → commit on a release branch → tag → preview channel QA → `production` channel OTA with staged rollout | Critical | S (plus QA) | Low–Medium (31 files of change) | High | QA checklist in Report F | OTA |
| 1.6 ⚡ | Guest push tokens deleted | B-H2: `devices.ts:46,64-70`; `admin.ts:681-688` | Marketing reaches only one guest device per platform | Skip the cleanup for the guest user (or give guests per-device rows); exclude deleted users from broadcasts | High | S | Low | High (reach) | — | Backend |
| 1.7 | Backend error tracking and logging | B-H6 | Failures are invisible | Use the already-installed `pino-http`, add a global error handler that returns generic messages, add a backend Sentry SDK, uptime checks on `/health` | High | S–M | Low | High | — | Backend |
| 1.8 ⚡ | Backend dependency advisories in the auth path | B-H10 (`jws`, `proxy-addr`, `body-parser`, `path-to-regexp`, `zod`) | Known auth and IP-spoofing issues | `npm audit fix` (no `--force`), review the lockfile diff, smoke-test auth | High | S | Low | Medium | 1.7 helps | Backend |
| 1.9 ⚡ | Points can be redirected through the cart email | B-M9 | Abuse and attribution noise | Set `_app_user_email` only from an authenticated user | Medium | S | Low | Medium | — | Backend |
| 1.10 ⚡ | Redeem race | B-M8 | Negative balances once redemption is used | Serializable transaction or per-user advisory lock | Medium | S | Low | Medium (high once 4.1 ships) | — | Backend |
| 1.11 | Source control and release discipline | B-M18; `master` 12 commits behind | Can't tell what is in production | Make the release branch `main`, protect it, tag every store build and OTA, record each tag's commit in `docs/` | High | S | Low | High | — | Process |

## Phase 2 — Quality and performance

| ID | What is wrong / missing | Evidence | Why it matters | Recommended solution | Priority | Effort | Risk | Impact | Depends on | Ships via |
|---|---|---|---|---|---|---|---|---|---|---|
| 2.1 ⚡ | Forced 3 s splash blocks data loading | B-H9: `_layout.tsx:61,90-95` | Every cold start is ≥ 3 s slower | Mount providers under the splash; hide the splash on first data, with a 0.8–1 s minimum | High | S | Low | High | — | OTA |
| 2.2 ⚡ | Search without debounce or cancellation | B-M1: `search.tsx:237-260` | Wrong results, wasted requests, 429s | 300 ms debounce, `AbortController`, latest-request-wins; show "no results" state | High | S | Low | High | — | OTA |
| 2.3 ⚡ | Out-of-stock add to cart | B-H4: `product-details.tsx:538-577` | Checkout failures, lost trust | Disable the CTA and show "Sold out" when `!selectedVariant.availableForSale`; same on cards | High | S | Low | High | — | OTA |
| 2.4 | Checkout reliability | B-H3: `cart.tsx:233,250-258` | Cart not cleared, empty-cart fallback, guest checkouts | Match `thank[-_]you`; confirm through order lookup; permalink fallback (reuse `CheckoutButton` logic); pass `buyerIdentity` (email / customer access token) to `cartCreate`; revalidate cart lines before checkout | High | M | Medium (test real orders on a dev store) | High | Verify the current checkout URL on a device | OTA + Backend |
| 2.5 | Home and categories cost | B-M2: `index.tsx:95-118`, `shopify.ts:500-545` | Slow home screen, Shopify throttling as the catalog grows | One `/shopify/home` endpoint (banners + selected collections + products) run in parallel, with 5–10 min in-memory TTL cache; drop the full product crawl (use `productsCount` where the API version supports it, or cached counts) | High | M | Low | High | 2.7 | Backend + OTA |
| 2.6 | Lists and images | B-M3, B-M5 | Jank and memory use on low-end Android | `FlatList` with `keyExtractor`, `getItemLayout`, `windowSize`; request Shopify image transforms (`url(transform:{maxWidth:600})`); local fallback asset instead of `via.placeholder.com` | Medium | M | Low | Medium–High | — | Backend + OTA |
| 2.7 | Shopify API version | B-H5 | Silent behaviour changes | One `SHOPIFY_API_VERSION` for Storefront and Admin; upgrade to a currently supported version; regression-test every query on staging; remove `checkoutCreate` | High | M | Medium | Medium | Staging backend (5.2) recommended | Backend |
| 2.8 | Collections pagination | B-M4 | Products beyond 100 are invisible | Cursor pagination with `onEndReached` | Medium | M | Low | Medium | 2.6 | Backend + OTA |
| 2.9 ⚡ | Admin KPIs | B-H7: `admin.ts:566-612` | Wrong business decisions | Compute from `AppOrder` and `appUserWhere`; rename "pointsIssued" to "net points"; show the currency | High | S | Low | High | 1.1 | Backend + Admin |
| 2.10 ⚡ | Dead admin features | B-H8 | Operators click buttons that fail | Hide Refund, Product edit and Settings until implemented (or link out to Shopify admin) | Medium | S | Low | Medium | — | Admin |
| 2.11 ⚡ | Missing DB indexes, ledger pagination | B-M10, B-L3 | Slower balance, ledger and broadcast queries as data grows | Add indexes; DB-level cursor pagination; fix `referenceId` | Medium | S | Low | Medium | 1.4 | Backend |
| 2.12 | Error leakage, startup env check, rate-limit hygiene | B-M11, B-M12, B-L6 | Information disclosure, memory creep | Generic upstream errors; fail fast on missing env; evict buckets; add a per-IP login cap | Medium | S | Low | Medium | 1.7 | Backend |
| 2.13 ⚡ | Remove debug logs, blocking alerts | B-L1, B-L2 | Polish, performance | Remove `console.log`; use the existing `ToastMessage` for success feedback | Low | S | Low | Medium | — | OTA |
| 2.14 | Push measurement | B-M16 | "Sent" ≠ delivered; no history | Expo receipts job, persist `PushNotification` rows (the table already exists), run broadcasts as a background job | Medium | M | Low | Medium | 1.4 | Backend + Admin |
| 2.15 | Legacy API surface | B-M17 | Larger attack surface and maintenance cost | Log usage for 2 weeks, then remove `/products/*`, `/orders/create` and duplicate wishlist routes that no supported app version calls | Low | S | Medium (old binaries) | Low | 1.7 (usage logs) | Backend |

## Phase 3 — UI/UX modernization

| ID | Improvement | Evidence | Why | Solution | Priority | Effort | Risk | Ships via |
|---|---|---|---|---|---|---|---|---|
| 3.1 | Accessibility pass | 33 labels / 23 roles across ~95 files | Store-review quality, wider audience | Labels and roles on cards, tiles and icon buttons; hit slop ≥ 44 pt; font scaling; contrast check | Medium | M | Low | OTA |
| 3.2 | Feedback patterns | B-L2 | Modern shopping apps don't block on alerts | Toasts, an "added to cart" mini-sheet, inline errors, retry buttons on error states | Medium | S–M | Low | OTA |
| 3.3 | Image experience | B-M5 | Perceived quality and speed | `expo-image` (memory/disk cache, blurhash placeholders, transitions) | Medium | M | Low | **Native** |
| 3.4 | Native checkout | B-H3 | Wallet payments convert better | Shopify Checkout Sheet Kit for React Native: native Shop Pay, Apple Pay, Google Pay | Medium–High | L | Medium | **Native** + Shopify |
| 3.5 | Notification icon and permissions clean-up | B-L10, B-M15 | Professional look; fewer review flags | Monochrome notification icon; remove unused camera, photo, storage and overlay permissions | Low–Medium | S | Low | **Native** |
| 3.6 | iPad layouts | `supportsTablet: true`, portrait-only | iPad reviewers and customers | Verify layouts on iPad (or decide on tablet support; confirm store rules before changing device families) | Low | M | Medium | Verify → Native |
| 3.7 | Visual design review | Unverified in this audit | — | Screenshot review on 3 device sizes, light and dark; consistent typography scale and spacing tokens | Medium | M | Low | OTA |

## Phase 4 — Business and conversion

Already present, so **not** recommended as new work: wishlist, recently viewed, push campaigns with product/collection deep links, giveaways, App Sales attribution.

| ID | Improvement | Fit with current architecture | Solution | Priority | Effort | Risk | Ships via |
|---|---|---|---|---|---|---|---|
| 4.1 | **Loyalty redemption** (points can be earned but not spent) | `/loyalty/redeem` exists but is unused by the app; no discount integration | Backend creates single-use Shopify discount codes (Admin `discountCodeBasicCreate`, needs `write_discounts`) for a points cost; app "Redeem" screen; apply to the cart via `discountCodes` in `cartCreate` | High (after 1.1–1.2) | L | Medium (financial) | Backend + OTA + Shopify |
| 4.2 | Logged-in checkout (buyer identity) | `cartCreate` exists | Prefill email and addresses; reliable loyalty attribution | High | M | Low | Backend + OTA |
| 4.3 | Product analytics and funnel | None installed | Track view → add to cart → checkout start → order (join with `AppOrder`). Most RN analytics SDKs have native parts; verify per SDK | High | M | Low | **Native** (verify) |
| 4.4 | Abandoned-cart reminders | The cart is local only | Sync the cart to the backend for logged-in users with consent; scheduled reminder push after N hours; stop when an order webhook arrives | Medium | M–L | Medium (consent, frequency) | Backend + OTA |
| 4.5 | Push segmentation and scheduling | Broadcast-to-all only | Segments (tier, has-ordered, platform), scheduled sends, A/B titles, stored history | Medium | M | Low | Backend + Admin |
| 4.6 | Search quality | Basic `products(query)` | Shopify `predictiveSearch` and `search` APIs (typo tolerance, collections, suggestions), sort and filter | Medium | M | Low | Backend + OTA |
| 4.7 | Back-in-stock alerts | Out-of-stock is now visible (2.3) | "Notify me" stored per variant; inventory webhook triggers a push | Low–Medium | M | Low | Backend + OTA + Shopify |

## Phase 5 — Long-term architecture

| ID | Improvement | Solution | Priority | Effort | Ships via |
|---|---|---|---|---|---|
| 5.1 | Automated tests | Backend: Vitest + Supertest for webhook idempotency, loyalty math, auth, admin RBAC, deletion. Mobile: Jest for `utils/` (money, variant resolver, network) and contexts. E2E: Maestro flows (browse → PDP → cart → checkout start; login; push deep link) | High | L (start with 2–3 days on the backend) | — |
| 5.2 | Staging environment | Staging backend and database, a Shopify dev store or separate webhook, EAS `preview` channel pointed at staging | High | M | Backend |
| 5.3 | CI pipeline | GitHub Actions: `tsc`, lint, tests, `npm audit --omit=dev`, `prisma validate` + `migrate diff --exit-code`, secret scanning | High | S–M | — |
| 5.4 | Native project strategy | Pick one: delete `android/` and use CNG (move `adi-registration.properties` into a config plugin), or own `android/` and stop expecting `app.json` changes to apply. Do this at the next native build | Medium | M | Native |
| 5.5 | Runtime version policy | At the next native build, switch to `"runtimeVersion": {"policy": "fingerprint"}` (or `appVersion`) so OTA compatibility is computed, not hand-typed | Medium | S | Native |
| 5.6 | `appVersionSource: "remote"` in `eas.json` | Let EAS own build numbers | Low | S | Native |
| 5.7 | Monitoring | Uptime and latency on `/health`, Render plan check (cold starts delay webhooks), Supabase PITR or backup restore drill | High | S–M | Backend |
| 5.8 | Code structure | Split `routes/shopify.ts` and `routes/admin.ts` into services; shared GraphQL fragments; delete dead code; add ESLint to mobile and backend | Medium | M | Backend / OTA |
| 5.9 | Admin hardening | Separate admin login, short-lived tokens, server-side logout, MFA (TOTP) | Medium | M | Backend + Admin |
| 5.10 | Expo SDK lifecycle | Apply SDK 54 patch versions at the next native build; plan the SDK 55 upgrade as its own release | Medium | M | Native |
