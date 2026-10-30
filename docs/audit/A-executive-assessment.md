# Report A — Executive Assessment

## Overall rating: **44 / 100**: works and is published, but not production-hardened

FaceShine works on the happy path and has a sound architecture: the app talks only to your backend, and the backend holds every Shopify token. It is not yet a reliable commercial platform. Four confirmed defects can quietly corrupt business data or create store-compliance exposure. The system has **no automated tests, no CI, and no crash or error monitoring**, so problems in production are currently invisible. All weights and the method are in Report C.

## Is it production-ready?

**For browsing and buying:** yes, with caveats. Customers can browse, add to cart and complete a Shopify-hosted checkout.

**For loyalty, account deletion and admin reporting:** **no**. These have confirmed defects (below) that should be fixed before the next marketing push or loyalty campaign.

## The four things that matter most

| # | Problem | Why it matters | Fix ships via |
|---|---|---|---|
| 1 | **The duplicate check for loyalty awards never matches** (it compares a number with a string), and there is no database constraint behind it. Pending orders earn points; refunds never reverse them. | Balances, tiers and the admin "Sales/Orders" numbers can be inflated. This becomes real money as soon as points are redeemable. | Backend + Shopify webhook settings |
| 2 | **Account deletion fails for customers who have orders** (an invalid GraphQL field), and even when it succeeds it keeps email, devices and history. Deleted users keep getting pushes. | Apple and Google both require working in-app deletion. Privacy exposure. | Backend |
| 3 | **Database migration safety:** the schema is missing a model for a table that exists, so the next migration would drop it. Every `npm install` runs migrations automatically. The local `.env` points at a remote Supabase database. | One routine command on a developer laptop could change or drop production data. | Backend config |
| 4 | **The live app retries every failed request 3 times, including signup, checkout and deletion.** The fix exists but sits uncommitted in the working tree with 74 other changed files. | Duplicate actions, slow error messages, and fixes that cannot be released reproducibly. | **OTA** (after committing and QA) |

## Strongest areas

- **Security architecture:** Storefront and Admin tokens never reach the app; every admin route is checked against the database on the server; webhook HMAC is verified correctly; there are no secrets in git (only public URLs are committed).
- **Sound session design:** JWTs are tied to a session table, so logout and deletion actually revoke access.
- **Validation:** Zod schemas on every mutation, with generic error messages in production.
- **Admin "App Users" and "App Sales":** built on correct definitions (an idempotent `AppOrder` keyed by Shopify order id).
- **Release hygiene so far:** the 1.0.10 and 1.0.11 binaries share identical native dependencies and runtime `1.0.10`, so **one OTA update safely reaches both**.

## Weakest areas

| Area | Score | Headline |
|---|---:|---|
| Testing | 5 | Zero tests, no CI |
| Loyalty | 22 | Duplicate awards, no reversal, no redemption |
| Production readiness | 32 | No crash reporting, no error tracking, uncommitted release code |
| Accessibility | 35 | Most interactive elements have no labels |
| Search | 40 | No debounce; out-of-order results |
| Performance | 42 | A forced 3 s splash delays all data loading; serial request waterfalls; no caching |

## Good news for the release plan

Most of Phase 1 is **backend-only**, and most of Phase 2 is **OTA-deliverable** to every installed copy (runtime `1.0.10`). You need a new store build only for crash reporting (Sentry), secure token storage, permission clean-up, the notification icon, `expo-image`/FlashList, Expo patch updates and native checkout. Those can be bundled into **one** planned 1.1.0 native release (Report E).
