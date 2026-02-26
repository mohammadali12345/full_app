# Fix: App Not Showing in Expo Go

## 🔧 Quick Fixes

### Method 1: Restart Expo Server
```bash
# Kill all Node processes
taskkill /F /IM node.exe

# Start fresh
cd shopifyApp
npx expo start --clear
```

### Method 2: Use LAN Connection
```bash
cd shopifyApp
npx expo start --lan
```

### Method 3: Use Tunnel (Most Reliable)
```bash
cd shopifyApp
npx expo start --tunnel
```

---

## 📱 How to Open in Expo Go

### Step 1: Get the Connection URL

After starting Expo, look in terminal for:
```
Metro waiting on exp://192.168.1.100:8081
```
or
```
exp://xxx-xxx-xxx.exp.direct:80
```

### Step 2: Open in Expo Go

**Option A: Scan QR Code**
1. Open Expo Go app
2. Tap "Scan QR code"
3. Point camera at QR code in terminal
4. App should load

**Option B: Enter URL Manually**
1. Open Expo Go app
2. Tap "Enter URL manually" or "Open project"
3. Type or paste the `exp://` URL from terminal
4. Tap "Connect" or "Open"

**Option C: Use Recent Projects**
1. Open Expo Go app
2. Look for "Recent projects" or "Recently opened"
3. Tap on "faceshine" or your project
4. If not there, use Option A or B

---

## 🚨 Common Issues

### Issue 1: "Unable to connect"
**Fix:**
- Make sure phone and computer on same WiFi
- Or use `--tunnel` flag
- Check firewall isn't blocking port 8081

### Issue 2: "Project not found"
**Fix:**
- Make sure you're in `shopifyApp` folder
- Check `app.json` exists
- Restart Expo server

### Issue 3: QR Code not working
**Fix:**
- Copy the `exp://` URL manually
- Paste in Expo Go "Enter URL manually"
- Or use tunnel mode

### Issue 4: App shows but won't load
**Fix:**
- Shake device → "Reload"
- Or press `r` in terminal to reload
- Clear Expo Go cache: Settings → Clear cache

---

## ⚡ Force Open Commands

### Command 1: Start with All Options
```bash
cd shopifyApp
npx expo start --clear --tunnel --lan
```

### Command 2: Start and Show URL
```bash
cd shopifyApp
npx expo start --clear
# Then look for the exp:// URL in output
```

### Command 3: Start Web Version (Fastest Test)
```bash
cd shopifyApp
npx expo start --web
# Opens in browser immediately
```

---

## 📋 Step-by-Step Checklist

- [ ] Expo server is running (see QR code in terminal)
- [ ] Expo Go app is installed on phone
- [ ] Phone and computer on same WiFi (or using tunnel)
- [ ] Copied the `exp://` URL from terminal
- [ ] Opened Expo Go app
- [ ] Tapped "Enter URL manually"
- [ ] Pasted the `exp://` URL
- [ ] Tapped "Connect"

---

## 🎯 Alternative: Use Web Version

If Expo Go isn't working, test in browser:

```bash
cd shopifyApp
npx expo start --web
```

This opens the app in your browser immediately - no phone needed!

---

## 💡 Pro Tips

1. **Always use `--clear`** when having issues:**
   ```bash
   npx expo start --clear
   ```

2. **Use tunnel if networks are different:**
   ```bash
   npx expo start --tunnel
   ```

3. **Check terminal output** - the URL is always shown there

4. **If stuck, use web version** to verify app works:
   ```bash
   npx expo start --web
   ```

---

**The Expo server is restarting now with `--clear`!**

Check your terminal for:
- QR code
- `exp://` URL
- Connection instructions

Then manually enter the URL in Expo Go if QR code doesn't work!


