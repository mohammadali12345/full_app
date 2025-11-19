# 🔔 Push Notifications Setup - Development Build Required

## ⚠️ Critical: Expo Go Doesn't Support Push Notifications

**Expo SDK 53+ removed push notification support from Expo Go.** You **MUST** use a development build.

---

## ✅ Solution: Use Development Build

### Quick Commands:

```bash
# 1. Build development build for Android
npm run build:dev:android

# 2. After build completes, install APK on device

# 3. Start development server
npm run start:dev

# 4. Open app on device - it will connect automatically
```

---

## 📋 Step-by-Step Instructions

### Step 1: Build Development Build

```bash
cd shopifyApp
eas build --profile development --platform android
```

**What this does:**
- Creates a custom development build with push notification support
- Builds an APK (Android) or IPA (iOS)
- Takes 10-20 minutes (first time)

**After build completes:**
- You'll get a download link
- Download and install on your device

### Step 2: Start Development Server

```bash
npx expo start --dev-client
```

**Important**: Use `--dev-client` flag (not regular `expo start`)

### Step 3: Open App

- Open the development build app on your device
- It will automatically connect to your dev server
- Push notifications will work!

---

## 🔄 Daily Development Workflow

**Once you have the development build installed:**

1. Start dev server: `npm run start:dev`
2. Open app on device
3. Make code changes → hot reload works!
4. Push notifications work!

**You only need to rebuild when:**
- Adding new native dependencies
- Changing `app.json` native config
- Updating Expo SDK

---

## 🧪 Testing Push Notifications

1. **Ensure development build is installed** (not Expo Go)
2. **Start dev server**: `npm run start:dev`
3. **Open app** → Device registers automatically
4. **Check registration**: `GET /debug/devices` should show your device
5. **Send notification** from admin panel
6. **Receive notification** on device ✅

---

## 📱 Platform-Specific Notes

### Android
- ✅ APK can be installed directly
- ✅ No Google Play required for testing
- ✅ Permissions already configured in `app.json`

### iOS
- ⚠️ Requires Apple Developer account ($99/year)
- ⚠️ Must use TestFlight or ad-hoc distribution
- ✅ Push notifications work once installed

---

## 🐛 Common Issues

### "Push notifications not working"
- ❌ **Using Expo Go?** → Switch to development build
- ✅ **Using dev build?** → Check device permissions
- ✅ **Device registered?** → Check `/debug/devices`

### "Can't connect to dev server"
- Check both devices on same WiFi
- Try restarting dev server
- Check firewall settings

### "Build taking too long"
- First build takes 15-20 minutes
- Subsequent builds are faster
- Use local build for faster iteration: `npx expo run:android`

---

## 📚 More Information

See `DEVELOPMENT_BUILD_GUIDE.md` for detailed instructions.

---

## ✅ Checklist

- [ ] EAS CLI installed: `npm install -g eas-cli`
- [ ] Logged in: `eas login`
- [ ] Development build created: `eas build --profile development --platform android`
- [ ] APK installed on device
- [ ] Dev server started: `npm run start:dev`
- [ ] App opened and connected
- [ ] Push notifications tested ✅


