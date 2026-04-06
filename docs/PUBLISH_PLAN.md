# FaceShine — Publish plan (step by step)

**Purpose:** Ordered checklist to move from ~**74%** engineering readiness toward a **100%** launch bar (MVP store submission + production backend).  
**Not a guarantee** of App Store / Play approval — use this as your execution plan and tick items off as you go.

**Last updated:** 2026-04-06 (Phase 1 code hardening: webhooks + `.env.example`)

---

## How to use this doc

1. Work **in order** from Phase 1 downward unless you have a hard blocker (e.g. no Apple account yet).
2. Mark each **Step** done when verified (test on staging/production as noted).
3. Revisit **Phase 7** before every major release.

---

## Current snapshot

| Area | Target at 100% |
|------|----------------|
| Consumer app — core UX | Real device QA on production API + checkout |
| Consumer app — stores | Listings, legal URLs, permissions, EAS prod env |
| Backend | No public debug routes, strict CORS, prod-only webhook security |
| Security | Secrets in host only, no dev flags in prod |
| Admin | HTTPS, CORS allowlist, server-side admin checks |
| Ops | Backups, staging, basic monitoring |
| Shopify | Live webhooks HMAC, test order → DB/loyalty |

---

## Phase 1 — Backend safety (do first)

**Goal:** Production API is not trivially enumerable or misconfigured.

### Step 1.1 — Remove or lock debug routes

- [x] **Code:** `faceshine-backend/src/app.ts` registers `/debug/*` only when `ENABLE_DEBUG_ROUTES=1` **and** `NODE_ENV !== 'production'` (production cannot enable them by mistake).
- [ ] **Hosting:** On Render/production, leave **`ENABLE_DEBUG_ROUTES` unset** (or empty). Do **not** set it to `1`.
- [ ] **Verify after deploy:** `GET https://your-api/debug/env` → **404** (route not registered).

### Step 1.2 — Tighten CORS

- [x] **Code:** `faceshine-backend/src/app.ts` uses **`CORS_ORIGINS`** (comma-separated). If unset in **production**, browser `Origin` requests are **rejected**; mobile (no `Origin`) still works.
- [ ] **Hosting:** Set `CORS_ORIGINS` on Render to your live **admin** URL(s), e.g. `https://your-admin.example.com` (and `http://localhost:5173` only if you need local admin against prod — usually avoid).
- [ ] Deploy and smoke-test **admin** in the browser + **mobile** login, wishlist, cart, checkout.

### Step 1.3 — Production environment flags

- [x] **Code:** `SKIP_HMAC` and `ALLOW_NONPAID` apply **only when `NODE_ENV` is not `production`**. In production, webhooks **always** verify HMAC and **ignore** unpaid test bypass.
- [x] **Code:** If `NODE_ENV=production` and `SKIP_HMAC=1`, the process **exits** on startup (forces you to remove it on the host).
- [ ] **Hosting:** Remove **`SKIP_HMAC`**, **`ALLOW_NONPAID`**, **`ENABLE_DEBUG_ROUTES`** from production env (or leave unset).
- [ ] Confirm Shopify webhooks with **HMAC** on a real test order after deploy.

### Step 1.4 — Secrets

- [x] **Template:** `faceshine-backend/.env.example` lists variables (no real secrets).
- [ ] Ensure **`.env`** is never committed (already in `faceshine-backend/.gitignore`).
- [ ] Rotate any token that ever appeared in logs or chat.

---

## Phase 2 — Shopify production verification

**Goal:** Live store ↔ API ↔ DB behaves as you expect.

### Step 2.1 — Webhooks

- [ ] In Shopify Admin → **Settings → Notifications** (or app webhooks), confirm URLs point to your **HTTPS** production API (see `docs/WEBHOOK_RUNBOOK.md` if you maintain one).
- [ ] Place a **test order** (paid path your app uses); confirm DB/loyalty updates as designed.

### Step 2.2 — API version

- [ ] Note current Shopify API version in code; schedule upgrades before Shopify deprecations (calendar reminder).

---

## Phase 3 — Mobile app production build

**Goal:** What reviewers and users run is a **production EAS build**, not Expo Go.

### Step 3.1 — EAS environment

- [ ] In **EAS**, set production **`EXPO_PUBLIC_API_URL`** (and other `EXPO_PUBLIC_*`) to **production** endpoints — not localhost.
- [ ] Align with `shopifyApp/eas.json` / project secrets so **preview** and **production** profiles are intentional.

### Step 3.2 — Build & install

- [ ] Run **EAS Build** for **iOS** and **Android** (`production` profile).
- [ ] Install on **physical devices**; sign in; browse; cart; **checkout**; wishlist; orders (logged-in).

### Step 3.3 — Push notifications (if you ship them)

- [ ] Test push on a **standalone** build (Expo Go is limited).
- [ ] Confirm **Apple** / **Google** credentials in EAS for the project.

### Step 3.4 — Permissions

- [ ] Compare `app.json` **iOS usage strings** and **Android permissions** to **actual** features (camera, photos, storage).
- [ ] Remove or justify anything unused (store review questions).

---

## Phase 4 — App Store & Play Console

**Goal:** Listings and policy compliance.

### Step 4.1 — Legal URLs

- [ ] Host **Privacy Policy** and **Terms** (shop or site pages are fine).
- [ ] Set **`EXPO_PUBLIC_PRIVACY_URL`** / terms if the app reads them from env (see `shopifyApp/config/env.ts`).
- [ ] Add the same URLs to **App Store Connect** and **Play Console**.

### Step 4.2 — Store assets

- [ ] Prepare **screenshots** (required sizes per store).
- [ ] Short **description**, **keywords**, **support URL**, **marketing URL** (if used).

### Step 4.3 — Internal testing

- [ ] **TestFlight** (iOS) and **internal testing track** (Android) with a full happy path + login + purchase test.

---

## Phase 5 — Admin web (faceshine-admin)

**Goal:** Admin is production-safe if exposed to the internet.

### Step 5.1 — Hosting

- [ ] Serve admin over **HTTPS** on a stable domain.

### Step 5.2 — Backend alignment

- [ ] CORS allowlist includes **only** that admin origin (after Phase 1.2).

### Step 5.3 — Authorization

- [ ] Audit **every** `/admin/*` (or equivalent) route on the **server**: must enforce **admin role**, not only UI hiding.

### Step 5.4 — Auth hygiene

- [ ] Prefer mitigating **XSS** risk (JWT in `localStorage` is common but weaker): CSP, short-lived tokens, or httpOnly cookies if you invest further.

---

## Phase 6 — Database & operations

**Goal:** You can recover from mistakes and see failures.

### Step 6.1 — Backups

- [ ] Enable / confirm **Supabase** (or host) **backups**; document how to restore.

### Step 6.2 — Staging

- [ ] Optional but recommended: **staging** API + DB with same **migrations** as prod (`prisma migrate`).

### Step 6.3 — Monitoring

- [ ] **Uptime** check on `GET /health` (or equivalent).
- [ ] Optional: **Sentry** (or similar) for the mobile app in release builds.

---

## Phase 7 — Pre-submit gate (repeat each release)

- [ ] Phase 1 items still true after latest deploy.
- [ ] Production build tested on **two** physical devices (iOS + Android if you ship both).
- [ ] Test user can complete **checkout** and see **order** / **loyalty** if applicable.
- [ ] No known **P0** crashes; privacy links open correctly.

---

## Reference

- Deeper narrative: `PUBLISH_READINESS_REPORT.md` (repo root).
- Webhooks: `docs/WEBHOOK_RUNBOOK.md` (if present).

When every checkbox you care about for **your** launch is done, treat **100%** as achieved for that release — then iterate for the next version.
