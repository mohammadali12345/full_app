# 🚀 How to Redeploy to Railway - Step by Step

## Option 1: Redeploy via Railway Dashboard (Easiest)

### Step 1: Build the Code Locally
```bash
cd faceshine-backend
npm run build
```

This creates the `dist/` folder with compiled JavaScript.

### Step 2: Commit and Push to Git
```bash
# Make sure you're in the faceshine-backend directory
git add .
git commit -m "Add enhanced logging for Shopify customer creation"
git push origin master
```

### Step 3: Railway Auto-Deploy
- Railway automatically detects the push
- Go to Railway dashboard → Your service
- You'll see a new deployment starting
- Wait for it to complete (usually 2-5 minutes)

### Step 4: Verify Deployment
- Check the "Deployments" tab in Railway
- Look for the latest deployment with status "Active"
- Click on it to see logs

---

## Option 2: Manual Redeploy via Railway Dashboard

### Step 1: Build the Code
```bash
cd faceshine-backend
npm run build
```

### Step 2: Go to Railway Dashboard
1. Open https://railway.app
2. Login to your account
3. Click on your project
4. Click on your backend service (e.g., "amused-intuition")

### Step 3: Trigger Redeploy
1. Click on the "Deployments" tab
2. Click the three dots (⋯) on the latest deployment
3. Select "Redeploy"
4. Wait for deployment to complete

---

## Option 3: Redeploy via Railway CLI

### Step 1: Install Railway CLI (if not installed)
```bash
npm install -g @railway/cli
```

### Step 2: Login to Railway
```bash
railway login
```

### Step 3: Link to Your Project
```bash
cd faceshine-backend
railway link
# Select your project and service
```

### Step 4: Build and Deploy
```bash
npm run build
railway up
```

---

## Where to Use the curl Command

### Option 1: Windows Command Prompt (cmd)
1. Open Command Prompt
2. Type:
```cmd
curl https://amused-intuition-production-1873.up.railway.app/debug/env
```

### Option 2: Windows PowerShell
1. Open PowerShell
2. Type:
```powershell
curl https://amused-intuition-production-1873.up.railway.app/debug/env
```

### Option 3: Git Bash (Recommended)
1. Open Git Bash (comes with Git for Windows)
2. Type:
```bash
curl https://amused-intuition-production-1873.up.railway.app/debug/env
```

### Option 4: Postman (Easiest for Windows)
1. Open Postman
2. Create a new GET request
3. URL: `https://amused-intuition-production-1873.up.railway.app/debug/env`
4. Click "Send"
5. You'll see the JSON response

### Option 5: Browser (Simplest)
1. Open your web browser
2. Go to: `https://amused-intuition-production-1873.up.railway.app/debug/env`
3. You'll see the JSON response directly in the browser

---

## Complete Workflow

### 1. Build the Code
```bash
cd C:\Users\Moham\Desktop\faceshine\faceshine-backend
npm run build
```

### 2. Commit and Push
```bash
git add .
git commit -m "Add debug logging for Railway"
git push
```

### 3. Wait for Railway to Deploy
- Go to Railway dashboard
- Watch the deployment progress
- Wait until status shows "Active"

### 4. Test the Debug Endpoint

**In Browser (Easiest):**
```
https://amused-intuition-production-1873.up.railway.app/debug/env
```

**Or in Postman:**
- Method: GET
- URL: `https://amused-intuition-production-1873.up.railway.app/debug/env`

**Or in Git Bash:**
```bash
curl https://amused-intuition-production-1873.up.railway.app/debug/env
```

### 5. Check the Response

You should see something like:
```json
{
  "SHOPIFY_STORE_DOMAIN": "SET",
  "SHOPIFY_API_VERSION": "2023-10",
  "SHOPIFY_ADMIN_TOKEN": "SET (length: 56)",
  "SHOPIFY_STOREFRONT_TOKEN": "SET (length: 32)",
  "DATABASE_URL": "SET",
  "JWT_SECRET": "SET",
  "NODE_ENV": "production"
}
```

**If you see "MISSING" for any variable:**
- Go to Railway → Your service → Variables tab
- Add the missing variable
- Redeploy again

---

## Quick Reference

**Your Railway URL:**
```
https://amused-intuition-production-1873.up.railway.app
```

**Debug Endpoint:**
```
https://amused-intuition-production-1873.up.railway.app/debug/env
```

**Health Check:**
```
https://amused-intuition-production-1873.up.railway.app/health
```

---

## Troubleshooting

### "curl is not recognized"
- Use **Postman** or **browser** instead
- Or install Git Bash which includes curl

### Deployment Fails
- Check Railway logs for errors
- Make sure `npm run build` succeeded locally
- Verify all dependencies are in `package.json`

### Variables Still Show "MISSING"
- Make sure variables are set at the **service level** (not project level)
- Redeploy after adding variables
- Check for typos in variable names


