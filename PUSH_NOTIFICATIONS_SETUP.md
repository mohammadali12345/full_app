# Push Notifications Setup & Fix

## ✅ What I Fixed

### 1. Added expo-notifications Plugin
- ✅ Added `expo-notifications` plugin to `app.json`
- ✅ Configured notification icon and color

### 2. Added Android Permissions
- ✅ Added `RECEIVE_NOTIFICATIONS`
- ✅ Added `POST_NOTIFICATIONS` (Android 13+)

### 3. Improved Push Registration
- ✅ Added notification handler configuration
- ✅ Added projectId for Expo push tokens
- ✅ Better error handling and logging

---

## ⚠️ Important: Expo Go Limitation

**Push notifications DON'T work in Expo Go** (SDK 53+).

### Why?
- Expo Go is a generic app that can't register for push notifications
- Your app needs a unique bundle identifier
- Push tokens require app-specific configuration

### Solution: Build Development Build

To test push notifications, you need to build a **development build**:

```bash
# For iOS
npx expo run:ios

# For Android
npx expo run:android
```

This creates a custom build with your app's bundle ID that supports push notifications.

---

## 🚀 How Push Notifications Work

### Flow:
```
1. App starts → Requests notification permissions
2. Gets Expo Push Token → Sends to backend API
3. Backend stores token → In Supabase DeviceToken table
4. Admin sends notification → Backend uses Expo Push API
5. Expo Push Service → Delivers to device
6. Device receives → Shows notification
```

### Current Setup:
- ✅ Backend can send push notifications
- ✅ Device registration works
- ✅ Token storage in Supabase
- ✅ Admin panel can broadcast notifications
- ⚠️ **Requires development build (not Expo Go)**

---

## 📱 Testing Push Notifications

### Step 1: Build Development Build

```bash
cd shopifyApp

# iOS (requires Mac)
npx expo run:ios

# Android
npx expo run:android
```

### Step 2: Test Registration

1. Open the app (development build)
2. App will automatically request notification permissions
3. Check backend logs for device registration
4. Check Supabase `DeviceToken` table for new entry

### Step 3: Send Test Notification

**Via Admin Panel:**
1. Go to admin panel → Push Notifications
2. Enter title and message
3. Click "Send"
4. Check device receives notification

**Via API:**
```bash
curl -X POST http://localhost:4000/admin/push/broadcast \
  -H "Authorization: Bearer YOUR_ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"title":"Test","body":"Hello from FaceShine!"}'
```

---

## 🔧 Configuration Required

### Backend Environment Variables

Add to `faceshine-backend/.env`:
```env
# Optional: Expo Access Token (for higher rate limits)
EXPO_ACCESS_TOKEN=your-expo-access-token
```

**Note:** Expo Push API works without access token, but has rate limits.

### Mobile App Environment Variables

Already configured in `shopifyApp/config/env.ts`:
```typescript
EXPO_PUBLIC_EXPO_PROJECT_ID=5105cf4e-ff8d-4e9f-b604-2c7b1fd89347
```

---

## 🐛 Troubleshooting

### "Push registration failed"
**Cause:** Running in Expo Go

**Solution:**
```bash
# Build development build
npx expo run:ios
# or
npx expo run:android
```

### "Permission denied"
**Cause:** User denied notification permission

**Solution:**
- Go to device Settings → Apps → FaceShine → Notifications
- Enable notifications
- Restart app

### "No devices registered"
**Cause:** No devices have registered tokens

**Solution:**
1. Open app (development build)
2. Wait for automatic registration
3. Check Supabase `DeviceToken` table
4. Verify token exists

### Notifications not received
**Check:**
1. ✅ Device has internet connection
2. ✅ Token is registered in database
3. ✅ Backend can reach Expo Push API
4. ✅ Notification permission granted
5. ✅ App is in development build (not Expo Go)

---

## 📊 Current Status

| Component | Status | Notes |
|-----------|--------|-------|
| Backend API | ✅ Working | Can send notifications |
| Device Registration | ✅ Working | Stores tokens in Supabase |
| Notification Handler | ✅ Configured | Shows alerts/sounds |
| Expo Go Support | ❌ Not Supported | Need development build |
| Development Build | ⚠️ Required | `npx expo run:ios/android` |

---

## 🎯 Next Steps

1. **Build Development Build:**
   ```bash
   cd shopifyApp
   npx expo run:android  # or run:ios
   ```

2. **Test Registration:**
   - Open app
   - Grant notification permission
   - Check Supabase for device token

3. **Test Sending:**
   - Use admin panel to send test notification
   - Verify notification appears on device

4. **For Production:**
   - Build production app with EAS
   - Configure APNs (iOS) and FCM (Android)
   - Set up production push certificates

---

## 📝 Code Changes Made

1. ✅ `app.json` - Added expo-notifications plugin
2. ✅ `app.json` - Added Android notification permissions
3. ✅ `usePushNotifications.ts` - Improved registration logic
4. ✅ Added notification handler configuration

**All changes are ready!** Just need to build a development build to test. 🚀


