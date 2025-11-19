# 🔍 Debug Order Not Appearing Issue

## The Problem
Order appears in Shopify store but:
- ❌ Doesn't appear in admin panel
- ❌ Doesn't appear in "My Orders" in app

## Possible Causes

### 1. Webhook Not Configured ⚠️ (Most Likely)
The webhook needs to be set up in Shopify to send order data to your backend.

**Check:**
- Shopify Admin → Settings → Notifications → Webhooks
- Look for webhook to: `https://amused-intuition-production-1873.up.railway.app/webhooks/shopify`
- Event: `Order payment`

**If missing, create it:**
1. Shopify Admin → Settings → Notifications
2. Click "Create webhook"
3. Event: `Order payment`
4. Format: `JSON`
5. URL: `https://amused-intuition-production-1873.up.railway.app/webhooks/shopify`
6. Save

### 2. User Not Linked to Shopify Customer
The `/orders/my-orders` endpoint requires `user.shopifyCustomer` to be set.

**Check in Railway logs:**
- Look for webhook logs when order was placed
- Check if user was found/created
- Check if `shopifyCustomer` was set

### 3. Webhook Secret Not Set
The webhook needs `SHOPIFY_WEBHOOK_SECRET` to verify requests.

**Check Railway variables:**
- `SHOPIFY_WEBHOOK_SECRET` should be set
- Get it from Shopify webhook settings

---

## Quick Fix Steps

### Step 1: Check Webhook Configuration
1. Go to Shopify Admin → Settings → Notifications → Webhooks
2. Verify webhook exists for "Order payment"
3. URL should be: `https://amused-intuition-production-1873.up.railway.app/webhooks/shopify`

### Step 2: Check Railway Logs
1. Go to Railway dashboard → Your service → Logs
2. Look for webhook logs when you placed the order
3. Check for errors or "No user matched"

### Step 3: Check User's Shopify Customer ID
Test this endpoint (replace with your user ID):
```
GET https://amused-intuition-production-1873.up.railway.app/debug/user?email=YOUR_EMAIL
```

Should show if `shopifyCustomer` is set.

### Step 4: Manually Trigger Webhook (Test)
You can manually trigger the webhook to test if it works.

---

## Expected Flow

1. **Order placed** → Shopify creates order
2. **Webhook fires** → Sends order data to backend
3. **Backend receives** → Finds/creates user by email
4. **Creates loyalty point** → Stores order info
5. **Admin panel** → Shows orders from loyalty points
6. **My Orders** → Queries Shopify using `shopifyCustomer` ID

---

## Debug Endpoints

I'll create debug endpoints to help troubleshoot.


