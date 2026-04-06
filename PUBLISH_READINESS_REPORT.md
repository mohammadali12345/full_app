# FaceShine — Full publish readiness report

**Scope:** Expo consumer app (`shopifyApp`), React admin (`faceshine-admin`), Node API (`faceshine-backend`), Prisma + Supabase, Shopify Storefront + Admin + webhooks.

**Report date:** 2026-04-06  
**Method:** Static review of repository structure, routing, env patterns, security-sensitive code paths, and typical App Store / Play / production checklist items.

---

## Overall estimate: **~72%** production-publish ready

This is **not** a guarantee of approval by Apple/Google/Shopify—only an engineering readiness snapshot. Reaching **100%** means closing every item under “Path to 100%” below for *your* chosen launch bar (MVP vs. enterprise).

| Area | Est. % | Notes |
|------|--------|--------|
| Consumer app — core shopping UX | **82%** | Browse, collections, cart, Shopify checkout, wishlist hooks present |
| Consumer app — store submission polish | **58%** | Policies, screenshots, notification entitlement, Expo config completeness |
| Admin web app | **68%** | Feature-rich; auth storage and hosting model need hardening |
| Backend API & Shopify bridge | **78%** | Health, shopify routes, webhooks, loyalty; **critical:** public debug endpoints |
| Database (Prisma + Supabase) | **80%** | Migrations path clear; backups/RLS/ops are on you |
| Security & compliance | **52%** | CORS `*`, debug routes, dev flags—must be tightened before “full publish” |
| Operations (monitoring, secrets, CI) | **55%** | Render + Supabase typical; logging/alerts not evidenced in repo |

**Weighted composite ≈ 72%.**

---

## 1. Consumer app (`shopifyApp` / Expo)

### What looks strong
- **Expo Router** structure, tabs, product flow, cart, checkout integration via backend.
- **`app.json`:** name, slug, version `1.0.1`, iOS bundle id `com.faceshine.app`, Android package aligned, EAS `projectId` set, owner `moh-55`.
- **EAS** `eas.json` defines development / preview / production profiles and submit stub.
- **Resilience:** retry/network helpers, error boundary, optional Sentry wiring (`utils/sentry.ts`).
- **Push:** `expo-notifications` usage with Expo Go limitations documented in code.

### Gaps for “full publish” (App Store / Play)
1. **Expo config vs. notifications:** `app.json` `plugins` lists `expo-router`, `expo-font`, `expo-web-browser` but **not** `expo-notifications` / config plugin for production push (icons, channels on Android, etc.). Add per [Expo notifications setup](https://docs.expo.dev/push-notifications/push-notifications-setup/) for standalone builds.
2. **Privacy & legal:** No in-repo privacy policy / terms URLs required by stores; you must host pages and link them in store listings and ideally in-app (Settings).
3. **Permissions copy:** Camera/photo strings exist; ensure they match **actual** features shipped (remove unused permissions to avoid review questions).
4. **Android:** Legacy storage permissions may need migration to scoped storage / Photo Picker per current Play policy.
5. **Environment:** `EXPO_PUBLIC_*` in `.env` is correct pattern; ensure **production** builds use production API URL via EAS secrets, not dev URLs.
6. **Branding QA:** Splash, adaptive icon, and store screenshots are a **manual** checklist (not verifiable from code alone).

**Target % for this slice at 100%:** Complete store listing assets, legal pages, EAS env for prod, notification plugin + device testing on real builds (not only Expo Go).

---

## 2. Admin app (`faceshine-admin`)

### What looks strong
- **React Router** with **Guard** (token in `localStorage`) protecting layout.
- Pages: Dashboard, Users, Orders, Products, Collections, Loyalty, Push, Wishlist, Analytics, Settings.
- **API client** uses `VITE_API_URL` (e.g. Render).

### Gaps for “full publish”
1. **Auth model:** JWT in `localStorage` is vulnerable to XSS; for admin, prefer **httpOnly cookies** or short-lived tokens + refresh with strict CSP, or host admin on private network/VPN.
2. **Hosting:** Admin must be served over **HTTPS** with a proper domain; restrict **CORS** on backend to that origin (not `*`).
3. **Role enforcement:** Confirm every `/admin/*` route on the **server** checks `ADMIN` role (not only UI hiding). Review `adminOnly` middleware vs. all admin routes.
4. **Build & deploy:** Add a clear production build pipeline (e.g. Vite `build` → static host or Netlify/Vercel/Render static).

**Target % at 100%:** Hardened admin auth, locked-down CORS, verified server-side admin checks, production hosting with HTTPS.

---

## 3. Backend (`faceshine-backend`)

### What looks strong
- **Express 5**, **Helmet**, **rate limiting** on `/shopify`, **optionalAuth** where appropriate.
- **Shopify:** Storefront GraphQL helper (`lib/shopify.ts`), rich `routes/shopify.ts` (products, categories, collections, checkout cart create).
- **Webhooks:** Raw body + HMAC verification for order-paid flow; loyalty integration in Prisma.
- **Health:** `GET /health`.
- **Prisma** `postinstall`: `generate` + `migrate deploy` — suitable for Render-style deploys.

### Critical gaps (blockers for “100% production”)
1. **Public debug endpoints** in `src/app.ts`:  
   - `/debug/env` — exposes whether secrets exist (metadata leak).  
   - `/debug/admin`, `/debug/user`, `/debug/devices` — **serious**: user lookups, admin probe, device tokens.  
   **Action:** Remove entirely in production or protect with strong secret/IP allowlist and disable in `NODE_ENV=production`.
2. **CORS:** `cors({ origin: "*" })` allows any site to call your API from browsers. Tighten to known admin + app origins (or mobile-only patterns).
3. **Dev-only env flags on production:** `SKIP_HMAC=1` and `ALLOW_NONPAID=1` **must be unset** on Render. They invalidate webhook security and payment semantics.
4. **`dotenv` on Render:** Log showing `injecting env (0) from .env` is normal; ensure **all** variables exist in Render dashboard.

**Target % at 100%:** No open debug routes, strict CORS, production webhook HMAC only, structured logging without sensitive payloads, optional request ID tracing.

---

## 4. Database (Prisma + Supabase)

### What looks strong
- **PostgreSQL** via `DATABASE_URL`, migrations under `prisma/migrations`.
- Models: User, Session, loyalty, devices, wishlist, etc. — aligned with app features.

### Gaps
1. **Backups:** Enable Supabase PITR/backups per plan; document restore drill.
2. **RLS:** If you ever query Supabase directly from clients, enable RLS; today the app mostly uses your API — still document trust boundaries.
3. **Connection pooling:** Pooler URL is appropriate for serverless/long-running; monitor connection limits under load.

**Target % at 100%:** Backup policy documented, migration runbook, staging DB that mirrors prod schema.

---

## 5. Shopify integration

### What looks strong
- Storefront token usage for catalog/checkout.
- Admin token referenced for server operations.
- Webhook path `/webhooks/shopify` with HMAC (when not skipped).
- Checkout via Storefront `cartCreate` pattern in `shopify.ts`.

### Gaps
1. **Webhook registration:** Confirm in Shopify Admin → Notifications all required topics (e.g. orders/paid) point to **HTTPS** Render URL.
2. **API version:** `2023-10` appears in code; plan periodic upgrades per Shopify deprecation schedule.
3. **Custom App / Sales channel:** If you publish a “Shopify app” on the store, that’s a separate checklist (OAuth, scopes); your stack is primarily **custom storefront + backend**, which is fine but different from App Store listing.

**Target % at 100%:** Webhooks verified end-to-end on production, HMAC on, test order → loyalty → DB row, API version roadmap.

---

## 6. Path to **100%** (checklist)

Use this as a single source of truth; check off when done.

### Security (must-do for real production)
- [ ] Remove or lock down **all** `/debug/*` routes in production builds.
- [ ] Set `SKIP_HMAC` and `ALLOW_NONPAID` to **off** on Render.
- [ ] Replace `cors({ origin: "*" })` with an allowlist.
- [ ] Rotate any secret ever committed or pasted in chat; use Render/Supabase secret managers.
- [ ] Ensure `faceshine-backend/.env` is **never** committed (already in `.gitignore`); verify `shopifyApp` does not commit `.env` (only `.env*.local` is ignored—confirm `.env` is not tracked).

### Backend / Shopify
- [ ] Production webhook URL + secret verified with a test order.
- [ ] `GET /health` monitored (UptimeRobot, Render health checks, etc.).
- [ ] Error logging aggregation (e.g. Render logs, Axiom, Datadog) — pick one.

### Mobile app
- [ ] EAS **production** build with `EXPO_PUBLIC_API_URL` pointing to production API.
- [ ] Add and test **expo-notifications** plugin on a **development build** / production build (not Expo Go if unsupported).
- [ ] Privacy Policy + Terms URLs live and linked in app + store listings.
- [ ] App Store / Play Console: screenshots, description, age rating, data safety form.

### Admin
- [ ] Deploy admin to HTTPS host; set `VITE_API_URL` to production API.
- [ ] Server-side **ADMIN** verification on every sensitive endpoint.
- [ ] Consider moving token out of `localStorage` or adding CSP + XSS hardening.

### Database
- [ ] Supabase backups on; document how to restore.
- [ ] Staging environment optional but recommended for schema changes.

### Legal / commerce
- [ ] Refund/returns policy accessible to users (often required for physical goods).
- [ ] Confirm checkout is clearly **Shopify**-hosted where applicable (consumer transparency).

---

## 7. Summary

You have a **coherent full stack**: mobile app ↔ REST API ↔ Supabase ↔ Shopify. Core shopping and admin features are **far along**. The largest gaps between **~72%** and **100%** are **security hygiene** (debug routes, CORS, dev webhook flags), **store-submission assets and legal pages**, and **production hardening** of the admin and push notification setup.

After closing the **Security** and **Debug** sections above, you can reasonably claim **~85–90%** technical readiness; the remaining **10–15%** is mostly **store policies, assets, monitoring, and operational runbooks**—which are required for a true “100%” launch in the commercial sense.

---

---

## Rollout plan (toward 100%)

### Phase 1 — Backend hardening (done in repo)
- [x] **`/debug/*` routes** only register when `ENABLE_DEBUG_ROUTES=1` (default: off). Production on Render should **not** set this.
- [x] **CORS:** If `CORS_ORIGINS` is set (comma-separated URLs), only those origins + requests with **no** `Origin` header (typical mobile apps) are allowed. In **production**, if `CORS_ORIGINS` is **unset**, browsers that send an `Origin` are **blocked** — add your admin site URL(s) on Render, e.g.  
  `CORS_ORIGINS=https://your-admin.netlify.app,http://localhost:5173`
- [x] **Startup warnings** if `SKIP_HMAC=1` or `ALLOW_NONPAID=1` in production.
- [x] **shopifyApp `.gitignore`** includes `.env` so secrets are less likely to be committed.

**Your action after deploy:** In Render → Environment, set `CORS_ORIGINS` to wherever **faceshine-admin** is opened in the browser (and localhost for dev). Do **not** set `ENABLE_DEBUG_ROUTES`. Remove `SKIP_HMAC` and `ALLOW_NONPAID` if they are still `1`.

### Phase 2 — Admin API (done in repo)
- [x] **Audit:** Every route in `faceshine-backend/src/routes/admin.ts` uses **`auth` + `adminOnly`** (JWT + `role === ADMIN` in DB).
- [x] **Bug fix:** `POST /admin/push/broadcast` and `GET /admin/push/history` were incorrectly **nested inside** `GET /admin/orders` (routes re-registered on each orders request; push from admin UI could fail). They are now **top-level** routes with the same middleware.

**Note:** The admin SPA still calls some paths that may not exist on the API yet (e.g. `/admin/settings`, `/admin/products/:id` CRUD, order refund/fulfill) — add handlers or remove those UI calls separately.

### Phase 3 — Mobile / EAS / push (done in repo)
- [x] **`app.json`:** `expo-notifications` config plugin (Android icon channel, background remote notifications).
- [x] **`eas.json`:** `preview` + `production` profiles include **`EXPO_PUBLIC_*`** env (API URL, shop domains, `EXPO_PUBLIC_EXPO_PROJECT_ID`) so store builds do not rely on a local `.env`.
- [x] **`usePushNotifications`:** Resolves EAS `projectId` from `expo-constants` / `ENV`; uses `getExpoPushTokenAsync({ projectId })`; skips registration in **Expo Go** with a clear log (use **EAS dev or production build** for real push).
- [x] **`app/_layout.tsx`:** `setNotificationHandler` so foreground notifications show (banner/list).
- [x] **`package.json`:** `build:production:android` / `build:production:ios` scripts.

**You still must (Expo / Apple / Google):**
1. Run **`eas build`** (preview or production) on a **physical device** to test push — not Expo Go.
2. **iOS:** In Apple Developer, enable **Push Notifications** for App ID `com.faceshine.app`; let EAS manage credentials or upload your key.
3. **Android:** FCM is handled via Expo; follow [Expo push setup](https://docs.expo.dev/push-notifications/push-notifications-setup/) if the build warns about credentials.
4. If API or shop domains change, update **`eas.json`** `env` blocks (or move values to **EAS Environment variables** in the Expo dashboard and remove duplicates from `eas.json`).

### Phase 4 — Webhooks + legal (done in repo)
- [x] **`docs/WEBHOOK_RUNBOOK.md`:** Endpoint URL, Shopify steps, Render env vars, smoke test, troubleshooting.
- [x] **App `config/env.ts`:** `PRIVACY_POLICY_URL` / `TERMS_URL` default to Shopify Online Store policy URLs (`/policies/privacy-policy`, `/policies/terms-of-service` on `EXPO_PUBLIC_SHOP_DOMAIN`). Override with `EXPO_PUBLIC_PRIVACY_URL` / `EXPO_PUBLIC_TERMS_URL` if needed.
- [x] **`app/settings.tsx`:** **Legal** section (Privacy + Terms) opens in **in-app browser** for all users (including guests who open Settings from navigation if reachable).

**You still must:** Host real policy text in **Shopify Admin → Settings → Policies** so those URLs resolve; add the same URLs to **App Store Connect** / **Play Console** data safety / store listing.

---

*This document is generated from repository analysis and should be updated as you ship changes.*
