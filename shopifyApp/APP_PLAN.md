# FaceShine Mobile App – Release Readiness Plan

This plan captures the outstanding work required before we can ship the Shopify-connected mobile experience. Tasks are grouped by theme so they can be turned into tickets or workstreams.

## 1. Secure Shopify Connectivity
- Remove embedded Storefront/Admin tokens from the React Native bundle; load them only on the backend via environment variables.
- Update `shopifyApp/api/shopify.ts` so every helper calls the backend proxy and never falls back to direct Shopify requests (surface a friendly error instead).
- Confirm backend proxy routes enforce auth and rate limits once tokens are no longer exposed.

## 2. Cart & Checkout Reliability
- Ensure product endpoints (`/shopify/collections/all/products`, `/products`, search, etc.) always return the correct variant IDs.
- Refactor `normalizeVariantId` and cart flows to retain real variant IDs instead of fabricating them from product IDs.
- Fix `/shopify/checkout` to read the cartCreate payload from the already-unwrapped `sf` response, and verify an end-to-end checkout using real variant IDs.

## 3. Authentication Parity
- Decide on the supported session contract: either implement `/auth/logout`, `/auth/refresh`, and Shopify SSO endpoints expected by the app, or update the app’s auth layer to match the backend’s current routes.
- Integrate the Shopify customer login flow (`/auth/shopify/login`) in the mobile app so store logins propagate to app sessions.
- Add logout handling on both client and server sides once the contract is finalised.

## 4. Loyalty Programme Completion
- Add the missing loyalty endpoints the app expects (e.g. `/loyalty/ledger`, pagination) or adjust the app to the backend’s existing `/balance` response.
- Tie the redemption flow to an actual Shopify discount mechanism (discount code creation, automatic discount, or similar).
- Provide user-facing messaging for earned/redeemed points, including failure states.

## 5. Wishlist & Profile Sync
- Double-check wishlist endpoints for authenticated users and confirm guest-to-user merge logic after the auth changes.
- Improve client-side feedback when wishlist actions fail due to auth or network issues.
- Ensure Shopify account data (name, email) syncs into the app profile after login.

## 6. QA, Tooling & Release Checklist
- Add integration tests around products, wishlist, loyalty, and checkout (mocking Shopify responses where necessary).
- Run full smoke tests on a staging Shopify store covering signup/login, browse/search, wishlist, loyalty accrual, checkout, and redemption.
- Document deployment steps (env setup, tunnels, Expo/EAS configuration) so the release is reproducible.
- Prepare analytics/monitoring hooks (Sentry, console logging) to track errors post-launch.

> Tip: convert each bullet into a tracked issue or TODO. Addressing themes 1–3 are blockers for any public release.









