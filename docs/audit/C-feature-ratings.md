# Report C — Feature-by-Feature Ratings

## Scoring method

- Each category is scored 0–100 from **code evidence only**. 90+ = industry-leading; 75–89 = solid and production-hardened; 60–74 = works, with clear gaps; 40–59 = works on the happy path, with material defects or risks; below 40 = broken or missing fundamentals.
- A category's score is capped when it has a confirmed Critical defect (max 40) or High defect (max 65).
- **Unverified** means the category cannot be judged without devices, screenshots, production data or service access. It is left out of the weighted total.
- Weights reflect commercial risk for a Shopify-backed shop: money, data integrity and security count most.

## Scorecard

| Category | Weight | Score /100 | Evidence | Main weaknesses |
|---|---:|---:|---|---|
| Architecture | 5 | **68** | Clean three-tier split. Shopify tokens server-side. Mobile → backend → Shopify proxy. Typed API layer. | Route files of 975–994 lines. Duplicated or legacy routes (`/products`, `/orders/create`). No cache layer. In-memory state blocks horizontal scaling. |
| Code quality | 4 | **55** | `tsc` passes in all three projects. Strict backend tsconfig. | Admin has 15 lint errors, including `rules-of-hooks`. No linter for mobile or backend. `any` everywhere. Screens of 1,000+ lines. Debug `console.log` in production code. |
| UI/UX visual design | — | **Unverified** | Code shows NativeWind theme, skeletons, empty states and an offline banner. | Needs screenshots or device review. Code-level UX issues are scored in the rows below. |
| Navigation | 1 | **62** | expo-router tabs, typed routes, cold-start notification routing, `returnTo` params. | PDP and order details are hidden *tabs* rather than stack screens, which makes back behaviour fragile. Typed-route casts are needed. |
| Home screen | 2 | **48** | Banners, collection blocks, skeletons, a request-in-flight guard. | Forced 3 s splash. Serial request waterfall. The categories endpoint pages through every product. No caching. `.map` instead of virtualized lists. |
| Search | 2 | **40** | Category tiles, recently viewed, add to cart from results. | No debounce or cancellation (out-of-order results). Only 20 results, no pagination. No sort or filter in search. |
| Product browsing (categories/collections) | 2 | **50** | Collection screen with price/tag filters and a filter modal. | Capped at 100 products, no pagination. Filtering happens on a truncated set. Lists are not virtualized. Full-size images. |
| Product details | 2 | **58** | Variant matching by `selectedOptions`, image gallery, related products, wishlist. | **Out-of-stock items can be added** (B-H4). Blocking alerts. Up to 10 full-size images. |
| Cart and checkout | 8 | **45** | Server-created Shopify cart with an app attribution attribute. Persisted, sanitized cart. Hosted Shopify checkout (PCI handled by Shopify). | Thank-you detection probably misses the current checkout URLs. Browser fallback opens an empty web cart. No buyer identity. No cart revalidation. HEAD retries the checkout POST. No native wallets in the WebView. |
| Authentication | 7 | **55** | Bcrypt. Session table with revocation. Zod validation. Auth rate limits. Generic production errors. Forgot-password endpoint (the mobile screen is only in the WT). | JWT in AsyncStorage + `allowBackup`. 30-day tokens, no refresh. Admins share the customer login, no MFA. In-memory limiter. Account-deletion defect (B-C3). HEAD retries signup. |
| Loyalty system | 7 | **22** | Ledger model (append-only deltas). Tiers. Purchase-only earning. | **Duplicate awards (B-C1)**, pending orders earn, no refund or cancel reversal, broken admin cancel, redeem race, redemption missing from the app, points can be redirected via the cart email. |
| Push notifications | 3 | **50** | projectId-based token, permission flow, server preference toggle, cold-start routing, `DeviceNotRegistered` pruning, product/collection deep links. | **Guest-token deletion bug (B-H2)**. Deleted users still get pushes. No receipts. Synchronous broadcast. No stored history. Colour notification icon. |
| Backend APIs | 6 | **52** | Consistent auth middleware, Zod bodies, ownership checks on orders. | No error handler or logger. Upstream error leakage. Dead endpoints. Unpaginated admin lists. Old Shopify API version. |
| Database | 5 | **45** | Sensible relations, cascades, unique wishlist key, idempotent `AppOrder`. | **Schema drift plus auto-migrate on install (B-C4)**. Missing indexes. Business keys stored inside JSON `meta`. No constraint against duplicate awards. Backups unverified. |
| Shopify integration | 4 | **48** | Storefront for catalog and cart, Admin for customers and orders, HMAC webhooks. | API version 2023-10. `checkoutCreate` dead code. Heavy categories crawl. No caching. No buyer identity. `customerUpdate` field bug. |
| Admin dashboard | 4 | **50** | Responsive layout (recent work). App Users and App Sales use correct definitions. CSV export. Fair giveaway draw. Push composer with product picker. | **Dashboard KPIs mislabelled (B-H7)**. Refund, product edit and Settings call missing APIs (B-H8). Token in localStorage. Logout without revocation. Lint errors. |
| Security | 11 | **50** | No auth bypass found. Admin enforced on the server. HMAC timing-safe. Secrets not in git. CORS allowlist. Helmet. | Account deletion and privacy (B-C3). Vulnerable `jws`/`proxy-addr`. Token storage. Cart-attribute email trust. No MFA. Error leakage. No dependency or secret scanning in CI. |
| Performance | 6 | **42** (code-level) | Skeletons, request-in-flight guard, smaller banners in the WT. | 3 s fixed splash. Serial waterfalls. No caching. Non-virtualized lists. Unsized images. Web bundle about 2.9 MB (web export, not Hermes). Device metrics unverified. |
| Accessibility | 2 | **35** | `accessibilityLabel` in 33 places, `accessibilityRole` in 23 (mostly cart and auth). | Most product cards, tiles and icon buttons have no labels. Dynamic type and contrast unverified. |
| Testing | 6 | **5** | — | Zero automated tests in all three projects. No CI. No E2E. |
| Scalability | 2 | **42** | Stateless JWT plus a DB session lookup. Prisma connection pooling. | In-memory limiter. No cache. Synchronous push broadcast. Full ledger scans. Unpaginated admin lists. Categories crawl grows with catalog size. |
| Production readiness and observability | 6 | **32** | Health endpoint, scrubbed operational logs, restart policy. | No crash reporting, no APM or uptime monitoring, no error handler. 75 uncommitted files. Release branch ≠ `master`. Backups and restore untested. |
| Deployment and updates | 5 | **50** | EAS channels (`preview`/`production`), update URL configured, runtime consistent across the 1.0.10 and 1.0.11 binaries, autoIncrement. | Manual runtimeVersion in two files. Committed `android/` drift. No staging backend. No CI or CD. No documented rollback. Deploy-target ambiguity (Render vs Railway, Vercel vs Netlify). |

## Weighted overall score

| | |
|---|---|
| Sum of weights | 100 (UI/UX visual is left out as unverified) |
| Weighted score | **44 / 100** (Σ weight × score / 100 = 4,420 / 100) |

**How to read 44:** the app works and is published, and its architecture is fundamentally sound. But it has no automated safety net, and the loyalty data, account deletion and database migrations each have confirmed defects that can quietly corrupt data or create compliance exposure. These are estimates, not measurements: Phase 1 of Report D would move the score to roughly **55–58**. Adding Phase 2 plus tests and monitoring would bring it to about **65–70**.

## Feature notes not covered by the table

- **Wishlist:** server-backed with a local guest copy and sync (`context/WishlistContext.tsx`, `routes/wishlist.ts`). Reasonable. Rated as part of Product details.
- **Orders history:** Shopify Admin customer orders, with an ownership check. Good. Fulfillment and tracking display not verified on device.
- **Recently viewed:** exists (`hooks/useRecentlyViewed.tsx`, used in search). So it is **not** recommended as a new feature.
- **Giveaways:** draws are server-side with `crypto.randomInt`, with history in `GiveawayDraw`. Solid.
- **Offline:** an `OfflineBanner` and a cached session exist. The cart works offline. Catalog screens have no cache, so they are empty offline.
