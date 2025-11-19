# 📋 How to View Build Logs

## Direct Link to Your Build Logs

**Copy and paste this URL in your browser:**
```
https://expo.dev/accounts/moh-55/projects/faceshine/builds/b6730bc5-fda7-4427-a08b-f4c03da003d4
```

## Alternative: Access via Dashboard

1. Go to: https://expo.dev/accounts/moh-55/projects/faceshine
2. Click on "Builds" tab
3. Find the failed build (should be at the top)
4. Click on it to see details

## What to Look For

Once you're in the build details page:

1. **Scroll down** to see build phases
2. **Find "Run gradlew"** phase
3. **Click on it** to expand
4. **Look for red error messages**
5. **Copy the error text** and share it

## Common Error Locations

- **"Install dependencies"** phase - npm/package errors
- **"Run gradlew"** phase - Android/Gradle errors
- **"Build app"** phase - Build configuration errors

## Quick Fixes to Try

While checking logs, you can try:

### 1. Update all packages
```bash
cd shopifyApp
npx expo install --fix
```

### 2. Clear and rebuild
```bash
cd shopifyApp
rm -rf node_modules .expo
npm install
npm run build:dev:android
```

### 3. Check React Native version
```bash
cd shopifyApp
npx expo install react-native@latest
```

