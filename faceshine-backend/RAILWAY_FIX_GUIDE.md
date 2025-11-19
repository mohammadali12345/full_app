# 🔧 Railway Fix Guide: shopifyCustomer is null

## Problem
- ✅ Local backend: `shopifyCustomer` is NOT null (working)
- ❌ Railway backend: `shopifyCustomer` IS null (not working)

## Root Cause
The `createShopifyCustomer` function is failing silently on Railway, likely due to:
1. Missing or incorrect environment variables
2. Old code deployment
3. Shopify API permissions issue

## Step-by-Step Fix

### Step 1: Check Environment Variables on Railway

1. Go to Railway dashboard → Your backend service
2. Click on "Variables" tab
3. Verify these variables exist:

```
SHOPIFY_STORE_DOMAIN=faceshine.myshopify.com  (NO https://)
SHOPIFY_API_VERSION=2023-10
SHOPIFY_ADMIN_TOKEN=shpat_xxxxxxxxxxxxx
SHOPIFY_STOREFRONT_TOKEN=xxxxxxxxxxxxx
DATABASE_URL=postgresql://...
JWT_SECRET=your-secret-key
```

**Common mistakes:**
- ❌ `SHOPIFY_STORE_DOMAIN=https://faceshine.myshopify.com` (should NOT have https://)
- ❌ Missing `SHOPIFY_ADMIN_TOKEN`
- ❌ Token doesn't have `write_customers` scope

### Step 2: Test Environment Variables

After deploying the updated code, test the diagnostic endpoint:

```bash
curl https://your-railway-url.up.railway.app/debug/env
```

**Expected response:**
```json
{
  "SHOPIFY_STORE_DOMAIN": "SET",
  "SHOPIFY_API_VERSION": "2023-10",
  "SHOPIFY_ADMIN_TOKEN": "SET (length: 56)",
  "SHOPIFY_STOREFRONT_TOKEN": "SET (length: 32)",
  "DATABASE_URL": "SET",
  "JWT_SECRET": "SET",
  "NODE_ENV": "production"
}
```

**If any show "MISSING":**
- Add the missing variable in Railway
- Redeploy the service

### Step 3: Rebuild and Redeploy

```bash
cd faceshine-backend
npm run build
# Then push to Railway or redeploy via Railway dashboard
```

### Step 4: Check Railway Logs

After redeploying, try a signup in Postman and check Railway logs:

**Look for these log messages:**
```
[createShopifyCustomer] Starting customer creation for: test@example.com
[createShopifyCustomer] SHOPIFY_DOMAIN: SET
[createShopifyCustomer] SHOPIFY_ADMIN_TOKEN: SET (length: 56)
[createShopifyCustomer] Calling Shopify API: https://...
[createShopifyCustomer] Shopify response status: 201
[createShopifyCustomer] SUCCESS: Created customer with GID: gid://shopify/Customer/123
```

**If you see errors:**
- `SHOPIFY_ADMIN_TOKEN: MISSING` → Add token to Railway variables
- `SHOPIFY_DOMAIN: MISSING` → Add domain to Railway variables
- `Shopify response status: 401` → Token is invalid or expired
- `Shopify response status: 403` → Token missing `write_customers` scope

### Step 5: Verify Shopify Token Permissions

1. Go to Shopify Admin → Settings → Apps and sales channels
2. Find your custom app (or create one)
3. Click "Configure Admin API scopes"
4. **Required scopes:**
   - ✅ `read_customers`
   - ✅ `write_customers` ← **CRITICAL**
5. If `write_customers` is missing:
   - Enable it
   - Regenerate the Admin API token
   - Update `SHOPIFY_ADMIN_TOKEN` in Railway
   - Redeploy

### Step 6: Test Signup Again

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
    "shopifyCustomer": "gid://shopify/Customer/123456"  ← Should NOT be null
  }
}
```

## Quick Checklist

- [ ] All environment variables set in Railway
- [ ] `SHOPIFY_STORE_DOMAIN` has NO `https://`
- [ ] `SHOPIFY_ADMIN_TOKEN` has `write_customers` scope
- [ ] Code rebuilt (`npm run build`)
- [ ] Service redeployed on Railway
- [ ] Checked `/debug/env` endpoint
- [ ] Checked Railway logs for errors
- [ ] Tested signup in Postman

## Still Not Working?

1. **Check Railway logs** for the exact error message
2. **Test `/debug/env`** to see which variables are missing
3. **Share the error** from Railway logs and we'll fix it together

The enhanced logging will now show exactly what's failing!


