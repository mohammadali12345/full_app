# Shopify webhooks — FaceShine backend runbook

Use this to verify and troubleshoot **order → your API → loyalty / DB** after deploys.

## 1. Endpoint your store must call

| Item | Value |
|------|--------|
| **Full URL** | `https://faceshine.onrender.com/webhooks/shopify` |
| **Method** | `POST` |
| **Content-Type** | `application/json` |
| **Body** | Raw JSON (Shopify sends this; your server must use **raw body** for HMAC — already configured in `app.ts`) |

Replace the host if your production API domain changes.

## 2. Shopify Admin setup

1. **Shopify Admin** → **Settings** → **Notifications** → **Webhooks** (or **Settings** → **Apps and sales channels** → **Develop apps** → your custom app → **Webhooks**, depending on your Shopify UI).
2. Create a webhook:
   - **Event:** `Order payment` or **`orders/paid`** (paid orders only — matches backend logic).
   - **Format:** JSON.
   - **URL:** `https://<YOUR-API-HOST>/webhooks/shopify`
3. After saving, Shopify shows a **signing secret** (or you use the app’s **API secret** for webhooks — must match what you store server-side).

## 3. Render (or host) environment

| Variable | Purpose |
|----------|---------|
| `SHOPIFY_WEBHOOK_SECRET` | Must equal Shopify’s webhook signing secret (used in `X-Shopify-Hmac-Sha256` verification). |
| `SKIP_HMAC` | **Unset** in production. If `1`, HMAC is skipped (testing only). |
| `ALLOW_NONPAID` | **Unset** in production. If `1`, non-`paid` orders may still be processed (testing only). |
| `DATABASE_URL` | Supabase / Postgres — required for loyalty writes. |

## 4. Smoke test (after each backend deploy)

1. Place a **test order** on your Shopify store (Bogus gateway or test payment) until **`financial_status` is `paid`**.
2. **Render logs:** Look for `Incoming webhook`, order id/number, and **no** `Invalid HMAC`.
3. **Database:** Confirm `LoyaltyPoint` (or your webhook’s side effects) for the expected user/email.
4. **Shopify:** Webhook **Recent deliveries** should show **200** (not 401).

## 5. Common failures

| Symptom | Likely cause |
|---------|----------------|
| `401` / `Invalid HMAC` | Wrong `SHOPIFY_WEBHOOK_SECRET`, or body parsed as JSON before HMAC (must stay raw on `/webhooks/shopify`). |
| `200` + `ignored: not paid` | Order not `paid`; expected unless `ALLOW_NONPAID=1` (dev only). |
| No request in logs | Wrong URL in Shopify, or typo in path (`/webhooks/shopify` not `/webhook/shopify`). |
| Timeout / 5xx | Cold start (Render), DB down, or unhandled exception — check full stack trace in logs. |

## 6. Security reminder

- Do **not** expose `/debug/*` in production (`ENABLE_DEBUG_ROUTES` should be unset).
- Rotate `SHOPIFY_WEBHOOK_SECRET` if it was ever leaked; update Shopify + Render together.

---

*Aligned with `faceshine-backend/src/routes/webhooks.ts` and `src/app.ts` mount path.*
