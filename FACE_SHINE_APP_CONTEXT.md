# FaceShine Mobile App — Developer Context

> Generated from actual codebase analysis (`shopifyApp/` + related `faceshine-backend/`).  
> Mobile app path: `shopifyApp/`. Monorepo also contains `faceshine-backend/` (API) and `faceshine-admin/` (web admin).

---

## What the App Does

FaceShine is a **K-beauty e-commerce mobile app** for the Shopify store at **faceshine.me** (Shopify domain: `face-shine1.myshopify.com`). Users browse products and collections, search, manage a local cart, check out via Shopify, sign in to sync wishlist/orders/loyalty points, and receive push notifications.

The app does **not** call Shopify directly. All catalog, checkout, auth, orders, wishlist, loyalty, and push traffic goes through the **FaceShine backend** (`EXPO_PUBLIC_API_URL`, production: `https://faceshine.onrender.com`).

---

## Framework, Language, Architecture, Key Packages

| Layer | Technology |
|-------|------------|
| Framework | **Expo SDK ~54** (managed workflow + dev client) |
| Language | **TypeScript** (strict) |
| UI | **React 19** + **React Native 0.81** |
| Routing | **Expo Router ~6** (file-based, typed routes experiment enabled) |
| Styling | **NativeWind v4** + Tailwind CSS; `global.css` loaded in root layout |
| State | React Context (Auth, Cart, Wishlist; Loyalty context exists but see bugs) |
| Storage | `@react-native-async-storage/async-storage` |
| Networking | `fetch` via `api/http.ts` with retry/timeout |
| Checkout UI | `react-native-webview` (in-app Shopify checkout) |
| Push | `expo-notifications` + Firebase/FCM (`google-services.json`) |
| Crash reporting | Optional `@sentry/react-native` (not in `package.json`; graceful no-op if missing) |
| Updates | **EAS Update** (`expo-updates`, runtime version in `app.json`) |
| Path alias | `@/*` → project root (`tsconfig.json`) |

**Main entry:** `package.json` → `"main": "expo-router/entry"` → `app/_layout.tsx`

**New Architecture:** enabled (`newArchEnabled: true` in `app.json` and Android).

---

## Full Folder / Project Structure

```
faceshine/
├── FACE_SHINE_APP_CONTEXT.md          ← this file
├── faceshine-backend/                 ← Node/Express API (Shopify proxy, auth, DB)
├── faceshine-admin/                   ← Vite admin dashboard (not used by mobile app)
└── shopifyApp/                        ← MOBILE APP
    ├── app/                           ← Expo Router screens
    │   ├── _layout.tsx                ← Root layout, providers, splash
    │   ├── (tabs)/                    ← Bottom tab navigator
    │   │   ├── _layout.tsx
    │   │   ├── index.tsx              ← Home
    │   │   ├── categories.tsx
    │   │   ├── wishlist.tsx
    │   │   ├── cart.tsx
    │   │   ├── two.tsx                ← Account (tab label: "Account")
    │   │   ├── product-details.tsx    ← Hidden tab (PDP)
    │   │   ├── product-list.tsx       ← Hidden tab
    │   │   ├── orders.tsx             ← Hidden tab
    │   │   ├── order-details.tsx      ← Hidden tab
    │   │   ├── payment.tsx            ← Hidden tab (stub)
    │   │   └── rewards.tsx            ← Hidden tab
    │   ├── collection/[handle].tsx    ← Collection PLP with filters
    │   ├── search.tsx
    │   ├── login.tsx / signup.tsx
    │   ├── settings.tsx
    │   ├── rewards-history.tsx
    │   ├── notification-detail.tsx
    │   ├── profile.tsx                ← Orphaned legacy screen
    │   └── welcome.tsx                ← Orphaned legacy screen
    ├── api/                           ← Backend HTTP clients
    ├── components/                    ← Reusable UI
    ├── config/                        ← env.ts, endpoints.ts
    ├── constants/                     ← App-side static config (banners, category maps)
    ├── context/                       ← Auth, Cart, Wishlist, Loyalty
    ├── hooks/
    ├── types/
    ├── utils/
    ├── assets/                        ← Icons, bundled banners, search tiles
    ├── android/                       ← Native Android (prebuild); no ios/ folder
    ├── plugins/withAndroidGradleWrapper.js
    ├── app.json / eas.json
    └── package.json
```

---

## Navigation & Main Screens

### Root stack (`app/_layout.tsx`)
- `initialRouteName="(tabs)"`
- Registered stack screens: `login`, `signup`, `notification-detail`, `(tabs)`
- Other routes (`search`, `settings`, `collection/[handle]`, `rewards-history`, etc.) are auto-discovered by Expo Router

### Bottom tabs (`app/(tabs)/_layout.tsx`) — visible
| Route | Tab title | Purpose |
|-------|-----------|---------|
| `index` | Home | Banners, featured products, collection carousels |
| `categories` | Categories | Collection grid / brand browsing |
| `wishlist` | Wishlist | Saved products (local + server sync) |
| `cart` | Cart | Line items, checkout |
| `two` | Account | Profile, points, settings links, logout |

### Hidden tab screens (`href: null`)
`order-details`, `orders`, `payment`, `product-details`, `product-list`, `rewards`

### Other routes
| Path | File | Purpose |
|------|------|---------|
| `/search` | `app/search.tsx` | Search, recently viewed, category tiles |
| `/collection/[handle]` | `app/collection/[handle].tsx` | Collection product list + price/sort filters |
| `/login`, `/signup` | Auth screens | Email/password auth |
| `/settings` | Settings, legal links, push toggle duplicate |
| `/rewards-history` | Loyalty ledger |
| `/notification-detail` | Fallback push content viewer |

---

## User Flow: Launch → Checkout → Order

1. **Launch** — `SplashScreen.preventAutoHideAsync()` until fonts load; then **`StartupSplash`** (~3s animated logo).
2. **Home** — `(tabs)/index`: loads bundled promo banners + Shopify collections/products via backend.
3. **Browse** — User taps product → `(tabs)/product-details?id=...` (variant selection, add to cart/wishlist).
4. **Collection path** — Categories / home carousels → `/collection/[handle]` or `(tabs)/product-list`.
5. **Search** — `/search` → backend `/shopify/search`.
6. **Cart** — `(tabs)/cart`: qty edit, remove; persisted locally.
7. **Checkout** — Cart calls `createShopifyCheckout()` → `POST /shopify/checkout` → receives `webUrl` → **WebView modal** loads Shopify checkout.
8. **Order complete** — WebView URL contains `/thank_you` → cart cleared, alert with links to Account or Home.
9. **Post-purchase** — Shopify webhook → backend awards loyalty points + stores order; logged-in user sees orders via `GET /orders/my-orders` (screen exists but Account tab does not navigate there yet).

Guest checkout is supported (no login required for cart/checkout). Logged-in user's email is passed to checkout as cart attribute `_app_user_email` for order matching.

---

## Shopify Integration

### Mobile → Backend endpoints (`config/endpoints.ts` → `api/shopify.ts`)

| App function | Backend route | Shopify API (backend) |
|--------------|---------------|------------------------|
| `fetchProducts` | `GET /shopify/products` | Storefront GraphQL `products` |
| `fetchProductById` | `GET /shopify/products/:id` | Storefront product query |
| `fetchProductRecommendations` | `GET /shopify/products/:id/recommendations` | Optional; 404 → empty fallback |
| `fetchBanners` | `GET /shopify/banners` | Admin/files (used by `BannerRow`/`BannerCarousel`; **Home ignores API**) |
| `fetchCategories` | `GET /shopify/categories` | Storefront collections |
| `fetchAllCollectionProducts` | `GET /shopify/collections/all/products` | “All” collection pagination |
| `fetchProductsByCategory` | `GET /shopify/categories/:id/products` | Collection by ID |
| `fetchProductsByHandle` | `GET /shopify/collections/:handle/products` | Collection by handle |
| `fetchProductsWithFilters` | `POST /shopify/collections/:handle/filters` | Filtered collection query |
| `searchProducts` | `GET /shopify/search?q=` | Storefront product search |
| `createShopifyCheckout` | `POST /shopify/checkout` | Storefront `cartCreate` → `checkoutUrl` |

### Auth & customers (`api/auth.ts` → backend `/auth/*`)
- **Signup** `POST /auth/signup` — creates Shopify customer (Admin REST) + local DB user + JWT.
- **Login** `POST /auth/login` — local password and/or Shopify Storefront `customerAccessTokenCreate`.
- Backend also exposes `POST /auth/shopify/login` (not used by current mobile login screen).

### Orders (`api/orders.ts`)
- `GET /orders/my-orders` — fetches user's Shopify orders (Admin GraphQL, linked by `shopifyCustomer` GID).
- `GET /orders/:id` — single order detail.
- `POST /orders/create` — alternate checkout path (not used by cart screen).

### Wishlist (`api/wishlist.ts` + `WishlistContext`)
- Server CRUD when logged in; **local AsyncStorage** when guest; sync on login.

### Loyalty (`api/loyalty.ts`)
- `GET /loyalty/balance`, `GET /loyalty/ledger`
- Points awarded on **`orders/paid`** / **`orders/create`** Shopify webhooks (backend).

### Checkout fallback (theme-dependent)
If in-app checkout fails, cart opens **`https://faceshine.me/cart`** or **`https://faceshine.me/cart/{variantId:qty,...}`** (legacy `CheckoutButton` pattern; component is unused).

---

## Authentication Flow

1. App start → `AuthProvider` loads session from AsyncStorage (`faceshine:tokens`, `faceshine:user`).
2. **Login** (`app/login.tsx`) → `AuthContext.login` → `POST /auth/login` → stores JWT + user → `router.replace('/(tabs)')`.
3. **Signup** (`app/signup.tsx`) → `signup()` directly (bypasses AuthContext) → stores session → optional push registration → navigates to tabs.
4. **Logout** → `unregisterDevice` + `POST /auth/logout` + clear auth keys (cart/wishlist preserved).
5. **Protected API** — `api/http.ts` attaches `Authorization: Bearer {accessToken}`.
6. **Delete account** — `DELETE /api/delete-account` from Account screen.

---

## State Management

| Context | File | Scope |
|---------|------|-------|
| `AuthProvider` | `context/AuthContext.tsx` | user, tokens, login/logout, refreshUser |
| `CartProvider` | `context/CartContext.tsx` | cart lines keyed by `variantId` (Shopify GID) |
| `WishlistProvider` | `context/WishlistContext.tsx` | server + local wishlist |
| `LoyaltyProvider` | `context/LoyaltyContext.tsx` | balance + ledger (**defined but NOT mounted in `_layout.tsx` — bug**) |

Hooks: `useAuth`, `useCart`, `useWishlist`, `useLoyalty` (thin wrappers).

---

## Local Storage / Cache

**Namespace:** `faceshine:` prefix via `utils/storage.ts`

| Key | Content |
|-----|---------|
| `tokens` | JWT access token JSON |
| `user` | Serialized `AuthUser` |
| `cart` | Cart line items JSON |
| `localWishlist` | Guest wishlist |
| `deviceId` | `{platform}-{timestamp}` |
| `EXPO_TOKEN` | Expo push token (for unregister) |
| `recently_viewed` | Raw AsyncStorage key in `hooks/useRecentlyViewed.tsx` (max 10 products) |

**In-memory cache:** `getMyOrders()` 5s TTL dedup (`api/orders.ts`).

Cart validates `gid://shopify/ProductVariant/` on load and add.

---

## API / Service Layer

- **`config/env.ts`** — reads public env vars; enforces HTTPS API URL in release builds.
- **`config/endpoints.ts`** — all backend path constants.
- **`api/http.ts`** — `apiFetch<T>()`: Bearer auth, 20s timeout, 3 retries (skips retry on 401/403), friendly errors via `utils/network.ts`.
- **`api/shopify.ts`** — catalog + checkout; wraps errors as user-friendly store message.
- **`utils/variantResolver.ts`** — resolves valid variant GID before add-to-cart.
- **`utils/productGid.ts`** — normalizes/compares Shopify product GIDs.
- **`utils/logger.ts`** — dev logging; verbose when `EXPO_PUBLIC_DEBUG_LOGS=1`.

**Unused API module:** `api/products.ts` (legacy `/products` routes) — app uses `api/shopify.ts` instead.

---

## Environment / Config (variable names only)

### Mobile (`EXPO_PUBLIC_*`, set in EAS for preview/production)

| Variable | Purpose |
|----------|---------|
| `EXPO_PUBLIC_API_URL` | Backend base URL (required HTTPS in release) |
| `EXPO_PUBLIC_SHOP_DOMAIN` | Public shop domain (e.g. faceshine.me) — policies, cart fallback |
| `EXPO_PUBLIC_STOREFRONT_DOMAIN` | Shopify myshopify domain (informational/default) |
| `EXPO_PUBLIC_EXPO_PROJECT_ID` | Expo push project ID |
| `EXPO_PUBLIC_PRIVACY_URL` | Optional privacy policy override |
| `EXPO_PUBLIC_TERMS_URL` | Optional terms override |
| `EXPO_PUBLIC_SENTRY_DSN` | Optional crash reporting |
| `EXPO_PUBLIC_DEBUG_LOGS` | Verbose dev logs when `1` |
| `EXPO_PUBLIC_USE_BACKEND` | Present in `eas.json` but **not referenced in app code** |

Dev default API: `http://localhost:3000` (backend `.env.example` uses port **4000** — align locally).

### Backend (for context; not in mobile bundle)

`DATABASE_URL`, `JWT_SECRET`, `SHOPIFY_STORE_DOMAIN`, `SHOPIFY_API_VERSION`, `SHOPIFY_ADMIN_TOKEN`, `SHOPIFY_STOREFRONT_TOKEN`, `SHOPIFY_WEBHOOK_SECRET`, `EXPO_ACCESS_TOKEN`, `CORS_ORIGINS`, `NODE_ENV`, `PORT`

---

## Push Notifications

**Implemented.**

- Plugin: `expo-notifications` in `app.json` (icon, color `#7C3AED`, default channel, background remote).
- **Bootstrap:** `PushBootstrap` after auth hydration → `runPushRegistrationIfAllowed` → Expo token → `POST /devices/register`.
- Respects server flag `user.pushNotificationsEnabled`; guests always attempt registration if OS allows.
- **Toggle:** `PushNotificationsToggle` on Account + Settings → `PATCH /users/me/notifications`.
- **Tap routing:** `NotificationNavigationBridge` → product PDP, collection, web URL (`expo-web-browser`), or `notification-detail`.
- **Android FCM:** `google-services.json`, Firebase meta-data in `AndroidManifest.xml`. FCM misconfig logs hint doc URL; does not crash app.
- **Expo Go:** push skipped (`Constants.appOwnership === "expo"`).

---

## Meta / Facebook Integration

**Not implemented** as a product/analytics SDK. Only React Native core packages (`com.facebook.react.*`) appear in native Android code. No Facebook Login, App Events, or Meta SDK.

---

## Google / Analytics Integration

| Service | Status |
|---------|--------|
| **Firebase / FCM** | Yes — push delivery on Android (`google-services.json`, `com.google.gms.google-services` plugin) |
| **Google Analytics** | No |
| **Sentry** | Optional via `EXPO_PUBLIC_SENTRY_DSN`; `@sentry/react-native` dynamically required |

Network check in `useNetworkStatus` pings `google.com/favicon.ico` (connectivity only, not analytics).

---

## Deep Links

| Mechanism | Details |
|-----------|---------|
| App scheme | `faceshine://` (`app.json` `"scheme": "faceshine"`) |
| Android intent filters | `faceshine`, `exp+faceshine` in `AndroidManifest.xml` |
| Push payload keys | `productId`, `productGid`, `collectionHandle`, `url` / `deepLink`, `destination` |
| Universal links | Not configured (no associated domains in `app.json`) |

---

## Android Configuration

- **Package:** `com.faceshine.app`
- **versionCode:** 12 (`app.json`)
- **Adaptive icon:** `#FFD900` background
- **google-services.json** at project root + `android/app/`
- **New Architecture** enabled
- **Expo Updates** enabled (OTA URL in manifest)
- **Permissions:** INTERNET, storage, VIBRATE, SYSTEM_ALERT_WINDOW
- **Custom plugin:** `plugins/withAndroidGradleWrapper.js`
- **MainActivity:** `com.faceshine.app.MainActivity` (Kotlin, singleTask, portrait)
- **Untracked:** `android/app/src/main/assets/adi-registration.properties` (ADI registration — verify before commit)

---

## iOS Configuration

- **No `ios/` directory** in repo — generated via `expo prebuild` / EAS Build.
- **bundleIdentifier:** `com.faceshine.app`
- **buildNumber:** 14
- **supportsTablet:** true
- **Info.plist usage strings:** photo library, camera (reviews/sharing)
- **EAS iOS:** production autoIncrement, `m-medium` resource class

---

## Build / Release Setup

**EAS profiles** (`eas.json`):

| Profile | Android | iOS | Notes |
|---------|---------|-----|-------|
| `development` | APK, dev client | — | `NODE_ENV=development` |
| `preview` | APK, internal | internal | Env vars baked in |
| `production` | App bundle | App Store | autoIncrement, OTA channels |

**Scripts** (`package.json`): `build:preview:*`, `build:production:*`, `expo run:android`, `expo run:ios`

**App version:** 1.0.11 | **runtimeVersion:** 1.0.10 | **EAS projectId** in `app.json` extra

---

## Important Reusable Components

| Component | Path | Role |
|-----------|------|------|
| `StartupSplash` | `components/StartupSplash.tsx` | Branded launch animation |
| `ErrorBoundary` | `components/ErrorBoundary.tsx` | Crash UI + Sentry |
| `OfflineBanner` | `components/OfflineBanner.tsx` | Network offline strip |
| `HeaderBackButton` | `components/HeaderBackButton.tsx` | Consistent back nav |
| `ProductCard` / `ProductCarousel` | `components/` | Product listing UI |
| `PdpRelatedCard` | `components/product-detail/` | Related products on PDP |
| `ProductFilterModal` | `components/ProductFilterModal.tsx` | Collection filters |
| `EmptyStates` | `components/EmptyStates.tsx` | Empty cart etc. |
| `ToastMessage` | `components/ToastMessage.tsx` | Transient feedback |
| `Skeletons` | `components/Skeletons.tsx` | Loading placeholders |
| `AuthLayout` | `components/auth/AuthLayout.tsx` | Login/signup shell |
| `PushBootstrap` / `NotificationNavigationBridge` | `components/` | Push lifecycle |
| `PushNotificationsToggle` | `components/PushNotificationsToggle.tsx` | Opt in/out |
| `OptimizedImage` | `components/OptimizedImage.tsx` | Image loading |
| `CheckoutButton` | `components/CheckoutButton.tsx` | **Unused** legacy browser checkout |

---

## Important Hooks / Services / Helpers

| Name | Path |
|------|------|
| `useAuth` | `hooks/useAuth.ts` |
| `useLoyalty` | `hooks/useLoyalty.ts` |
| `usePushNotifications` | `hooks/usePushNotifications.ts` |
| `useNetworkStatus` | `hooks/useNetworkStatus.ts` |
| `useRecentlyViewed` | `hooks/useRecentlyViewed.tsx` |
| `useEnv` | `hooks/useEnv.ts` |
| `resolveVariantId` | `utils/variantResolver.ts` |
| `productDetailHelpers` | `utils/productDetailHelpers.ts` |
| `format` / `formatPoints` / `formatDate` | `utils/format.ts` |
| `getUserFriendlyErrorMessage` | `utils/network.ts` |

---

## Error / Loading Handling

- **Global:** `ErrorBoundary` at root; Sentry in production (`initSentry` when not `__DEV__`).
- **Network:** `OfflineBanner`; `fetchWithRetry` (3 attempts); timeout → "Request timed out".
- **API errors:** Mapped to user strings in `utils/network.ts`; Shopify layer uses generic store-unavailable message.
- **Screen-level:** `ActivityIndicator`, `Skeletons`, pull-to-refresh on Account/Orders/Rewards.
- **Cart checkout:** Permission errors surfaced; WebView `onError` falls back to external browser.
- **Wishlist:** 401 → local logout + fallback to local list.

---

## Shopify Theme / Website vs App-Independent

### Depends on Shopify store data (via backend)
- Product titles, prices, images, variants, availability
- Collections / categories (handles must exist in Shopify)
- Search results
- Checkout URL and payment (Shopify-hosted)
- Customer accounts, order history, webhooks
- Policy pages default: `https://{SHOP_DOMAIN}/policies/...`

### Independent of Shopify theme (hardcoded or bundled in app)
- **Home promo banners:** `constants/homeBanners.ts` (bundled PNGs); Home `fetchBanners()` ignores API
- **Homepage collection curation:** hardcoded handle list in `(tabs)/index.tsx` (New Arrivals, Celimax, Eqqualberry, etc.)
- **Category section map:** `constants/categorySections.ts` (handles + brand name list)
- **Search category tile images:** `constants/searchCategoryTiles.ts`
- **UI theme:** `constants/appTheme.ts`, NativeWind/Tailwind styling
- **Tab layout, navigation, loyalty tier labels** in rewards UI
- **Mock product fallback** in Home when API fails (`mockProducts` in `index.tsx`)
- **Startup splash** branding assets

Changing Shopify theme **does not** change app home banners or category layout unless backend collection handles/products change or app constants are updated.

---

## Current TODOs, Incomplete Features, Bugs, Dead Code

| Item | Location | Notes |
|------|----------|-------|
| `TODO: Replace with real endpoint` | `app/profile.tsx` | Legacy screen; always shows signed-out mock UI |
| **`LoyaltyProvider` not mounted** | `context/LoyaltyContext.tsx` vs `app/_layout.tsx` | `two.tsx` and `rewards.tsx` call `useLoyaltyContext()` — **will throw at runtime** unless provider added |
| Account "My orders" shows alert | `(tabs)/two.tsx` | Says "Coming Soon" though `(tabs)/orders.tsx` is fully implemented |
| Account "Rewards" shows alert | `(tabs)/two.tsx` | Says not ready; `(tabs)/rewards.tsx` exists |
| `payment.tsx` | Stub only ("Payment Screen") |
| `welcome.tsx` | Not in root stack; orphaned |
| `profile.tsx` | Not linked from main Account tab (`two.tsx` is the real account) |
| `CheckoutButton.tsx` | Unused; cart implements checkout inline |
| `api/products.ts` | Unused; superseded by `api/shopify.ts` |
| `EXPO_PUBLIC_USE_BACKEND` | In `eas.json` only; no code reference |
| Rewards screen "My Orders" | Alert "Coming Soon" | Same orders screen disconnect |
| `@sentry/react-native` | Optional import | Not listed in `package.json` dependencies |
| Home `fetchBanners` | Ignores `fetchBanners` API | Only sets static `HOME_PROMO_BANNERS` |
| `refreshTokens()` | `api/auth.ts` | Implemented but not wired to auto-refresh |
| Signup | Does not use `AuthContext` | Writes storage directly; works but inconsistent with login |

---

## APP ARCHITECTURE

```
┌─────────────────────────────────────────────────────────────┐
│                    FaceShine Mobile App                      │
│  Expo Router screens + Context (Auth/Cart/Wishlist)         │
│  AsyncStorage (cart, session, guest wishlist)               │
└──────────────────────────┬──────────────────────────────────┘
                           │ HTTPS  apiFetch (JWT optional)
                           ▼
┌─────────────────────────────────────────────────────────────┐
│              faceshine-backend (Express/Node)                │
│  /auth  /shopify  /orders  /wishlist  /loyalty  /devices    │
│  PostgreSQL (Prisma) — users, sessions, wishlist, points    │
└──────────────┬─────────────────────────────┬────────────────┘
               │                             │
               ▼                             ▼
┌──────────────────────────┐    ┌────────────────────────────┐
│ Shopify Storefront API    │    │ Shopify Admin API           │
│ products, collections,    │    │ customers, orders,          │
│ cartCreate / checkout     │    │ webhooks → loyalty/orders   │
└──────────────────────────┘    └────────────────────────────┘
               │
               ▼
┌──────────────────────────┐
│   faceshine.me (theme)    │  ← checkout WebView + cart URL fallback
└──────────────────────────┘
```

---

## COMPLETE USER FLOW

```
Launch
  → Font load + StartupSplash (~3s)
  → (tabs)/index [Home]
      → /search | /collection/[handle] | (tabs)/product-details
      → Add to cart (variant GID required)
  → (tabs)/cart
      → POST /shopify/checkout → WebView (Shopify checkoutUrl)
      → /thank_you detected → clear cart → optional (tabs)/two [Account]
  → (parallel) login/signup → JWT → wishlist sync + push register
  → Shopify webhook → backend loyalty + order association
```

Guest path skips login; wishlist stays local until sign-in.

---

## SHOPIFY DATA FLOW

```
[CATALOG]
App screen
  → api/shopify.ts → GET/POST /shopify/*
  → backend routes/shopify.ts
  → sf() Storefront GraphQL (SHOPIFY_STOREFRONT_TOKEN)
  → JSON normalized in app (handles edges/nodes vs flat arrays)

[CART / CHECKOUT]
CartContext (local variantId + qty)
  → createShopifyCheckout({ items, userEmail? })
  → POST /shopify/checkout
  → cartCreate mutation → checkoutUrl
  → WebView loads Shopify-hosted checkout
  → Order placed on Shopify

[ORDER SYNC + LOYALTY]
Shopify orders/paid webhook
  → POST /webhooks/shopify (HMAC)
  → Match customer/email/_app_user_email
  → Prisma: loyalty points + order metadata
  → App: GET /orders/my-orders (Admin GraphQL by shopifyCustomer GID)

[AUTH / CUSTOMER]
signup/login
  → /auth/signup | /auth/login
  → Shopify customer create or customerAccessToken
  → JWT + user.shopifyCustomer stored in app AsyncStorage

[WISHLIST]
add/remove
  → /wishlist/* (auth) OR local AsyncStorage (guest)
  → sync on login via /wishlist/sync
```

---

## IMPORTANT FILES

```
shopifyApp/app/_layout.tsx              → Root providers, splash, push, error boundary, stack
shopifyApp/app/(tabs)/_layout.tsx       → Tab bar (5 visible + hidden routes)
shopifyApp/app/(tabs)/index.tsx         → Home, collection curation, product grids
shopifyApp/app/(tabs)/cart.tsx          → Cart UI + WebView checkout
shopifyApp/app/(tabs)/two.tsx           → Account hub (auth, points, settings)
shopifyApp/app/(tabs)/product-details.tsx → PDP, variants, related products
shopifyApp/app/collection/[handle].tsx  → Collection PLP + filters
shopifyApp/app/search.tsx               → Search + recently viewed
shopifyApp/config/env.ts                → Public env + release validation
shopifyApp/config/endpoints.ts          → All backend path constants
shopifyApp/api/http.ts                  → HTTP client, auth header, retry
shopifyApp/api/shopify.ts               → Catalog + checkout API
shopifyApp/context/CartContext.tsx      → Cart state + persistence
shopifyApp/context/AuthContext.tsx      → Session state
shopifyApp/context/WishlistContext.tsx  → Wishlist sync logic
shopifyApp/context/LoyaltyContext.tsx   → Points (needs mounting in layout)
shopifyApp/hooks/usePushNotifications.ts → Expo token + device registration
shopifyApp/components/NotificationNavigationBridge.tsx → Push deep navigation
shopifyApp/utils/storage.ts             → AsyncStorage keys
shopifyApp/utils/variantResolver.ts     → Valid variant before add-to-cart
shopifyApp/app.json                     → Expo config, scheme, versions
shopifyApp/eas.json                     → Build profiles + production env
faceshine-backend/src/routes/shopify.ts → Shopify Storefront proxy + checkout
faceshine-backend/src/routes/auth.ts    → Login/signup + Shopify customer link
faceshine-backend/src/routes/webhooks.ts → Order → loyalty pipeline
faceshine-backend/src/lib/shopify.ts    → sf() + adminGraphQL() clients
```

---

## CURRENT PROJECT STATUS

| Area | Status |
|------|--------|
| Home, categories, search, collection PLP | **Complete** (with app-side curation constants) |
| Product details, add to cart/wishlist | **Complete** |
| Cart + in-app Shopify checkout | **Complete** |
| Auth (login/signup/logout/delete) | **Complete** |
| Wishlist (guest + sync) | **Complete** |
| Push notifications | **Complete** (requires EAS build + FCM) |
| Orders list screen | **Implemented** but **not linked** from Account tab |
| Loyalty backend + UI hooks | **Partial** — provider not mounted; Account shows points if context worked |
| Rewards / rewards-history screens | **Partial** — screens exist; navigation blocked from Account |
| Payment screen | **Stub** |
| profile.tsx / welcome.tsx | **Unused / legacy** |
| iOS native folder | **Generated at build time** (Expo managed) |
| Sentry | **Optional / likely inactive** (package not in dependencies) |
| Theme-independent marketing banners | **Complete** (static assets) |

---

## IMPORTANT NOTES FOR CHATGPT

1. **Never call Shopify from the mobile app.** All store operations go through `ENV.API_URL` + paths in `config/endpoints.ts`.
2. **Cart lines require valid `gid://shopify/ProductVariant/...` IDs.** Use `resolveVariantId()` before `addToCart`.
3. **Primary checkout path** is `createShopifyCheckout` + WebView in `cart.tsx`, not `CheckoutButton` or direct theme URLs (fallback only).
4. **Mount `LoyaltyProvider`** in `app/_layout.tsx` (inside `AuthProvider`) before using `useLoyalty` / Account points / rewards screens.
5. **Wire Account navigation** — replace "Coming Soon" alerts in `two.tsx` with `router.push('/(tabs)/orders')` and `router.push('/(tabs)/rewards')` when enabling those features.
6. **Home banners and collection ordering are app constants**, not live theme data. Update `homeBanners.ts` and handle lists in `index.tsx` for merchandising changes.
7. **Collection handles in `categorySections.ts` must exist in Shopify** or PLP routes will 404/empty.
8. **Release builds require `EXPO_PUBLIC_API_URL` HTTPS** — enforced at startup in `config/env.ts`.
9. **Do not commit secrets** — `google-services.json` is present; service account JSON is gitignored pattern; env vars hold tokens.
10. **Backend lives in `faceshine-backend/`** — checkout scopes, webhooks, and auth behavior are defined there; mobile changes alone cannot fix Shopify permission errors.
11. **Use `@/` imports** and match existing NativeWind + StyleSheet hybrid patterns (many screens use StyleSheet, some use `className`).
12. **Expo Router hidden tabs** use `href: null`; navigate with full paths like `/(tabs)/product-details`.
13. **Signup flow** calls `signup()` from `api/auth.ts` directly, not `AuthContext.login` — keep storage format consistent.
14. **Only modify `shopifyApp/` for mobile tasks** unless explicitly asked to change backend/admin.
