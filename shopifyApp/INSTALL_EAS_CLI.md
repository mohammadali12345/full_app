# 📦 Install EAS CLI

## Install EAS CLI

Run this command in your terminal:

```bash
npm install -g eas-cli
```

**Or if you prefer using npx (no installation needed):**

```bash
npx eas-cli build --profile development --platform android
```

---

## After Installation

### 1. Login to Expo

```bash
eas login
```

### 2. Build Development Build

```bash
cd shopifyApp
eas build --profile development --platform android
```

**Or use the npm script:**

```bash
npm run build:dev:android
```

---

## Alternative: Use npx (No Installation)

You can use EAS CLI without installing it globally:

```bash
cd shopifyApp
npx eas-cli build --profile development --platform android
```

This downloads and runs EAS CLI temporarily (slower but no installation needed).

---

## Troubleshooting

### "npm: command not found"
- Install Node.js from https://nodejs.org/
- Make sure npm is in your PATH

### "Permission denied" (Linux/Mac)
- Use `sudo npm install -g eas-cli` (Linux/Mac)
- Or use npx instead

### "Access denied" (Windows)
- Run terminal as Administrator
- Or use npx instead


