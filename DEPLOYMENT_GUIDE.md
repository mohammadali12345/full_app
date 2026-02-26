# FaceShine Deployment Guide

## 🚀 Deploy Backend & Database to Railway (Production)

### Prerequisites
1. Railway account: https://railway.app
2. Railway CLI installed: `npm i -g @railway/cli`
3. Git repository (optional, but recommended)

---

## Step 1: Prepare Backend for Production

### 1.1 Build the Backend
```bash
cd faceshine-backend
npm run build
```

### 1.2 Run Database Migration Locally First (Optional)
```bash
# Make sure DATABASE_URL is set in .env
npx prisma migrate deploy
npx prisma generate
```

---

## Step 2: Deploy to Railway

### Option A: Using Railway Dashboard (Recommended)

1. **Go to Railway Dashboard**: https://railway.app/dashboard

2. **Create New Project**
   - Click "New Project"
   - Select "Deploy from GitHub repo" (if you have it) OR "Empty Project"

3. **Add PostgreSQL Database**
   - Click "+ New" → "Database" → "Add PostgreSQL"
   - Railway will create a PostgreSQL database
   - **Copy the DATABASE_URL** from the database service

4. **Add Backend Service**
   - Click "+ New" → "GitHub Repo" (or "Empty Service")
   - Select your repository or upload the `faceshine-backend` folder
   - Railway will auto-detect Node.js

5. **Configure Environment Variables**
   In the backend service, go to "Variables" and add:
   ```
   DATABASE_URL=<from PostgreSQL service>
   JWT_SECRET=<generate a strong random string>
   SHOPIFY_STORE_DOMAIN=yourstore.myshopify.com
   SHOPIFY_STOREFRONT_TOKEN=<your-storefront-token>
   SHOPIFY_ADMIN_TOKEN=<your-admin-token>
   SHOPIFY_WEBHOOK_SECRET=<your-webhook-secret>
   SHOPIFY_API_VERSION=2023-10
   PORT=4000
   NODE_ENV=production
   ```

6. **Configure Build Settings**
   - Railway.json is already configured
   - Build command: `npm install && npm run build`
   - Start command: `npm start` (already in railway.json)

7. **Deploy**
   - Railway will automatically deploy
   - Wait for deployment to complete
   - **Copy the public URL** (e.g., `https://your-app.railway.app`)

### Option B: Using Railway CLI

```bash
# Install Railway CLI
npm i -g @railway/cli

# Login to Railway
railway login

# Initialize project
cd faceshine-backend
railway init

# Link to existing project (or create new)
railway link

# Add PostgreSQL database
railway add postgresql

# Set environment variables
railway variables set DATABASE_URL="<from-postgres-service>"
railway variables set JWT_SECRET="<generate-random-string>"
railway variables set SHOPIFY_STORE_DOMAIN="yourstore.myshopify.com"
railway variables set SHOPIFY_STOREFRONT_TOKEN="<your-token>"
railway variables set SHOPIFY_ADMIN_TOKEN="<your-token>"
railway variables set SHOPIFY_WEBHOOK_SECRET="<your-secret>"
railway variables set SHOPIFY_API_VERSION="2023-10"
railway variables set NODE_ENV="production"
railway variables set PORT="4000"

# Deploy
railway up
```

---

## Step 3: Run Database Migrations on Railway

After deployment, run migrations:

### Option A: Using Railway Dashboard
1. Go to your backend service
2. Click "Deployments" → "View Logs"
3. Migrations should run automatically via `postinstall` script

### Option B: Using Railway CLI
```bash
railway run npx prisma migrate deploy
railway run npx prisma generate
```

### Option C: Using Railway Shell
```bash
railway shell
npx prisma migrate deploy
npx prisma generate
exit
```

---

## Step 4: Update Mobile App & Admin Panel

### Update Mobile App Environment Variables

1. **Update `shopifyApp/config/env.ts`** or create `.env`:
   ```env
   EXPO_PUBLIC_API_URL=https://your-app.railway.app
   EXPO_PUBLIC_SHOP_DOMAIN=yourstore.myshopify.com
   EXPO_PUBLIC_STOREFRONT_DOMAIN=yourstore.myshopify.com
   EXPO_PUBLIC_EXPO_PROJECT_ID=5105cf4e-ff8d-4e9f-b604-2c7b1fd89347
   ```

2. **Update Admin Panel** (if using environment variables):
   ```env
   VITE_API_URL=https://your-app.railway.app
   ```

---

## Step 5: Configure Shopify Webhooks

1. **Go to Shopify Admin** → Settings → Notifications → Webhooks

2. **Add Webhook:**
   - Event: `Order payment`
   - Format: `JSON`
   - URL: `https://your-app.railway.app/webhooks/shopify`
   - API version: `2023-10`

3. **Verify HMAC Secret:**
   - Copy the webhook secret from Shopify
   - Add to Railway: `SHOPIFY_WEBHOOK_SECRET=<secret>`

---

## Step 6: Test Production Deployment

1. **Health Check:**
   ```bash
   curl https://your-app.railway.app/health
   ```

2. **Test API:**
   ```bash
   curl https://your-app.railway.app/debug/env
   # Should show environment status (remove in production!)
   ```

3. **Test Database:**
   - Check Railway logs for migration success
   - Verify tables created in PostgreSQL

---

## 🔒 Security Checklist Before Production

- [ ] Remove/secure debug endpoints (`/debug/*`)
- [ ] Fix CORS to allow only your domains
- [ ] Set strong JWT_SECRET
- [ ] Verify all environment variables are set
- [ ] Test webhook HMAC verification
- [ ] Enable Railway monitoring/alerts

---

## 📊 Monitoring & Logs

### View Logs
```bash
railway logs
```

### View Metrics
- Go to Railway Dashboard → Your Service → Metrics

### Set Up Alerts
- Railway Dashboard → Your Service → Settings → Alerts

---

## 🔄 Updating Deployment

### After Code Changes:
```bash
# Commit and push to GitHub (if connected)
git add .
git commit -m "Update backend"
git push

# Railway will auto-deploy, or:
railway up
```

### After Schema Changes:
```bash
# Update schema.prisma
# Create migration locally
npx prisma migrate dev --name your_migration_name

# Deploy migration to Railway
railway run npx prisma migrate deploy
```

---

## 🆘 Troubleshooting

### Database Connection Issues
- Verify DATABASE_URL is correct
- Check Railway PostgreSQL service is running
- Verify network connectivity

### Build Failures
- Check Railway logs
- Verify all dependencies in package.json
- Check Node.js version compatibility

### Migration Failures
- Check DATABASE_URL is set correctly
- Verify Prisma schema is valid
- Check Railway logs for specific errors

---

## 📝 Environment Variables Reference

### Required for Backend:
```
DATABASE_URL          - PostgreSQL connection string
JWT_SECRET            - Secret for JWT tokens (generate random)
SHOPIFY_STORE_DOMAIN  - Your Shopify store domain
SHOPIFY_STOREFRONT_TOKEN - Storefront API token
SHOPIFY_ADMIN_TOKEN   - Admin API token
SHOPIFY_WEBHOOK_SECRET - Webhook HMAC secret
SHOPIFY_API_VERSION   - Shopify API version (default: 2023-10)
PORT                  - Server port (default: 4000)
NODE_ENV              - Environment (production)
```

### Optional:
```
ALLOW_NONPAID         - Allow non-paid orders in dev (1 or 0)
SKIP_HMAC             - Skip HMAC verification in dev (1 or 0) - NEVER in production!
```

---

## 🎯 Next Steps

1. ✅ Deploy backend to Railway
2. ✅ Run database migrations
3. ✅ Update mobile app API URL
4. ✅ Configure Shopify webhooks
5. ✅ Test production endpoints
6. ✅ Remove debug endpoints
7. ✅ Set up monitoring

---

**Need Help?** Check Railway docs: https://docs.railway.app


