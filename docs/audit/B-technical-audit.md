# Report B — Detailed Technical Audit

Severity: **Critical / High / Medium / Low**. Baseline tags: **[HEAD+WT]** = in committed code and working tree; **[HEAD only]** = fixed in the uncommitted working tree but still in the committed (likely live) code. Status: **Confirmed / Probable / Risk** (see the README).

## 1. Architecture map (verified)

```
 ┌──────────────────────┐        ┌──────────────────────────┐
 │ Mobile app (Expo 54) │        │ Admin SPA (Vite/React 19)│
 │ RN 0.81, router 6    │        │ Vercel/Netlify configs   │
 │ AsyncStorage: JWT,   │        │ localStorage: JWT        │
 │ cart, wishlist       │        └────────────┬─────────────┘
 └──────────┬───────────┘                     │ axios + Bearer
            │ fetch + Bearer (EXPO_PUBLIC_API_URL)
            ▼                                 ▼
 ┌─────────────────────────────────────────────────────────┐
 │ Backend: Express 5 on Render (railway.json also present)│
 │ /auth /users /loyalty /devices /wishlist /orders        │
 │ /shopify (proxy, rate-limited) /products (legacy proxy) │
 │ /admin/* (auth + adminOnly)   /webhooks/shopify (HMAC)  │
 │ In-memory rate limits; no cache; no request logger      │
 └──────┬───────────────────────┬───────────────┬──────────┘
        │ Prisma                │ Storefront +  │ HTTPS
        ▼                       │ Admin GraphQL ▼
 ┌──────────────┐               ▼         ┌────────────┐
 │ PostgreSQL   │        ┌─────────────┐  │ Expo Push  │
 │ (Supabase)   │        │ Shopify     │  │ API        │
 │ 7 models +   │        │ store       │──┼────────────┘
 │ 1 orphan tbl │        └──────┬──────┘  │
 └──────────────┘               │ orders/paid webhook ──► backend
                                │ hosted checkout (WebView in app)
```

The mobile app never talks to Shopify directly. All Storefront and Admin tokens stay on the server, which is a good design decision. Checkout uses Shopify's hosted checkout (`cartCreate` → `checkoutUrl`) inside `react-native-webview`.

---

## 2. Critical findings

### B-C1 Loyalty duplicate-award protection never matches, so points can be awarded more than once per order — Critical · Confirmed (code) · [HEAD+WT]
- **Evidence:** `faceshine-backend/src/routes/webhooks.ts:247-252` stores `meta.order_id = order.id`. Shopify REST webhook payloads send `id` as a **number**. The duplicate check at `webhooks.ts:227-238` queries `meta: { path: ["order_id"], equals: orderIdStr }` with a **string**. In PostgreSQL JSONB, `123` and `"123"` are different values, so the lookup never finds the existing row.
- **Also:** there is no unique constraint on `LoyaltyPoint` (`prisma/schema.prisma`, model `LoyaltyPoint`). Even with the types fixed, two concurrent deliveries can both pass the `findFirst` before either inserts. The `X-Shopify-Webhook-Id` header is ignored (0 references in `src`).
- **When duplicates happen:** Shopify delivers webhooks at least once and retries on timeouts or non-2xx responses (for example during a Render cold start or deploy). `orders/create` and `orders/paid` are both accepted (`webhooks.ts:70`), so if both topics are subscribed, every paid order is awarded twice. `docs/WEBHOOK_RUNBOOK.md` says only `orders/paid` is subscribed. This is **unverified** for the live store.
- **Impact:** inflated balances and tiers, inflated admin "Orders" and "Sales" (those are computed from the same rows, see B-H7), and financial exposure once redemption exists.
- **Check with this read-only query (run it yourself against production):**
  `SELECT meta->>'order_id' AS order_id, "userId", COUNT(*), SUM(delta) FROM "LoyaltyPoint" WHERE reason='order_paid' GROUP BY 1,2 HAVING COUNT(*)>1;`
- **Fix:** add `shopifyOrderId String?` with `@@unique([reason, shopifyOrderId])` on `LoyaltyPoint`, and a `WebhookEvent(id @id)` table keyed on `X-Shopify-Webhook-Id`. Insert inside a transaction and treat Prisma `P2002` as "already processed". Backfill and de-duplicate existing rows in a reviewed migration. **Backend-only deployment.**

### B-C2 Loyalty lifecycle: unpaid orders earn points, and refunds or cancellations never reverse them — Critical · Confirmed · [HEAD+WT]
- `webhooks.ts:85` accepts `financial_status` `pending` as well as `paid`. With `orders/create` (accepted at `:70`), cash-on-delivery or pending orders earn points immediately.
- Topics such as `orders/cancelled` and `refunds/create` are not handled. A refunded order keeps its points.
- The admin "cancel" action (`routes/admin.ts:843-885`) uses the same string-vs-number JSON lookup as B-C1, so it **returns 404 for real orders**. When it does match, it writes a `delta: 0` row, which does not reverse the points and does not cancel anything in Shopify.
- Points are `floor(total_price)` (`webhooks.ts:209-221`), which includes shipping and tax. That is a business decision, but it is not documented anywhere.
- **Fix:** award points only on `orders/paid`. Subscribe to `orders/cancelled` and `refunds/create` and write negative ledger entries proportional to the refund. Fix or remove the admin cancel. **Backend + Shopify-side (webhook subscriptions).**

### B-C3 Account deletion fails for customers who have orders and leaves personal data behind — Critical (store compliance and privacy) · Confirmed (code) · [HEAD+WT]
- `faceshine-backend/src/app.ts:252-298`: Shopify refuses `customerDelete` for customers with orders (the usual case). The fallback `customerUpdate` mutation selects `user { id }` (`app.ts:278`), but `CustomerUpdatePayload` has `customer` and `userErrors`, not `user`. `adminGraphQL` throws on GraphQL errors (`lib/shopify.ts:39-42`). The handler has no try/catch, so the request fails with 500, and the local anonymization at `app.ts:301-311` never runs. **Reproduce with a test customer that has one order in a dev store** before you rely on this. The mobile app calls this endpoint from `app/(tabs)/two.tsx:234`.
- Even on success, the local row keeps `email`, `shopifyCustomer`, loyalty history, wishlist and **device tokens**. Only `name` is overwritten with a marker. The device tokens stay, and `admin.ts:666-671` selects broadcast recipients only by `pushNotificationsEnabled`, so **deleted users keep receiving marketing pushes**.
- **Fix:** select `customer { id }`, wrap the call in error handling, then delete or anonymize email, devices, wishlist and sessions in one transaction. Keep only what you need for accounting (for example anonymized loyalty totals). **Backend-only deployment.**

### B-C4 Prisma schema drift plus automatic migrations on every install against a remote DB — Critical (data-loss risk) · Confirmed · [HEAD+WT]
- Migration `prisma/migrations/20260222184609_add_push_notification_history` creates table `PushNotification`, but `schema.prisma` has **no model for it** (`routes/admin.ts:762` says "no PushNotification model yet"). The next `prisma migrate dev` will generate a migration that **drops this table**, and `prisma db push` would drop it immediately.
- `faceshine-backend/package.json` runs `"postinstall": "prisma generate && prisma migrate deploy"`. **Any `npm install` applies pending migrations** to whatever `DATABASE_URL` points at.
- The local `faceshine-backend/.env` `DATABASE_URL` points to a **remote Supabase host**. Only the host type was inspected, not the value. The audit could not tell whether that is the production project. If it is, a local `npm install` or `npm run dev` touches production.
- **Fix:** add the model (or a deliberate drop migration). Move `migrate deploy` into Render's build or pre-deploy command. Give local development its own database. Add a CI check (`prisma migrate diff --exit-code`). **Backend deployment.**

---

## 3. High findings

### B-H1 Production mobile build retries every request 3×, including POSTs — High · Confirmed · [HEAD only]
- HEAD `shopifyApp/utils/network.ts:10-41` + HEAD `api/http.ts` (`maxRetries: 3`): every failure except 401/403 is retried with growing delays (1s, 2s, 3s). That includes 400, 409, 429, 500 and timeouts, on **all methods**: `POST /auth/signup` (a Shopify customer may already be created, so the retry fails with "already exists"), `/shopify/checkout`, `/loyalty/redeem`, `/api/delete-account`, `/wishlist/*`. Validation errors take about 6 seconds before the user sees a message.
- The working tree (`api/http.ts:36-46`, `utils/network.ts`) disables retries for mutations and only retries retryable errors. **Ship it via OTA** after QA (Report E).

### B-H2 Guest push registration deletes every other guest device — High · Confirmed · [HEAD+WT]
- `routes/devices.ts:46` assigns every unauthenticated device to one shared guest user. `devices.ts:64-70` then deletes all tokens for `(userId, platform)` except the new one. **Each new guest registration removes every previous guest device on that platform.** The broadcast's "latest per user+platform" filter (`admin.ts:681-688`) also keeps only one token per user.
- **Impact:** marketing broadcasts reach logged-in users plus **one** guest device per platform. Every other guest device is dropped.
- **Fix:** skip the cleanup for the guest user (or key guests by device id), and only dedupe per real user. **Backend-only deployment.**

### B-H3 Checkout success detection and fallback — High · Probable · [HEAD+WT]
- `app/(tabs)/cart.tsx:250-258` detects success by URL substring (`/checkout/thank_you`, `/thank_you`, `order_confirmation`). Shopify's current checkout uses paths like `/checkouts/cn/<token>/thank-you` (with a **hyphen**). If the store uses the new checkout, the cart **never clears** and the confirmation never appears. Verify on a device with one real test order.
- The fallback "Open Browser" opens `https://faceshine.me/cart` (`cart.tsx:233`). That is the **web** cart, which is empty because the app cart is local. `components/CheckoutButton.tsx:45` already builds a correct cart permalink (`/cart/variant:qty`) but is not used here.
- The cart is created without buyer identity (`routes/shopify.ts:850-920`), so logged-in customers start checkout as guests. Loyalty matching then relies on the `_app_user_email` cart attribute.
- The cart is never re-validated (price, availability) before checkout. Shopify will re-price, so totals can change at checkout without warning.
- **Fix (OTA + backend):** match `thank[-_]you` and confirm through an order lookup, use the permalink fallback, and pass `buyerIdentity`. **Long term (native build):** Shopify Checkout Sheet Kit gives native Shop Pay, Apple Pay and Google Pay.

### B-H4 Out-of-stock products can be added to the cart — High (conversion and trust) · Confirmed · [HEAD+WT]
- `app/(tabs)/product-details.tsx:538-552` (`handleAddToCartMain`) checks only `product && variantId`. The selected variant's `availableForSale` is ignored, and the button is disabled only when `!product` (`:577`). Shopify rejects the line at checkout. **OTA fix.**

### B-H5 Shopify API version 2023-10 is hardcoded or the default — High · Confirmed · [HEAD+WT]
- `lib/shopify.ts:55` hardcodes Storefront `/api/2023-10/`. The Admin default is `2023-10` (`lib/shopify.ts:9`, `routes/auth.ts:52`, `routes/shopify.ts:14`), and the local `.env` also sets 2023-10. Shopify supports each version for about 12 months and then silently serves the oldest supported version, so behaviour can change without any deploy.
- `routes/orders.ts:79-100` (`POST /orders/create`) uses `checkoutCreate`, which Shopify removed with the legacy Checkout API. It is dead code, but it is still in `config/endpoints.ts:31`.
- **Fix:** move to a currently supported version through one env var, run regression checks on staging, and delete dead endpoints. **Backend-only deployment.** (Confirm the current supported versions in the Shopify docs when you implement this.)

### B-H6 No crash reporting, no backend error tracking, no request logs — High · Confirmed · [HEAD+WT]
- `shopifyApp/utils/sentry.ts` loads `@sentry/react-native` only if it is installed. It is not in `package.json`, so `logger.error` → `captureMessage` does nothing.
- Backend: `pino`/`pino-http` are dependencies, but neither is imported. There is no Express error handler. Unhandled async errors fall to Express's default 500.
- **Impact:** production crashes and failures are invisible. **Mobile Sentry needs a native build. Backend logging needs a backend deployment.**

### B-H7 Admin dashboard KPIs are not what they say they are — High (business decisions) · Confirmed · [HEAD+WT]
- `routes/admin.ts:566-585`:
  - **"Users"** = `prisma.user.count()`. That counts the guest user, every website customer auto-created by webhooks (`webhooks.ts:180-188`), deleted accounts and admins.
  - **"Orders" and "Sales"** = loyalty rows. That includes website orders, excludes zero-point orders, and is inflated by B-C1. It also adds up mixed currencies.
  - **"pointsIssued"** = the net sum, which includes redemptions.
- The **App Users** and **App Sales** pages (`lib/appUsers.ts`, `AppOrder` model) use correct definitions. The main dashboard should use them too. **Backend + admin deployment.**

### B-H8 Admin UI buttons and pages call endpoints that do not exist — High (operator trust) · Confirmed · [HEAD+WT]
- Refund (`faceshine-admin/src/api/orders.ts:33`, used in `pages/OrderDetails.tsx:25`): no `POST /admin/orders/:id/refund` route.
- Product edit (`api/products.ts:28,34`, used in `pages/ProductEdit.tsx:22,41`): no `GET` or `PUT /admin/products/:id`.
- Settings page (`api/settings.ts:13,16`, used in `pages/Settings.tsx:101,253`, 908 lines): no `/admin/settings`.
- Also unused helpers for nonexistent routes: fulfill, product create and delete, `POST /admin/push`.
- **Fix:** hide or remove these until they are implemented. **Admin-only deployment.**

### B-H9 Forced 3-second splash before any data loads — High (performance) · Confirmed · [HEAD+WT]
- `app/_layout.tsx:61` holds `StartupSplash` for 3000 ms after fonts load. The providers (`AuthProvider`, `CartProvider`… at `_layout.tsx:90-95`) live inside `RootLayoutNav`, so **auth refresh and the home data requests do not start until the 3 seconds have passed**. Every cold start is at least 3 s plus the network time. **OTA fix:** mount the providers under the splash, or end the splash when the first data arrives, with a short minimum.

### B-H10 Backend dependency vulnerabilities in the auth path — High · Confirmed (npm audit) · [HEAD+WT]
- `jws` ("Improperly Verifies HMAC Signature", used by `jsonwebtoken`) and `proxy-addr` (critical, "IP spoofing via IPv4-mapped IPv6", which matters because `app.ts:29` sets `trust proxy`). `body-parser`, `path-to-regexp` and `zod` have DoS advisories. Non-breaking fixes exist. **Backend deployment** after `npm audit fix` with review.

---

## 4. Medium findings

| ID | Finding | Evidence | Baseline | Fix / channel |
|---|---|---|---|---|
| B-M1 | **Search** runs on every keystroke with no debounce or cancellation. Results can arrive out of order and overwrite newer ones. Each keystroke costs 2 network hops plus a Shopify query. With the `/shopify` limiter at 120/min per IP, users behind a shared carrier NAT can get 429s. | `app/search.tsx:237-260`, `:384`; same in HEAD | HEAD+WT | 300 ms debounce + AbortController + "latest request wins" — OTA |
| B-M2 | **Home waterfall:** banners → categories → products run one after another. The categories call asks for 250 collections (`index.tsx:177`). The backend then **pages through every product of every collection, 250 at a time, just to count them** (`routes/shopify.ts:500-545`). There is no caching anywhere. | `app/(tabs)/index.tsx:95-118` | HEAD+WT | Parallel requests plus a dedicated `/shopify/home` endpoint with TTL caching — backend + OTA |
| B-M3 | **No list virtualization:** product grids use `.map()` inside ScrollView. Only 3 files use FlatList. | `product-list.tsx:484`, `index.tsx:602,889` | HEAD+WT | FlatList or FlashList (FlashList is native, so it needs a store build; FlatList is OTA) |
| B-M4 | **Collections capped at 100 products** with no pagination. Filters run on that capped list. | `routes/shopify.ts:740-760, 791-848` | HEAD+WT | Cursor pagination — backend + OTA |
| B-M5 | **Images:** RN `Image` with no resizing (no Shopify `url(transform:)`) and no disk-cache policy. The fallback and placeholder use `via.placeholder.com`, a third-party service that is not reliable. | `components/OptimizedImage.tsx:3,12-13` | HEAD+WT | Request sized URLs (backend) and a local fallback asset (OTA). `expo-image` needs a native build. |
| B-M6 | **JWT storage:** 30-day bearer token in AsyncStorage (unencrypted), no refresh token, no rotation. Android `allowBackup="true"` means the token can be restored onto another device. | `utils/storage.ts`, `lib/jwt.ts:59`, `AndroidManifest.xml:14` | HEAD+WT | `expo-secure-store` + `allowBackup=false` — native build |
| B-M7 | **Admin auth:** the same `/auth/login` as customers, no MFA, a 30-day token in `localStorage`. Logout does not revoke the server session. The login page shows a "set token to dev" tip in production. | `faceshine-admin/src/api/client.ts`, `App.tsx:51-55`, `pages/Login.tsx:86-89` | HEAD+WT | Short-lived admin sessions, server logout, remove the tip; MFA later — admin + backend |
| B-M8 | **Loyalty redeem race:** check-then-insert with no transaction or lock, so concurrent requests can push the balance negative. Not used by the app today, but it is a public endpoint. | `routes/loyalty.ts:119-133` | HEAD+WT | Serializable transaction or advisory lock per user — backend |
| B-M9 | **Points can be redirected:** `/shopify/checkout` accepts `userEmail` from guests, and the webhook awards points to that email when no Shopify customer matches. | `routes/shopify.ts:877-889`, `webhooks.ts:139-154` | HEAD+WT | Only trust the email of an authenticated user — backend |
| B-M10 | **Missing indexes:** `LoyaltyPoint.userId` (balance is aggregated on every call), `DeviceToken.userId`, `Session.userId`. | `prisma/schema.prisma` (only 3 `@@index`, all on `AppOrder`) | HEAD+WT | Migration — backend |
| B-M11 | **In-memory rate limiting:** per process, Maps never evicted (slow memory growth), resets on every deploy, does not work across multiple instances. Login is limited per email+IP only, with no global per-IP cap, so password spraying across many emails is not throttled. | `middleware/rateLimit.ts`, `middleware/authRateLimit.ts` | HEAD+WT | Add a per-IP login cap and bucket eviction; shared store if you scale — backend |
| B-M12 | **Upstream error leakage:** `upstreamFail` returns `String(e)`, which includes raw Shopify error text. Checkout errors return `detail`, `cartData` and remediation hints in production. | `routes/shopify.ts:20-21, 911-960` (15 call sites) | HEAD+WT | Generic production messages — backend |
| B-M13 | **Static runtimeVersion is set manually in 2 places:** `app.json:11` and the committed `android/app/src/main/res/values/strings.xml:5`. Both say `1.0.10`. If someone bumps one and forgets the other, OTA updates go to binaries that cannot run them. | see Report E | HEAD+WT | Policy plus a checklist; a fingerprint policy at the next native build |
| B-M14 | **Committed `android/` folder:** EAS skips prebuild, so Android ignores `app.json` native changes (permissions, plugins, notification icon). The custom plugin `plugins/withAndroidGradleWrapper.js` never runs on EAS. Release `signingConfig` is the debug keystore (`android/app/build.gradle:112-115`). EAS normally replaces this with its own credentials, but a local `assembleRelease` would produce a debug-signed build. | `android/`, `app/build.gradle` | HEAD+WT | Choose CNG (delete `android/`) or treat `android/` as the source of truth — next native build |
| B-M15 | **Unneeded permissions:** iOS camera and photo-library usage strings (no picker library is installed). Android `READ/WRITE_EXTERNAL_STORAGE` and `SYSTEM_ALERT_WINDOW`. App Review and Play policy may question them. | `app.json` `ios.infoPlist`, `AndroidManifest.xml:3-6` | HEAD+WT | Remove — native build |
| B-M16 | **Push delivery is not measured:** only Expo *tickets* are checked, never *receipts*. "Sent" means "accepted by Expo". The broadcast runs synchronously inside one HTTP request. History is not stored, even though the table exists. | `routes/admin.ts:690-760`, `:762-765` | HEAD+WT | Receipts job, persisted history, background job — backend + admin |
| B-M17 | **Duplicated legacy API surface:** `/products/*` (unauthenticated, no rate limit) duplicates `/shopify/*`. `/orders/create` is dead. `users.ts` duplicates the wishlist routes. | `routes/products.ts`, `routes/users.ts:72-116` | HEAD+WT | Deprecate after checking which app versions call them — backend |
| B-M18 | **Uncommitted production work:** 31 mobile files of fixes exist only in the working tree, and `master` is 12 commits behind the branch you release from. | git status | WT | Commit, tag releases, protect the release branch |

## 5. Low findings

| ID | Finding | Evidence |
|---|---|---|
| B-L1 | `console.log` debug lines ship in the push routing code | `components/NotificationNavigationBridge.tsx:52,124-125` |
| B-L2 | Success feedback uses blocking `Alert.alert` ("Item added to cart", "Added to Wishlist"), even though a `ToastMessage` component exists | `product-details.tsx:448-551` |
| B-L3 | Ledger loads every row per request and paginates in memory. The `referenceId` field reads `orderId`, but the code writes `order_id`, so it is always null. | `routes/loyalty.ts:65-113` |
| B-L4 | `/devices/register` upserts on the untrimmed token but creates the trimmed one. Anyone who knows a token can reassign or unregister it. | `routes/devices.ts:30-92` |
| B-L5 | Every Shopify login stores a fresh bcrypt copy of the user's Shopify password locally, even though Shopify is the source of truth | `routes/auth.ts:564,581` |
| B-L6 | Startup does not check required env vars (`JWT_SECRET`, Shopify tokens). If one is missing, the server fails at request time. | `lib/jwt.ts:3`, `config.ts` |
| B-L7 | Admin lint error `rules-of-hooks` (the name `useTemplate` makes React treat a plain function as a hook) and 13× `any` | `faceshine-admin/src/pages/Push.tsx:449,944` |
| B-L8 | Unused dependencies: `react-native-snap-carousel` (unmaintained, with audit advisories), `prettier-plugin-tailwindcss` as a runtime dependency, and a stale `vite.config.ts.timestamp-*.mjs` file | `shopifyApp/package.json`, `faceshine-admin/` |
| B-L9 | Conflicting deployment configs: `railway.json` while the comments and URLs say Render; the admin has both `vercel.json` and `netlify.toml` | repo root of each package |
| B-L10 | The Android notification icon is the full-colour app icon. Android renders it as a white square. | `app.json` `expo-notifications` plugin `icon` |
| B-L11 | Committed `.env` files hold only public URLs (verified), but committing them sets a bad precedent. `debug.keystore` and `google-services.json` are committed. Those are normal client-side files, but check that the Firebase key is restricted. | `git ls-files` |
| B-L12 | Admin "Users", "Loyalty users" and "Orders" lists are unpaginated (`findMany` with no `take`, or `take: 500`) | `routes/admin.ts:484-503, 906-938` |

## 6. Strengths (confirmed)

- Storefront and Admin tokens are server-side only. The mobile bundle contains only public URLs.
- Webhook HMAC is checked against the raw body with `timingSafeEqual`. The dev-only `SKIP_HMAC` and `ALLOW_NONPAID` overrides are stripped in production (`server.ts:13-16`).
- Every `/admin/*` route has `auth` + `adminOnly`, which re-reads the role from the database on each request (verified by grep: every admin route definition includes `adminOnly`).
- Session table with `jti`: logout and account deletion revoke tokens on the server.
- Zod validation on every mutation body, with generic errors in production. Bcrypt with cost 10. Rate limiting on auth endpoints.
- CORS allowlist that fails closed in production. Helmet enabled. Debug routes are gated behind `NODE_ENV !== production` plus an explicit flag.
- Order details check ownership (`routes/orders.ts`, `customer.id !== user.shopifyCustomer` → 404).
- The persisted cart is sanitized and de-duplicated on load (`context/CartContext.tsx:40-85`).
- Cold-start notification taps are handled (`NotificationNavigationBridge.tsx:179`). Expired tokens (`DeviceNotRegistered`) are pruned.
- Giveaway draws use `crypto.randomInt` (`adminAppUsers.ts:236`). App Sales attribution uses an idempotent `AppOrder` upsert keyed on the Shopify order id.
- Strict TypeScript in the backend (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`), and all three projects type-check cleanly.
