# 🔧 Fix Orders Not Appearing

## The Problem
Order appears in Shopify store but:
- ❌ Doesn't appear in admin panel
- ❌ Doesn't appear in "My Orders" in app

## Root Cause
The webhook that sends order data from Shopify to your backend is likely **not configured**.

---

## ✅ Solution: Configure Shopify Webhook

### Step 1: Go to Shopify Admin
1. Login to Shopify Admin
2. Go to **Settings** → **Notifications**
3. Scroll down to **Webhooks** section

### Step 2: Create Webhook
1. Click **"Create webhook"**
2. Fill in:
   - **Event**: Select `Order payment`
   - **Format**: `JSON`
   - **URL**: `https://amused-intuition-production-1873.up.railway.app/webhooks/shopify`
3. Click **"Save webhook"**

### Step 3: Get Webhook Secret
1. After creating webhook, click on it
2. Copy the **"Signing secret"** (looks like: `shpss_...`)
3. Add to Railway:
   - Railway Dashboard → Your service → Variables
   - Add: `SHOPIFY_WEBHOOK_SECRET` = `your_secret_here`

### Step 4: Redeploy Backend
After adding the secret, redeploy:
```bash
cd C:\Users\Moham\Desktop\faceshine\faceshine-backend
railway up
```

---

## 🔍 Debug Steps

### Check 1: Is Webhook Configured?
- Go to Shopify Admin → Settings → Notifications → Webhooks
- Look for webhook to your Railway URL
- If missing → Create it (see Step 2 above)

### Check 2: Is User Linked?
Test this endpoint (replace with your email):
```
GET https://amused-intuition-production-1873.up.railway.app/debug/user?email=YOUR_EMAIL
```

**Expected response:**
```json
{
  "found": true,
  "user": {
    "shopifyCustomer": "gid://shopify/Customer/123456789"  // ✅ Should have value
  },
  "orders": {
    "count": 1,  // ✅ Should show your orders
    "orders": [...]
  }
}
```

**If `shopifyCustomer` is `null`:**
- User is not linked to Shopify customer
- Need to login again or signup to link accounts

### Check 3: Check Railway Logs
1. Go to Railway Dashboard → Your service → Logs
2. Look for webhook logs when you placed the order
3. Should see: `🔥 Incoming webhook` and `🧾 Order received`

**If no webhook logs:**
- Webhook is not configured or not firing
- Check webhook URL is correct
- Check webhook is enabled in Shopify

---

## 🎯 Quick Fix

**For existing order:**
1. Configure webhook (see above)
2. The webhook will fire for **new orders** going forward
3. For the existing order, you can manually trigger webhook or wait for next order

**For future orders:**
- Once webhook is configured, all new orders will:
  - ✅ Appear in admin panel
  - ✅ Appear in "My Orders"
  - ✅ Award loyalty points

---

## 📋 Checklist

- [ ] Webhook created in Shopify
- [ ] Webhook URL is correct
- [ ] `SHOPIFY_WEBHOOK_SECRET` added to Railway
- [ ] Backend redeployed
- [ ] User has `shopifyCustomer` set (check with `/debug/user`)
- [ ] Test with new order

---

## 🧪 Test After Setup

1. Place a test order
2. Check Railway logs for webhook
3. Check admin panel for order
4. Check "My Orders" in app
5. Check loyalty points were awarded


