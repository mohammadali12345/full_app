# 📱 Push Notification Testing Guide

## ✅ Current Setup

### Backend ✅
- ✅ Push notification endpoint: `/admin/push/broadcast`
- ✅ Device registration: `/devices/register`
- ✅ Uses Expo Push Notification service
- ✅ Sends to all registered device tokens

### Admin Panel ✅
- ✅ Push notification page exists
- ✅ Can send notifications with title, message, category, audience
- ✅ Has templates for different notification types

### Mobile App ⚠️
- ⚠️ Push notification registration code exists
- ⚠️ **Need to verify it's being called on app start/login**

---

## 🧪 How to Test

### Step 1: Check if Devices are Registered

**Option A: Check Database (if you have access)**
```sql
SELECT COUNT(*) FROM "DeviceToken";
SELECT * FROM "DeviceToken" LIMIT 10;
```

**Option B: Use Debug Endpoint**
I'll create a debug endpoint to check registered devices.

### Step 2: Ensure App Registers for Push Notifications

The app should register when:
- User logs in
- User signs up
- App starts (if user is logged in)

**Check if registration is happening:**
1. Open the app
2. Login or signup
3. Check Railway logs for: `POST /devices/register`

### Step 3: Test from Admin Panel

1. **Login to Admin Panel**
   - Go to: `http://localhost:5173` (or your admin URL)
   - Login with admin credentials

2. **Go to Push Notifications Page**
   - Click "Push" in sidebar
   - You should see the push notification dashboard

3. **Send a Test Notification**
   - Fill in:
     - **Title**: "Test Notification"
     - **Message**: "This is a test push notification"
     - **Category**: General
     - **Target Audience**: All Users
   - Click **"Send Now"**

4. **Check Results**
   - Should see success message
   - Check Railway logs for push notification sending
   - Check your phone for the notification

---

## 🔍 Debugging

### Check 1: Are Devices Registered?

**Test endpoint:**
```
GET https://amused-intuition-production-1873.up.railway.app/debug/devices
```

Should return:
```json
{
  "count": 1,
  "devices": [
    {
      "expoToken": "ExponentPushToken[...]",
      "platform": "ios",
      "userId": "..."
    }
  ]
}
```

### Check 2: Is EXPO_ACCESS_TOKEN Set?

**Check Railway variables:**
- Go to Railway Dashboard → Your service → Variables
- Look for: `EXPO_ACCESS_TOKEN`
- **If missing**: Not required for basic testing, but recommended for production

### Check 3: Check Railway Logs

After sending notification from admin:
1. Go to Railway Dashboard → Logs
2. Look for:
   - `[admin.push/broadcast]` - Notification sending
   - `Expo push failed` - Error sending
   - `sent: X` - Success count

### Check 4: Check App Logs

In the app, check if:
- Push permission is granted
- Device token is registered
- Registration API call succeeds

---

## 🐛 Common Issues

### Issue 1: No Devices Registered
**Symptom**: Admin shows "0 devices" or notification fails silently

**Fix**:
1. Ensure app calls `enablePushRegistration()` on login/signup
2. Check if push permissions are granted
3. Check Railway logs for registration errors

### Issue 2: Notification Sent but Not Received
**Symptom**: Admin shows success, but no notification on phone

**Possible causes**:
- App is in foreground (notifications might be handled differently)
- Push permissions not granted
- Device token expired
- EXPO_ACCESS_TOKEN not set (optional but recommended)

**Fix**:
1. Close the app completely (background notifications work better)
2. Check push permissions in phone settings
3. Re-register device token

### Issue 3: EXPO_ACCESS_TOKEN Error
**Symptom**: Error in logs about Expo access token

**Fix**:
1. Get token from: https://expo.dev/accounts/[your-account]/settings/access-tokens
2. Add to Railway: `EXPO_ACCESS_TOKEN` = `your_token_here`
3. Redeploy backend

---

## 📋 Quick Test Checklist

- [ ] App is installed on phone
- [ ] User is logged in to app
- [ ] Push permissions granted
- [ ] Device token registered (check `/debug/devices`)
- [ ] Admin panel accessible
- [ ] Can send test notification
- [ ] Check Railway logs for errors
- [ ] Notification received on phone

---

## 🚀 Next Steps

1. **Add debug endpoint** to check registered devices
2. **Verify app registration** is being called
3. **Test end-to-end** from admin to phone
4. **Set EXPO_ACCESS_TOKEN** for production (optional)


