# Force Start Expo - Commands

## 🚀 Force Start Expo (Clear Cache)

```bash
cd shopifyApp
npx expo start --clear
```

This will:
- ✅ Clear all caches
- ✅ Kill any existing Expo processes
- ✅ Start fresh Expo server

---

## 🔥 Alternative Force Methods

### Method 1: Clear All Caches
```bash
cd shopifyApp
npx expo start -c
```

### Method 2: Reset Metro Bundler
```bash
cd shopifyApp
npx expo start --reset-cache
```

### Method 3: Kill All Node Processes (Nuclear Option)
```bash
# Windows - Kill all Node processes
taskkill /F /IM node.exe

# Then restart
cd shopifyApp
npx expo start --clear
```

### Method 4: Full Clean Start
```bash
cd shopifyApp

# Delete node_modules and reinstall (if needed)
# rm -rf node_modules
# npm install

# Clear Expo cache
npx expo start --clear
```

---

## 🛠️ If Expo Won't Start

### Check for Port Conflicts
```bash
# Check if port 8081 is in use
netstat -ano | findstr :8081

# Kill process using port 8081
# Find PID from above command, then:
taskkill /PID <PID> /F
```

### Clear All Expo/Metro Caches
```bash
cd shopifyApp

# Clear Expo cache
npx expo start --clear

# Or manually delete:
# rm -rf .expo
# rm -rf node_modules/.cache
```

### Restart with Specific Port
```bash
cd shopifyApp
npx expo start --clear --port 8081
```

---

## ⚡ Quick Force Start Commands

### Windows (PowerShell/CMD):
```bash
cd shopifyApp
npx expo start --clear
```

### If that doesn't work:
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

## 🎯 Force Start Checklist

- [ ] Stop any running Expo processes
- [ ] Clear cache with `--clear` flag
- [ ] Check port 8081 is free
- [ ] Verify backend is running on port 4000
- [ ] Start Expo with `npx expo start --clear`

---

## 📱 After Force Start

Once Expo starts, you'll see:
- QR code
- Options: Press `i`, `a`, or `w`
- Metro bundler running

Then you can:
- Scan QR code with Expo Go app
- Press `i` for iOS simulator
- Press `a` for Android emulator
- Press `w` for web browser

---

**The command is running now with `--clear` flag!** 🚀


