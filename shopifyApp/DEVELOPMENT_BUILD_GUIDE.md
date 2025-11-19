# 📱 Development Build Guide for Push Notifications

## ⚠️ Important: Expo Go Limitation

**Expo Go does NOT support push notifications in Expo SDK 53+**. You must use a **development build** instead.

---

## 🚀 Quick Start: Create Development Build

### Step 1: Install EAS CLI (if not already installed)

```bash
npm install -g eas-cli
```

### Step 2: Login to Expo

```bash
eas login
```

### Step 3: Build Development Build for Android

```bash
cd shopifyApp
eas build --profile development --platform android
```

**For iOS:**
```bash
eas build --profile development --platform ios
```

### Step 4: Install the Build

After the build completes:
1. **Android**: Download the APK from the EAS dashboard or scan the QR code
2. **iOS**: Install via TestFlight or download from EAS dashboard

### Step 5: Start Development Server

```bash
npx expo start --dev-client
```

The app will connect to your development server, and push notifications will work!

---

## 📋 Build Profiles Explained

Your `eas.json` already has a `development` profile configured:

```json
{
  "build": {
    "development": {
      "developmentClient": true,
      "distribution": "internal"
    }
  }
}
```

This creates a development build that:
- ✅ Supports push notifications
- ✅ Connects to your dev server
- ✅ Allows hot reloading
- ✅ Works with all native modules

---

## 🔄 Development Workflow

### First Time Setup:
1. Build development build: `eas build --profile development --platform android`
2. Install APK on your device
3. Start dev server: `npx expo start --dev-client`
4. Open the app on your device

### Daily Development:
1. Start dev server: `npx expo start --dev-client`
2. Open the app (it will connect automatically)
3. Make code changes → hot reload works!

### When You Need to Rebuild:
Only rebuild if you:
- Add new native dependencies
- Change native configuration (app.json)
- Update Expo SDK version

---

## 🧪 Testing Push Notifications

### 1. Build and Install Development Build
```bash
eas build --profile development --platform android
# Install APK on device
```

### 2. Start Dev Server
```bash
npx expo start --dev-client
```

### 3. Open App on Device
- The app will connect to your dev server
- Push notifications will register automatically

### 4. Test from Admin Panel
- Login to admin panel
- Go to Push Notifications
- Send a test notification
- Should receive on device!

---

## 📱 Alternative: Local Development Build

If you want to build locally (faster, but requires Android Studio/Xcode):

### Android:
```bash
npx expo run:android
```

### iOS:
```bash
npx expo run:ios
```

This builds and installs directly on your device/emulator.

---

## ⚙️ Configuration Notes

### Android Permissions
Already added to `app.json`:
- `RECEIVE_BOOT_COMPLETED` - For notifications
- `VIBRATE` - For notification vibration

### iOS Configuration
- Push notifications are automatically configured
- No additional setup needed

---

## 🐛 Troubleshooting

### "Push notifications not working"
- ✅ Make sure you're using development build (not Expo Go)
- ✅ Check device permissions (Settings → Apps → FaceShine → Notifications)
- ✅ Verify device is registered: Check `/debug/devices` endpoint

### "Build failed"
- Check EAS dashboard for error logs
- Ensure you're logged in: `eas login`
- Check your EAS project ID in `app.json`

### "App won't connect to dev server"
- Make sure dev server is running: `npx expo start --dev-client`
- Check device and computer are on same network
- Try restarting the app

---

## 📚 Resources

- [EAS Build Docs](https://docs.expo.dev/build/introduction/)
- [Development Builds Guide](https://docs.expo.dev/development/introduction/)
- [Push Notifications Setup](https://docs.expo.dev/push-notifications/overview/)

---

## ✅ Next Steps

1. **Build development build**: `eas build --profile development --platform android`
2. **Install on device**: Download and install APK
3. **Start dev server**: `npx expo start --dev-client`
4. **Test push notifications**: Send from admin panel

**Note**: After building once, you can develop normally with `npx expo start --dev-client`. Only rebuild when you add native dependencies or change native config.


