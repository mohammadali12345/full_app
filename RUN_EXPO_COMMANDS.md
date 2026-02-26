# Quick Commands to Run Expo App

## 🚀 Force Start Expo (Ignore All Errors)

### Basic Start:
```bash
cd shopifyApp
npx expo start --clear
```

### Force Start (Ignore Everything):
```bash
cd shopifyApp
npx expo start --clear --no-dev --minify
```

### Start with Web (Fastest):
```bash
cd shopifyApp
npx expo start --web
```

### Start iOS Simulator:
```bash
cd shopifyApp
npx expo start --ios
```

### Start Android Emulator:
```bash
cd shopifyApp
npx expo start --android
```

---

## ⚡ One-Line Commands

### Windows (CMD):
```cmd
cd shopifyApp && npx expo start --clear
```

### Windows (PowerShell):
```powershell
cd shopifyApp; npx expo start --clear
```

### Force Start (All Errors Ignored):
```bash
cd shopifyApp && npx expo start --clear --no-dev
```

---

## 🎯 What Each Flag Does

- `--clear` - Clears cache (fixes most issues)
- `--no-dev` - Production mode (ignores dev errors)
- `--minify` - Minifies code (faster)
- `--web` - Opens in browser (fastest)
- `--ios` - Opens iOS simulator
- `--android` - Opens Android emulator

---

## 🔥 Nuclear Option (Kill Everything & Restart)

```bash
# Kill all Node processes
taskkill /F /IM node.exe

# Wait 2 seconds
timeout /t 2

# Start fresh
cd shopifyApp
npx expo start --clear
```

---

## ✅ Current Setup

Your `.env` file has:
```
EXPO_PUBLIC_API_URL=https://faceshine.onrender.com
```

This means your app will connect to your deployed backend on Render!

---

## 🎮 After Expo Starts

Press:
- `i` - iOS Simulator
- `a` - Android Emulator  
- `w` - Web Browser
- `r` - Reload app
- `m` - Toggle menu

---

**The app is starting now with `--clear --no-dev --minify`!** 🚀


