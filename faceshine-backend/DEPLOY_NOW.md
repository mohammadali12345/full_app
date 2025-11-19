# 🚀 Deploy New Code to Railway - Step by Step

## The Problem
Railway is running OLD code because it was created manually (not from GitHub). 
When you redeploy from Railway website, it redeploys the OLD code that's already there.

## Solution: Deploy New Code Using Railway CLI

### Step 1: Install Railway CLI
Open Git Bash or PowerShell and run:
```bash
npm install -g @railway/cli
```

### Step 2: Login to Railway
```bash
railway login
```
This will open your browser to login.

### Step 3: Navigate to Backend Folder
```bash
cd C:\Users\Moham\Desktop\faceshine\faceshine-backend
```

### Step 4: Link to Your Railway Service
```bash
railway link
```
- It will ask you to select your project → Select your project
- It will ask you to select a service → Select your backend service

### Step 5: Deploy the Code
```bash
railway up
```
This will:
- Upload your local code
- Build it
- Deploy it to Railway

Wait for it to finish (2-5 minutes).

---

## Alternative: Connect Railway to GitHub

If you prefer to use GitHub:

### Step 1: Push Code to GitHub
```bash
cd C:\Users\Moham\Desktop\faceshine\faceshine-backend
git add .
git commit -m "Fix dotenv and add enhanced logging"
git push origin master
```

### Step 2: Connect Railway to GitHub
1. Go to Railway dashboard
2. Click on your project
3. Click "Settings" tab
4. Under "Source", click "Connect GitHub"
5. Select your repository
6. Select the branch (master)
7. Railway will now auto-deploy when you push

### Step 3: Redeploy
After connecting, Railway will automatically deploy the latest code from GitHub.

---

## Quick Test After Deploy

After deploying, test:
1. **Debug endpoint**: `GET https://amused-intuition-production-1873.up.railway.app/debug/env`
2. **Signup**: `POST https://amused-intuition-production-1873.up.railway.app/auth/signup`
3. **Check logs**: Railway → Deploy Logs tab

You should now see the new log messages!


