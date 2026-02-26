# How to Run Expo App Connected to Supabase

## 🔗 Connection Flow

```
Expo App (Mobile) 
    ↓
Backend API (localhost:4000) 
    ↓
Supabase Database (PostgreSQL)
```

**Important:** The Expo app connects to your **backend API**, which then connects to Supabase. The app doesn't connect directly to Supabase.

---

## ✅ Prerequisites

1. ✅ Backend is running on port 4000
2. ✅ Backend is connected to Supabase (DATABASE_URL is set)
3. ✅ Supabase database is active

---

## 🚀 Step 1: Verify Backend is Running

Check if backend is running:
```bash
# Test backend health
curl http://localhost:4000/health

# Or open in browser:
# http://localhost:4000/health
```

If not running, start it:
```bash
cd faceshine-backend
npm run dev
```

---

## 📱 Step 2: Configure Expo App

### Option A: Using Emulator/Simulator (Easiest)

The `.env` file is already configured with:
```
EXPO_PUBLIC_API_URL=http://localhost:4000
```

This works for:
- ✅ iOS Simulator
- ✅ Android Emulator
- ✅ Web browser

### Option B: Using Physical Device

If testing on a **real phone**, you need your computer's IP address:

1. **Find your computer's IP:**
   ```bash
   # Windows
   ipconfig
   # Look for "IPv4 Address" (e.g., 192.168.1.100)
   ```

2. **Update `.env` file:**
   ```
   EXPO_PUBLIC_API_URL=http://192.168.1.100:4000
   ```
   (Replace with your actual IP)

3. **Make sure phone and computer are on same WiFi network**

---

## 🎯 Step 3: Start Expo App

```bash
cd shopifyApp
npm start
```

This will:
- Start Expo development server
- Show QR code for scanning
- Open Expo Go app options

---

## 📲 Step 4: Run on Device

### For iOS Simulator:
```bash
# Press 'i' in Expo terminal
# Or:
npm run ios
```

### For Android Emulator:
```bash
# Press 'a' in Expo terminal
# Or:
npm run android
```

### For Web Browser:
```bash
# Press 'w' in Expo terminal
# Or:
npm run web
```

### For Physical Device:
1. Install **Expo Go** app from App Store/Play Store
2. Scan QR code shown in terminal
3. App will load on your device

---

## 🔍 Step 5: Verify Connection

### Test Backend Connection:
1. Open app
2. Try to sign up or login
3. Check if data is saved (backend → Supabase)

### Check Backend Logs:
Watch the backend terminal for:
- API requests from app
- Database queries
- Any errors

### Check Supabase Dashboard:
1. Go to: https://supabase.com/dashboard
2. Check **Table Editor**
3. Verify new users/data appear

---

## ⚠️ Troubleshooting

### "Network request failed"
**Problem:** App can't reach backend

**Solutions:**
- ✅ Backend is running on port 4000
- ✅ Check `EXPO_PUBLIC_API_URL` in `.env`
- ✅ For physical device: Use computer's IP, not localhost
- ✅ Phone and computer on same WiFi

### "Connection refused"
**Problem:** Backend not running

**Solution:**
```bash
cd faceshine-backend
npm run dev
```

### "Cannot connect to database"
**Problem:** Backend can't reach Supabase

**Solutions:**
- ✅ Check DATABASE_URL in `faceshine-backend/.env`
- ✅ Verify Supabase project is active
- ✅ Check Supabase dashboard for errors

### Expo can't find .env file
**Solution:**
- Make sure `.env` is in `shopifyApp/` folder
- Restart Expo server after creating `.env`
- Clear cache: `npx expo start -c`

---

## 🔄 Connection Test Checklist

- [ ] Backend running on port 4000
- [ ] Backend connected to Supabase (check logs)
- [ ] `.env` file created in `shopifyApp/`
- [ ] `EXPO_PUBLIC_API_URL` set correctly
- [ ] Expo server started
- [ ] App loaded on device/emulator
- [ ] Can sign up/login
- [ ] Data appears in Supabase

---

## 📊 Quick Start Commands

```bash
# Terminal 1: Backend
cd faceshine-backend
npm run dev

# Terminal 2: Expo App
cd shopifyApp
npm start

# Then press:
# - 'i' for iOS
# - 'a' for Android  
# - 'w' for Web
```

---

## 🎯 What Happens When You Use the App

1. **User signs up** → App sends request to `http://localhost:4000/auth/signup`
2. **Backend receives request** → Connects to Supabase using DATABASE_URL
3. **Backend creates user** → Saves to Supabase `User` table
4. **Backend responds** → Returns success/error to app
5. **App updates UI** → Shows success or error message

All database operations go through your backend API!

---

## 🔒 Security Note

Your Supabase DATABASE_URL is **only** in:
- `faceshine-backend/.env` (backend only)
- Never exposed to the mobile app
- Never sent to client devices

The app only knows the backend API URL, which is safe to expose.

---

**Ready to start?** Run the commands above! 🚀


