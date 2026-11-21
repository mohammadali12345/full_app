# FaceShine — backend + admin release runbook (prepared 2026-11-21, NOT executed)

Nothing in this file has been run. Every ⛔ step needs the owner's explicit go-ahead at that moment.
No mobile OTA, no native build and no push notification is part of this release.

## 0. What is being released

| Part | From (live today) | To | Notes |
|---|---|---|---|
| Backend (Render) | `3237a72` on `hotfix/push-device-retention-live` | `026487c` on local branch `release/backend-admin-premium` (parent `3237a72`) | Exactly `3237a72` + the backend changes in `redesign/admin-premium`. One additive migration. |
| Admin (Vercel) | `1293ffc` on `stabilize/admin` | `redesign/admin-premium` at `633cf6a` or later docs-only commit | Fast-forward of `stabilize/admin`. Needs `/admin/overview`, so the backend goes first. |
| Mobile app | OTA `f51f9841` | **unchanged** | No OTA, no build. All mobile API contracts unchanged (tests: `contracts.pg.test.ts`). |

The backend release branch is a fast-forward from what Render deploys today: `git diff 3237a72 release/backend-admin-premium`
touches only `faceshine-backend/` (source, tests, one migration), never `shopifyApp/`.

## 1. Before deploying (no production change)

1. Owner reads `RELEASE-READINESS.md` and approves.
2. **Backup**: Supabase dashboard → Project → Database → Backups: confirm a daily backup from today exists (or
   enable Point-in-Time Recovery for the release window). The migration only adds; no row is changed or deleted.
3. **Environment check on Render** (Dashboard → service → Environment). No new variable is needed. Confirm:
   - set: `DATABASE_URL`, `JWT_SECRET`, `SHOPIFY_STORE_DOMAIN`, `SHOPIFY_API_VERSION`, `SHOPIFY_STOREFRONT_TOKEN`,
     `SHOPIFY_ADMIN_TOKEN`, `SHOPIFY_WEBHOOK_SECRET`, `EXPO_ACCESS_TOKEN`, `CORS_ORIGINS`, `NODE_ENV=production`;
   - **not** set (or empty): `SKIP_HMAC`, `ALLOW_NONPAID`, `ENABLE_DEBUG_ROUTES`, `BACKEND_DEBUG_LOGS`;
   - `CORS_ORIGINS` contains `https://full-app-flame.vercel.app` (and, only during step 3, the admin preview URL);
   - Render instance count = **1** (the broadcast lock is per process; see risks).
   - Build command still runs `npm install` (its `postinstall` runs `prisma generate && prisma migrate deploy`) and
     `npm run build`; start command `npm start`.
4. **Vercel check**: project env `VITE_API_URL=https://faceshine.onrender.com`, `VITE_SHOPIFY_STORE_HANDLE` set.
5. Read-only pre-check (same as on 2026-11-21): `_prisma_migrations` lists 7 finished migrations, none rolled back.

## 2. ⛔ Backend (Render)

1. `git push origin release/backend-admin-premium:refs/heads/hotfix/push-device-retention-live`
   (fast-forward from `3237a72`; refuse if git says non-fast-forward).
2. Render → Manual Deploy → Deploy latest commit (if auto-deploy is off).
3. In the build log expect: `Applying migration 20261121120000_webhook_idempotency_and_indexes` and
   `All migrations have been successfully applied.` (creates table `LoyaltyOrderCredit` + 4 indexes, milliseconds).
4. Smoke checks (§4 "Backend").
5. Watch Render logs for 30 minutes: `[webhook] order_synced_saved` for new orders, `loyalty_duplicate_skipped`
   for repeats, no `[http] request_failed`.

## 3. ⛔ Admin (Vercel)

1. `git push origin redesign/admin-premium:refs/heads/stabilize/admin` (fast-forward from `1293ffc`).
2. Vercel builds a preview. Add its URL to Render `CORS_ORIGINS` temporarily (Render restarts the service).
3. Owner signs in on the preview and runs §4 "Admin". Do not send a broadcast; cancel at the confirmation.
4. Vercel → that deployment → Promote to Production.
5. Remove the preview origin from `CORS_ORIGINS`.

## 4. Production smoke-test checklist (read-only; no sends, no edits)

Backend:
- [ ] `GET /health` → 200.
- [ ] `GET /admin/overview` without a token → 401 (route is new; 404 would mean the old build is live).
- [ ] Mobile contracts with a test customer account: sign in, `/users/me`, `/loyalty/balance` (same balance as before
      the deploy), `/loyalty/ledger`, catalogue, wishlist, cart → checkout URL created (do not pay).
- [ ] Next real order webhook: exactly one `order_paid` row and one `LoyaltyOrderCredit` row for that order
      (read-only SQL: `SELECT count(*) FROM "LoyaltyPoint" WHERE reason='order_paid' AND meta->>'order_id'='<id>'`).
- [ ] No `[http] request_failed` lines in Render logs.

Admin (signed in as the owner):
- [ ] Dashboard KPIs load (7D/30D/90D/12M); figures plausible against the old dashboard.
- [ ] Products: list loads, stock shown (one untracked product shows "—"), search works.
- [ ] Collections, Wishlists, App users (search, export CSV), App orders (open one, export CSV).
- [ ] Loyalty overview + members: totals load; member sheet balance equals that customer's app balance.
- [ ] Point-earning orders: open one order → detail loads (was "not found" before).
- [ ] Push page: recipient count shown (276 devices on 2026-11-21); open the confirmation and **cancel**.
- [ ] Sign out → token rejected.

## 5. Rollback

| Part | How | Data |
|---|---|---|
| Backend | Render → Events → redeploy `3237a72` (or push `3237a72` back with `--force-with-lease` only if the owner approves) | Leave the migration in place: the old code never reads `LoyaltyOrderCredit` or depends on the indexes. Nothing to restore. |
| Admin | Vercel → Instant Rollback to the `1293ffc` deployment | None. The `1293ffc` admin works with the new backend (all its routes are unchanged). |
| Database (only if ever required) | `DROP TABLE "LoyaltyOrderCredit"; DROP INDEX "Session_userId_idx", "LoyaltyPoint_userId_idx", "LoyaltyPoint_reason_createdAt_idx", "DeviceToken_userId_idx";` then delete that migration's row from `_prisma_migrations` | Not recommended; would re-open the duplicate-credit race. Needs separate approval. |

Order: if both must go back, roll back the **admin first**, then the backend (the new admin's dashboard needs
`/admin/overview`, which the old backend does not have).

Rollback triggers: `/health` not 200 for 2 minutes; webhook 5xx in logs; mobile login/catalogue errors; admin
pages failing to load data.
