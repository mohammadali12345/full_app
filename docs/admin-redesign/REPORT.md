# FaceShine Admin — audit, redesign and isolated preview (2026-11-17)

**Status: local preview only. Nothing deployed, pushed or sent. Production untouched.**

| | |
|---|---|
| Branch | `redesign/admin-premium` (local worktree `C:\Users\Moham\Desktop\faceshine-admin-redesign`, not pushed) |
| Production baseline | admin `1293ffc` (Vercel, live since 2026-11-09) + backend `3237a72` (Render, live) — commit `0e027ec` puts both in one tree |
| Preview URL | http://127.0.0.1:5180 (loopback only) |
| Preview login | `C:\Users\Moham\Desktop\faceshine-admin-preview\preview-admin-login.txt` (preview database only) |

Note: the admin is **Vite + React 19 + Tailwind 4**, not Next.js as the brief assumed.

---

## 1. Isolation (verified, not just a branch)

| Layer | Production | Preview | How it is enforced |
|---|---|---|---|
| Code | `master` / deployed commits | `redesign/admin-premium` worktree | Separate folder; your main checkout's uncommitted edits were never touched |
| Database | Supabase (in local `faceshine-backend/.env`) | **New PostgreSQL cluster** `faceshine-admin-preview/pgdata`, 127.0.0.1:**5434** | `backend-guard.cjs` and `seed.cjs` exit unless `DATABASE_URL` is exactly that DB; `npm ci` was run with the preview URL, so `postinstall` migrated only the preview DB. The existing staging (5433) and the other project's PostgreSQL were not touched. |
| Backend | Render | Production code `3237a72` + fixes, on **127.0.0.1:4300** | Started with `node -r preview/backend-guard.cjs`; `listen()` forced to 127.0.0.1; runs from the preview folder so no `.env` is loaded |
| Secrets | Render env | Own random JWT secret; Storefront (read-only, public) token only | Guard refuses to start if `SHOPIFY_ADMIN_TOKEN`, `SHOPIFY_WEBHOOK_SECRET`, `EXPO_ACCESS_TOKEN`, `SKIP_HMAC`, `ALLOW_NONPAID`, `ENABLE_DEBUG_ROUTES` are set |
| Push | Expo | **Mocked** | Guard answers `exp.host` send/receipt calls locally (log line `push MOCKED … nothing delivered`). The e2e run's 2 broadcasts and every test hit only the mock. |
| Shopify | Admin + Storefront | Storefront **read queries only** | GraphQL mutations refused; Admin API never contacted (products/collections reads are answered from Storefront); all other hosts refused |
| Admin frontend | Vercel | Vite on **127.0.0.1:5180**, `--mode preview` | `.env.preview` → loopback API; the client refuses non-loopback API URLs in preview mode; yellow "Local preview" banner on every page |

Production build check: `vite build` (production mode) bundles only `https://faceshine.onrender.com`; no preview URL, test logins or secret names in the bundle.

Run it again: `bash preview/run-preview.sh db-start | seed | build | backend | admin` (see `preview/`).

---

## 2. Feature inventory and audit

Legend: ✅ works · ⚠️ works with problems · ❌ broken/fake

| Page / feature | Before (prod `1293ffc`) | Data source | Server-side auth | Now |
|---|---|---|---|---|
| Login | ⚠️ any customer could enter the UI shell (APIs then 403) | `POST /auth/login` (bcrypt for ADMIN) | ✅ | Non-admins refused; session expiry message |
| Logout | ❌ only deleted the token in the browser; the session stayed valid for 30 days | — | — | Calls `/auth/logout` → token rejected (verified 401) |
| Dashboard | ❌ **fabricated** trends ("▲12.5%", "+24 this week", "▲8.2%", "▲15.3%"); "Active users" = every DB row (admins, guest, deleted); points shown as 10% of order total (real rule: 1 point per unit) | loyalty `order_paid` rows | ✅ | Rebuilt on new read-only `/admin/overview`; real period comparisons; unmeasurable metrics listed, not estimated |
| Analytics | ⚠️ same loyalty-derived "sales" | same | ✅ | Period table + 4 charts + CSV export from `/admin/overview` |
| App users + giveaway | ❌ **"Selected users" draw ignored the selection** — winners came from all users (validation stripped the IDs) | `/admin/app-users*` | ✅ | Server honours the selection; confirmation dialog |
| Users (DB) | ⚠️ hard delete with `window.confirm`; could delete other admins and the shared guest account (which owns every signed-out device) | `/admin/users` | ✅ | "All accounts": server refuses admin/guest deletes; typed-email confirmation |
| Loyalty / User loyalty | ❌ **both pages always failed**: `/admin/loyalty/users` and `/stats` were shadowed by `/loyalty/:userId` → 404 "User not found" | loyalty ledger | ✅ | Route order fixed; Overview + Members tabs + per-member ledger drawer |
| Orders / Order details | ⚠️ derived from loyalty credits (status always "paid", no items); **Refund / Fulfil buttons called endpoints that don't exist** | loyalty ledger | ✅ | Kept as "Point-earning orders"; dead buttons replaced by Shopify link |
| App sales | ✅ real Shopify webhook mirror | `AppOrder` | ✅ | "App orders" with detail drawer, Shopify deep link |
| Products | ❌ create/edit/delete/get-by-id endpoints don't exist; "Sync" counted products and saved nothing | Shopify Admin API | ✅ | Read-only catalog with stock badges + "Manage in Shopify" |
| Collections | ✅ | Storefront `/shopify/categories` | public | Card grid, search, handles shown |
| Wishlist | ✅ raw list | `/admin/wishlist` | ✅ | Adds "by product" demand view |
| Push broadcast | ✅ (safety work from the Nov release) but: "Priority" did nothing; templates included per-customer texts ("Order #12345 confirmed", "You earned 150 points") that a broadcast would send to everyone | `/admin/push/*` | ✅ | Same send/idempotency/confirm logic; inline validation; broadcast-safe templates whose `[placeholders]` block sending |
| Push test to one customer | ✅ | `/admin/push/test` | ✅ | Restyled; dialog instead of `window.confirm` |
| Push history + receipts | ✅ | `PushNotification` | ✅ | Restyled; toasts instead of `alert` |
| Settings | ❌ **entirely fake**: no backend endpoint; store/theme/2FA/session-timeout switches did nothing | none | — | Replaced by honest "System & settings" (health, environment, session, what's managed where) |

### Severity-ranked findings

**Critical / High**
1. **Customers without a name never received broadcasts** (and were missing from App Users, exports and giveaways). Prisma `NOT: { name: MARKER }` compiles to SQL `NOT (name = $1)`, which is never true for NULL. Proven on PostgreSQL: preview recipients 88 → 99, eligible users 71 → 84 after the fix. *Production impact unknown* — needs a read-only count of `User.name IS NULL` before deploy.
2. **Giveaway "selected participants" was ignored server-side** — a draw "among 5 selected" picked from everyone.
3. **Dashboard showed invented growth numbers** and mislabelled totals as "Active users".
4. **Logout didn't revoke the session** (30-day bearer token stayed valid).
5. **Admin could hard-delete other admins and the guest account** (the latter silently removes every guest device from broadcasts).

**Medium**
6. Loyalty pages broken by route order (both always 404).
7. Fake controls: Settings page, product CRUD/sync, order refund/fulfil, push priority.
8. Broadcast templates with per-customer content.
9. Admin token in `localStorage` (XSS-exposed); 30-day sessions, no idle timeout, no 2FA.
10. No admin audit log (only broadcasts record a sender; deletions now logged to server logs).

**Low**
11. `faceshine-admin/.env` (production API URL) is committed — no secret, but easy to misuse.
12. Old admin had 14 lint errors and `console.log` of API data in Push.
13. Mobile app calls `/loyalty/earn` and `/loyalty/burn`, which the backend doesn't have (mobile, out of scope).

---

## 3. How well can the admin run the mobile app?

| Need | Today | Where it belongs |
|---|---|---|
| Push broadcasts / single-device test / receipts | ✅ admin | admin |
| See customers, devices, loyalty balances, app orders, wishlists | ✅ admin (now complete and correct) | admin |
| Catalog, prices, stock, collections, banners, discounts, refunds, fulfilment | Shopify (app reads live) | **Keep in Shopify** — do not duplicate |
| Change app screens/text | Expo OTA (owner-approved) | Expo |
| Icons, permissions, native SDKs | store release | App Store / Play |

**Gaps worth building (proposals, not done):**
- **Manual loyalty adjustment** with a required reason (backend `POST /loyalty/add` already exists and is admin-only; needs UI + audit trail). Medium effort.
- **Audit log table** (who deleted/sent/drew/adjusted what). Needs a migration.
- **Targeted broadcasts** (opted-in customers only / platform / customers with orders) — today the audience is a label only.
- **Remote app config** (maintenance message, minimum version, feature flags): needs a backend settings table **and** app support → OTA.
- **"Last seen" on devices** to measure active users honestly: small backend change + app sends a heartbeat (OTA).
- Admin hardening: httpOnly cookie session, shorter admin TTL, 2FA.

---

## 4. Design system

- **Direction:** ink-black + FaceShine yellow from the app icon; yellow only as accent (active nav bar, marks, highlights), never as text on white.
- **Type:** Inter with `cv11/ss01/ss03`, tabular numbers for all figures; 24/15/13.5/12.5 px scale.
- **Colour tokens** in `src/index.css` (`ink-*`, `brand-*`, `success/warning/danger/info`), chart palette in `ui/chartTheme.ts`.
- **Components** (`src/ui`): Button, IconButton, Badge, Card/CardHeader, PageHeader, Notice, Field/Input/Select/Textarea/SearchInput/Checkbox, Segmented, Tabs, Skeleton/Empty/Error states, Dialog and Drawer (focus trap, Escape, focus restore, non-dismissable while sending), Table kit (sort, pagination, skeleton rows), KpiCard with honest period change, charts, toasts.
- **Navigation:** grouped dark sidebar (Overview · Customers · Commerce · Engagement · System), breadcrumbs, Ctrl+K page palette, mobile drawer, skip link.
- **Motion:** 140–200 ms fades/slides, spring nav indicator, respects `prefers-reduced-motion`.

---

## 5. Verification (all run on 2026-11-17)

| Check | Result |
|---|---|
| Backend `tsc --noEmit` | pass |
| Backend tests (vitest) | **119/119** (104 existing + 15 new) |
| Admin `tsc -b` | pass |
| Admin ESLint | **0 problems** (was 14 errors) |
| Admin unit tests (broadcast safety) | **19/19** (unchanged) |
| Admin production `vite build` | pass; bundle → only `faceshine.onrender.com` |
| Browser e2e (`preview/e2e.mjs`, Chromium) | **66/66** — see `e2e-results.json` |

Browser e2e covers: login redirect, non-admin refusal, wrong password, every page × desktop 1440 / tablet 834 / phone 390 (render, no error state, no horizontal scroll), Ctrl+K, legacy redirect, 404, dashboard has no fabricated text, range switching, error state with retry, loading skeleton, loyalty drawer + Escape, order drawer, giveaway restricted to selection, admin delete disabled, typed delete confirmation, template placeholders blocked, real recipient count in confirmation, mocked broadcast recorded, duplicate guard asks for confirmation, mobile nav, **sign-out revokes the token (401)**, no console errors, no external hosts except fonts/Shopify CDN.

Screenshots: `docs/admin-redesign/screenshots/` (39 files: every page at desktop and phone, key pages at tablet, dialogs, drawers, loading and error states).

**Not verified:** real Expo delivery, real Shopify Admin API responses (preview substitutes Storefront data; inventory shows "—"), production data volumes/performance, Safari/Firefox, screen readers beyond keyboard and ARIA checks.

---

## 6. Changes in the branch

| Commit | What |
|---|---|
| `0e027ec` | Baseline: production admin + production backend |
| `4931632` | Preview stack (guard, seed, launcher) |
| `61f4bd9` | `/admin/overview`; loyalty route order; giveaway selection; delete guard |
| `518ffd2` | NULL-safe "not deleted" filter (broadcasts, App Users, giveaways) |
| `d1af394` + follow-up | Admin redesign, design system, all pages; reach-card fix; e2e suite |

No Prisma schema change, no migration, no new runtime dependency (backend or admin). API contracts unchanged, except that responses now include the correct rows: more recipients and app users after fix 1, and draws limited to the selection after fix 2.

---

## 7. Production deployment plan (for later approval — each ⛔ needs your explicit OK)

**Before anything:** a read-only production count of nameless accounts and their devices, so you know how many more phones the next broadcast will reach.

1. ⛔ **Backend first** (the new admin needs `/admin/overview`). Merge only `faceshine-backend` changes from `61f4bd9` + `518ffd2` onto `3237a72`, test against staging (5433), then push to `hotfix/push-device-retention-live` and deploy on Render. "No pending migrations" expected. Verify `/health`, `/admin/overview` 401 without auth, `/admin/loyalty/users` 200 with admin auth, and the broadcast preview count (expect it to rise by step 0's number). Rollback: redeploy `3237a72`.
   - Compatibility: the current admin `1293ffc` works with the new backend: all old endpoints are unchanged, and the old Loyalty pages simply start working.
2. ⛔ **Admin** on a Vercel preview deployment → you sign in and check → Promote. Rollback: Vercel Instant Rollback to `1293ffc`.
   - The new admin with the **old** backend is **not OK**: the Dashboard and Analytics have no `/admin/overview`. Deploy the backend first.
3. No mobile OTA and no native build are needed.
4. Recommended afterwards: one test push to an owner device; one giveaway dry-run in "selected" mode with 2 users.
