# Behaviour baseline (before the reliability phase)

Recorded 2026-11-21 from the code on `redesign/admin-premium` at `2e1bc1d`. Backend base is the production backend
`3237a72` plus the admin fixes already on this branch. This file is the reference for "preserve existing behaviour":
every later change is checked against it.

## 1. Authentication and sessions

| Rule | Where |
|---|---|
| `POST /auth/login {email,password}` → `{token,user}`. ADMIN accounts are checked with bcrypt only (never via Shopify). Customer accounts may be checked via Shopify. Deleted-in-app accounts get 403. | `routes/auth.ts` |
| Login rate limit: 12 attempts per email+IP per window, held in memory. | `middleware/authRateLimit.ts` |
| Token = HS256 JWT `{sub, jti}`, expires in 30 days; a `Session` row with the same `jti` must exist and not be expired, otherwise 401. | `lib/jwt.ts`, `middleware/auth.ts` |
| `POST /auth/logout` deletes the session row for the token's `jti`; always answers 204. | `routes/auth.ts` |
| Every `/admin/*` route: `auth` and then `adminOnly` (role must be `ADMIN`, read fresh from the DB on every request; otherwise 403). | `middleware/adminOnly.ts` |
| Admin UI: token in `localStorage` (`faceshine_admin_token`); any 401 sends the user to `/login?expired=1`; customer accounts are signed out right after login. | `faceshine-admin/src/api/*`, `pages/Login.tsx` |

## 2. Loyalty (do not change without owner approval)

| Rule | Where |
|---|---|
| Points are credited by the Shopify webhook for topics `orders/paid` and `orders/create` when `financial_status` is `paid` **or `pending`**. Points = ⌊order total⌋ (first non-empty of total_price, current_total_price, subtotal, line items, price sets). 0 points → nothing written. | `routes/webhooks.ts` |
| One credit per order is intended: before writing, the webhook looks for an `order_paid` row of the same user whose `meta.order_id` equals the order id. | `routes/webhooks.ts` |
| Ledger row meta: `{order_id: <Shopify numeric id>, order_number, total_price, financial_status}`. | `routes/webhooks.ts` |
| Balance = SUM(delta) of all the user's rows (app `GET /loyalty/balance`). Tiers: ≥1000 Glow Expert, ≥501 Glow Pro, ≥101 Glow Up, ≥0 Glow Ready. | `routes/loyalty.ts` |
| Redeem (app) writes a negative row; admin-only `POST /loyalty/add` writes any delta (no admin UI uses it). | `routes/loyalty.ts` |
| Admin views: `/admin/loyalty/users` (per user: totalPoints = Σdelta, earned = Σpositive, spent = |Σnegative|, orderCount = #order_paid, lastActivity), `/admin/loyalty/stats` (issued, redeemed, avg per user, top 10 by Σdelta), `/admin/loyalty/:userId` (latest 100 rows + balance). | `routes/admin.ts` |
| **Published mobile app (OTA `f51f9841` = source `a88724e`), checked 2026-11-21:** the Account tab shows a "GLOW POINTS" card (balance + tier name from `/loyalty/balance`) and a "Rewards — View points & perks" row opening the Rewards screen (balance, tiers, "How to earn") and rewards history (`/loyalty/ledger`). The app never calls redeem, earn or burn. So loyalty is already visible to customers and already earning in production (2,184 `order_paid` rows, latest 2026-11-21); there is no feature flag. This release keeps all of it exactly as is: no new screens, flags or earning rules. | `shopifyApp/app/(tabs)/two.tsx`, `rewards.tsx` at `a88724e` |
| Release 2026-11-21: one credit per Shopify order is enforced by the database (`LoyaltyOrderCredit` primary key) in addition to the ledger check; earning rule, statuses and amounts unchanged. Redeem runs under a per-customer lock (same rule, same responses). | `lib/orderCredit.ts`, `routes/loyalty.ts` |

## 3. Giveaways (do not change without owner approval)

| Rule | Where |
|---|---|
| Eligible = role USER, has a password, not the guest account, not deleted-in-app (NULL names included). | `lib/appUsers.ts` |
| `selectionMode: "selected"` draws only among the selected ids that are eligible; `"allEligible"` draws among all eligible. Winners = min(requested, pool) chosen with `crypto.randomInt`, without replacement. Every draw is stored (`GiveawayDraw`). | `routes/adminAppUsers.ts` |

## 4. Push notifications (do not change recipients or sending without owner approval)

| Rule | Where |
|---|---|
| Broadcast recipients = every device token whose user has notifications on and is not deleted-in-app (NULL-safe), each token once, guests included. The "audience" field is only a label. | `admin.ts broadcastRecipients`, `lib/pushTargets.ts` |
| Safety: one broadcast at a time (in-memory lock → 409), idempotency key replays the stored result, same content within 30 min needs `allowRepeat` (409 `DUPLICATE_BROADCAST`), history row written **before** sending (if it cannot be written nothing is sent), Expo batches of 90, `DeviceNotRegistered` tokens deleted. | `routes/admin.ts`, `lib/broadcastGuard.ts` |
| Product destination: id normalised to a GID, existence checked, sent even if the check fails (logged). `category` is renamed to `notificationCategory` for published app compatibility. | `routes/admin.ts` |
| Single-customer test: only when the customer has notifications on and exactly one device, which the admin confirmed (`expectedDevices`). | `routes/adminPushTest.ts` |

## 5. Commerce

| Rule | Where |
|---|---|
| App orders = `AppOrder` rows with source `mobile_app`, upserted by the webhook; list is server-paginated with search and a `financialStatus` filter; CSV follows the search only. | `routes/adminAppSales.ts` |
| Point-earning orders = latest 500 `order_paid` ledger rows; detail looks the order up by `meta.order_id`. | `routes/admin.ts` |
| Products (admin) = Shopify Admin API, 25 per page with cursor; stock = sum of variant `inventoryQuantity` that are not null; status = `publishedAt ? active : draft`. Push picker uses the Storefront API (only products for sale). Read-only. | `routes/admin.ts` |
| Collections (admin page) = public `GET /shopify/categories` (same data the app menu uses); push picker uses Admin API collections. Read-only. | `routes/shopify.ts`, `routes/admin.ts` |

## 6. Accounts

| Rule | Where |
|---|---|
| `GET /admin/users` = every User row (id, email, name, createdAt, role). | `routes/admin.ts` |
| `DELETE /admin/users/:id` refuses yourself (400), admins (400 `ADMIN_ACCOUNT`), the guest account (400 `GUEST_ACCOUNT`), unknown (404); otherwise hard delete (cascade: sessions, points, devices, wishlist). UI requires typing the exact email. | `routes/admin.ts`, `pages/Accounts.tsx` |

## 7. Mobile app contract (must not change)

The published app calls `/auth/*`, `/users/*`, `/loyalty/balance|ledger|redeem`, `/devices/*`, `/shopify/*`, `/orders/*`, `/wishlist/*`.
Request and response shapes of these routes are out of scope for this phase; any change to them needs owner approval.
