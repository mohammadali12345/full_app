# 🌱 Seed Admin User on Railway

## The Problem
Admin login fails because the admin user doesn't exist in the Railway database. The seed script needs to be run on Railway.

## Solution: Run Seed Script on Railway

### Option 1: Using Railway CLI (Recommended)

1. **Install Railway CLI** (if not installed):
```bash
npm install -g @railway/cli
```

2. **Login to Railway**:
```bash
railway login
```

3. **Link to your service**:
```bash
cd C:\Users\Moham\Desktop\faceshine\faceshine-backend
railway link
# Select your project and service
```

4. **Run seed script on Railway**:
```bash
railway run npm run seed
```

Or if you have a seed script in package.json:
```bash
railway run node prisma/seed.js
```

### Option 2: Using Railway Web Dashboard

1. **Go to Railway Dashboard**:
   - Your project → Your service → Settings → Variables

2. **Add a one-time command**:
   - Go to Deployments tab
   - Click "New Deployment"
   - In the build command, temporarily add: `npm run seed && npm start`
   - Deploy

3. **Or use Railway Shell**:
   - Railway Dashboard → Your service → Deployments
   - Click on latest deployment → "Shell" tab
   - Run: `node prisma/seed.js`

### Option 3: Direct Database Connection

If Railway CLI doesn't work, you can connect directly to the database:

1. **Get Database URL from Railway**:
   - Railway Dashboard → Your service → Variables
   - Copy `DATABASE_URL`

2. **Run seed locally with Railway DATABASE_URL**:
```bash
cd C:\Users\Moham\Desktop\faceshine\faceshine-backend

# Set DATABASE_URL temporarily
set DATABASE_URL=your_railway_database_url_here

# Run seed
node prisma/seed.js
```

---

## Verify Admin User Exists

After seeding, test the debug endpoint:

```
GET https://amused-intuition-production-1873.up.railway.app/debug/admin
```

Expected response:
```json
{
  "found": true,
  "user": {
    "id": "...",
    "email": "1@2",
    "name": "Admin",
    "role": "ADMIN",
    "hasPasswordHash": true,
    "passwordHashLength": 60,
    "createdAt": "..."
  }
}
```

---

## Test Admin Login

After seeding, test login:

```
POST https://amused-intuition-production-1873.up.railway.app/auth/login
Body (JSON):
{
  "email": "1@2",
  "password": "12"
}
```

Should return:
```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": "...",
    "email": "1@2",
    "name": "Admin",
    "role": "ADMIN",
    ...
  }
}
```

---

## Troubleshooting

### "Command not found: npm run seed"
Check your `package.json` - you might need to add a seed script:
```json
{
  "scripts": {
    "seed": "node prisma/seed.js"
  }
}
```

### "Cannot connect to database"
- Verify `DATABASE_URL` is set correctly in Railway
- Check that the database is accessible
- Try the direct database connection method

### "User already exists"
That's fine! The seed script uses `upsert`, so it will update if the user exists.


