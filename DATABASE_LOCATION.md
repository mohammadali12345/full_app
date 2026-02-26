# Database Location Information

## Current Database Hosting

Based on the Prisma schema and migration attempts, your database is currently hosted on:

### **Supabase** 🗄️

**Location:** `aws-1-ap-south-1.pooler.supabase.com:5432`

This indicates:
- **Provider:** Supabase (PostgreSQL)
- **Region:** AWS Asia Pacific (Mumbai) - ap-south-1
- **Type:** Connection pooler (for better performance)

---

## How to Find Your Database URL

### Option 1: Check Your .env File

The `DATABASE_URL` in your `.env` file should look like:
```
DATABASE_URL=postgresql://user:password@aws-1-ap-south-1.pooler.supabase.com:5432/postgres
```

### Option 2: Check Supabase Dashboard

1. Go to: https://supabase.com/dashboard
2. Select your project
3. Go to **Settings** → **Database**
4. Find **Connection string** or **Connection pooling**
5. Copy the connection string

### Option 3: Check Backend Debug Endpoint

If your backend is running, you can check:
```bash
curl http://localhost:4000/debug/env
```

This will show if `DATABASE_URL` is set (but won't show the actual URL for security).

---

## Database Status

### Current Setup:
- ✅ **Hosted on:** Supabase (Cloud PostgreSQL)
- ✅ **Provider:** Supabase (uses AWS infrastructure)
- ✅ **Region:** Asia Pacific (Mumbai)
- ✅ **Type:** PostgreSQL with connection pooling

### To Deploy to Railway:

If you want to move to Railway, you have two options:

#### Option A: Keep Supabase Database
- Keep using Supabase for database
- Deploy only backend to Railway
- Update Railway environment variable: `DATABASE_URL=<your-supabase-url>`

#### Option B: Migrate to Railway PostgreSQL
- Create new PostgreSQL on Railway
- Export data from Supabase
- Import to Railway PostgreSQL
- Update `DATABASE_URL` to Railway's connection string

---

## Finding Your Current DATABASE_URL

### In Windows:
```bash
cd faceshine-backend
type .env | findstr DATABASE_URL
```

### Or check Supabase:
1. Login to https://supabase.com/dashboard
2. Select your project
3. Settings → Database → Connection string

---

## Next Steps

1. **If staying with Supabase:**
   - Keep your current `DATABASE_URL`
   - Deploy backend to Railway
   - Set `DATABASE_URL` in Railway to your Supabase URL

2. **If moving to Railway:**
   - Create PostgreSQL service on Railway
   - Get new `DATABASE_URL` from Railway
   - Run migrations on Railway database
   - Update environment variables

---

## Security Note

⚠️ **Never commit your `.env` file to Git!**

The `.env` file should be in `.gitignore` and contains sensitive credentials.


