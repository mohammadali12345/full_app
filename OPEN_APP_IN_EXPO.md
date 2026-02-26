# How to Open FaceShine App in Expo Go

## 📱 Method 1: Scan QR Code (Easiest)

1. **Make sure Expo server is running:**
   ```bash
   cd shopifyApp
   npx expo start
   ```

2. **Open Expo Go app** on your phone

3. **Scan the QR code** shown in the terminal

4. **App will load automatically!**

---

## 🔗 Method 2: Use Development Build URL

If you see the app listed in Expo Go but can't click it:

1. **Get the connection URL** from terminal (looks like):
   ```
   exp://192.168.1.100:8081
   ```

2. **In Expo Go app:**
   - Tap "Enter URL manually"
   - Paste the `exp://` URL
   - Tap "Connect"

---

## 🌐 Method 3: Use Tunnel (Works Anywhere)

```bash
cd shopifyApp
npx expo start --tunnel
```

This creates a public URL that works even if phone and computer are on different networks.

---

## 🚀 Method 4: Force Reload in Expo Go

If app is already open but not working:

1. **Shake your device** (or press `Cmd+D` on iOS / `Cmd+M` on Android)
2. Tap **"Reload"**
3. Or tap **"Open project"** and scan QR code again

---

## ⚡ Quick Commands

### Start with Tunnel (Recommended):
```bash
cd shopifyApp
npx expo start --tunnel
```

### Start Normal:
```bash
cd shopifyApp
npx expo start
```

### Start and Open Automatically:
```bash
cd shopifyApp
npx expo start --ios    # Opens iOS simulator
npx expo start --android # Opens Android emulator
npx expo start --web    # Opens web browser
```

---

## 🔧 If App Won't Open

### Check 1: Expo Server Running?
```bash
# Should see QR code in terminal
# If not, restart:
cd shopifyApp
npx expo start --clear
```

### Check 2: Phone and Computer Same Network?
- Phone and computer must be on same WiFi
- Or use `--tunnel` flag

### Check 3: Expo Go App Updated?
- Update Expo Go from App Store/Play Store
- Make sure it's the latest version

### Check 4: Clear Expo Go Cache
- In Expo Go: Settings → Clear cache
- Restart Expo Go app

---

## 📋 Step-by-Step Guide

1. **Start Expo server:**
   ```bash
   cd shopifyApp
   npx expo start
   ```

2. **Wait for QR code** to appear in terminal

3. **Open Expo Go** on your phone

4. **Scan QR code** with:
   - iOS: Camera app (then tap notification)
   - Android: Expo Go app (tap "Scan QR code")

5. **App loads automatically!**

---

## 🎯 Current Status

Your app is configured as:
- **Name:** FaceShine
- **Slug:** faceshine
- **Bundle ID:** com.faceshine.app

When you scan the QR code, Expo Go will:
1. Download your app bundle
2. Load it in Expo Go
3. Connect to your backend: `https://faceshine.onrender.com`

---

## 💡 Pro Tips

- **Use tunnel** if phone and computer are on different networks
- **Shake device** to open developer menu
- **Press `r` in terminal** to reload app
- **Press `m` in terminal** to toggle menu

---

**The Expo server is starting with `--tunnel` now!** 

Check your terminal for the QR code and scan it with Expo Go! 📱


