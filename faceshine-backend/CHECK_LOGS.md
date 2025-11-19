# 🔍 How to Check Railway Logs

## Step 1: Access Railway Logs

1. Go to https://railway.app
2. Login to your account
3. Click on your project
4. Click on your backend service (e.g., "amused-intuition")
5. Click on the **"Deployments"** tab
6. Click on the **latest deployment** (the one at the top)
7. You'll see the deployment logs

## Step 2: Look for These Log Messages

After you tried the signup in Postman, look for these log messages in Railway:

### What to Look For:

**If you see this:**
```
[createShopifyCustomer] Starting customer creation for: test@example.com
[createShopifyCustomer] SHOPIFY_DOMAIN: SET
[createShopifyCustomer] SHOPIFY_ADMIN_TOKEN: SET (length: 56)
[createShopifyCustomer] Calling Shopify API: https://...
[createShopifyCustomer] Shopify response status: 201
[createShopifyCustomer] SUCCESS: Created customer with GID: gid://shopify/Customer/123
```
✅ **This means it worked!** But something else is wrong.

**If you see this:**
```
[createShopifyCustomer] SHOPIFY_ADMIN_TOKEN: MISSING
```
❌ **Missing token** - Add it to Railway variables

**If you see this:**
```
[createShopifyCustomer] Shopify response status: 401
[createShopifyCustomer] Shopify API error: ...
```
❌ **Token is invalid** - Regenerate the token

**If you see this:**
```
[createShopifyCustomer] Shopify response status: 403
```
❌ **Token missing `write_customers` scope** - Enable it in Shopify

**If you DON'T see ANY of these logs:**
❌ **Old code is still running** - The enhanced logging wasn't deployed

## Step 3: Check Real-Time Logs

1. In Railway, go to your service
2. Click on **"View Logs"** or **"Logs"** tab
3. Try the signup again in Postman
4. Watch the logs appear in real-time

## Step 4: Copy the Error

Copy the entire error message you see in the logs and share it with me.

---

## Quick Test: Is New Code Deployed?

Check if you see the new log messages. If you DON'T see:
- `[createShopifyCustomer] Starting customer creation for:`
- `[createShopifyCustomer] SHOPIFY_DOMAIN:`

Then the new code is NOT deployed yet. You need to redeploy.


