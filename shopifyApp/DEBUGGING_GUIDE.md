# 🔧 Debugging Guide: Signup/Login & Checkout Issues

## Issue 1: Signup/Login Not Working with Shopify Store

### Symptoms
- Signup in app doesn't create customer in Shopify store
- Login fails even with correct credentials
- Accounts not syncing between app and store

### Root Causes to Check

#### 1. Backend Environment Variables (Railway)
Verify these are set correctly on Railway:

```bash
# Required variables:
SHOPIFY_STORE_DOMAIN=faceshine.myshopify.com  # No https://
SHOPIFY_API_VERSION=2023-10
SHOPIFY_ADMIN_TOKEN=shpat_xxxxxxxxxxxxx  # Must have write_customers scope
SHOPIFY_STOREFRONT_TOKEN=xxxxxxxxxxxxx   # Must have customer access scopes
DATABASE_URL=postgresql://...            # Full connection string
JWT_SECRET=your-secret-key
```

**How to check:**
1. Go to Railway dashboard → Your service → Variables tab
2. Verify all variables are present
3. Check for typos (especially in domain - no https://)

#### 2. Shopify Admin Token Permissions
The `SHOPIFY_ADMIN_TOKEN` must have:
- ✅ `read_customers`
- ✅ `write_customers` ← **CRITICAL for signup**

**How to check/fix:**
1. Go to Shopify Admin → Settings → Apps and sales channels
2. Find your custom app (or create one)
3. Go to "Configure Admin API scopes"
4. Enable `write_customers` scope
5. Regenerate the token
6. Update `SHOPIFY_ADMIN_TOKEN` on Railway

#### 3. Backend Code Deployment
Verify the latest code is deployed:

```bash
# In faceshine-backend directory
npm run build
# Then redeploy to Railway
```

**Check Railway logs:**
- Look for errors like "Missing SHOPIFY_ADMIN_TOKEN"
- Check for "Shopify customer creation failed" errors
- Verify the backend is running the latest build

#### 4. Test Signup Flow

**In Postman/curl:**
```bash
POST https://your-railway-url.up.railway.app/auth/signup
Content-Type: application/json

{
  "email": "test@example.com",
  "password": "Test1234!",
  "name": "Test User"
}
```

**Expected response:**
```json
{
  "token": "eyJhbGci...",
  "user": {
    "id": "...",
    "email": "test@example.com",
    "shopifyCustomer": "gid://shopify/Customer/123456"
  }
}
```

**If it fails:**
- Check Railway logs for the exact error
- Verify the customer appears in Shopify Admin → Customers
- Check if `shopifyCustomer` field is null in the response

---

## Issue 2: Checkout Not Working

### Symptoms
- Checkout button doesn't work
- "No checkout URL from Shopify" error
- Checkout fails silently

### Root Causes to Check

#### 1. Storefront Token Permissions
The `SHOPIFY_STOREFRONT_TOKEN` must have:
- ✅ `unauthenticated_read_product_listings`
- ✅ `unauthenticated_read_product_inventory`
- ✅ `unauthenticated_read_checkouts`
- ✅ `unauthenticated_write_checkouts` ← **CRITICAL for checkout**

**How to check/fix:**
1. Go to Shopify Admin → Settings → Apps and sales channels
2. Find your custom app
3. Go to "Configure Storefront API scopes"
4. Enable `unauthenticated_write_checkouts` scope
5. Regenerate the token
6. Update `SHOPIFY_STOREFRONT_TOKEN` on Railway

#### 2. Variant ID Format
Checkout requires proper Shopify GID format:
- ✅ Correct: `gid://shopify/ProductVariant/123456789`
- ❌ Wrong: `123456789` or `gid://shopify/Product/123456789`

**How to verify:**
1. Check cart items in the app
2. Verify `variantId` starts with `gid://shopify/ProductVariant/`
3. Check backend logs for "no valid lines received" warnings

#### 3. Test Checkout Flow

**In Postman/curl:**
```bash
POST https://your-railway-url.up.railway.app/shopify/checkout
Content-Type: application/json

{
  "items": [
    {
      "variantId": "gid://shopify/ProductVariant/123456789",
      "quantity": 1
    }
  ]
}
```

**Expected response:**
```json
{
  "webUrl": "https://faceshine.me/checkouts/cn/..."
}
```

**If it fails:**
- Check Railway logs for "No checkout URL from Shopify"
- Verify variant IDs are correct format
- Check if Storefront token has write_checkouts permission

---

## Quick Debugging Steps

### Step 1: Check Railway Logs
```bash
# In Railway dashboard → Your service → Deployments → View logs
# Look for:
# - "Shopify customer creation failed"
# - "No checkout URL from Shopify"
# - "Missing SHOPIFY_ADMIN_TOKEN"
# - Any 401/403 errors
```

### Step 2: Test Backend Endpoints Directly
```bash
# Test signup
curl -X POST https://your-railway-url/auth/signup \
  -H "Content-Type: application/json" \
  -d '{"email":"test@test.com","password":"Test1234!","name":"Test"}'

# Test checkout (get a real variant ID first)
curl -X POST https://your-railway-url/shopify/checkout \
  -H "Content-Type: application/json" \
  -d '{"items":[{"variantId":"gid://shopify/ProductVariant/123","quantity":1}]}'
```

### Step 3: Verify Environment Variables
```bash
# Check if variables are loaded (in Railway logs, you should see)
# No errors about missing variables
```

### Step 4: Check Shopify Store
1. Go to Shopify Admin → Customers
2. Verify new signups appear there
3. Check if customer emails match

---

## Common Error Messages & Fixes

### "Shopify customer creation failed"
- **Fix**: Check `SHOPIFY_ADMIN_TOKEN` has `write_customers` scope
- **Fix**: Verify token is correct in Railway variables

### "No checkout URL from Shopify"
- **Fix**: Check `SHOPIFY_STOREFRONT_TOKEN` has `unauthenticated_write_checkouts` scope
- **Fix**: Verify variant IDs are correct format

### "Invalid credentials" on login
- **Fix**: Verify customer exists in Shopify store
- **Fix**: Check password matches between app and store
- **Fix**: Verify Storefront token has customer access scopes

### "Missing SHOPIFY_ADMIN_TOKEN"
- **Fix**: Add token to Railway environment variables
- **Fix**: Redeploy after adding variables

---

## Next Steps

1. **Check Railway logs** for specific error messages
2. **Verify environment variables** are set correctly
3. **Test endpoints** directly with Postman/curl
4. **Check Shopify permissions** for both tokens
5. **Redeploy backend** after making changes

Once you identify the specific error, we can fix it together!


