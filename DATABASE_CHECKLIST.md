# Database Health Check Checklist

## ✅ Status After Months of Downtime

### 1. Database Connection ✅
- **Status:** ✅ Connected successfully
- **Provider:** Supabase PostgreSQL
- **Location:** `aws-1-ap-south-1.pooler.supabase.com:5432`
- **Connection:** Working

### 2. Database Migrations ✅
- **Status:** ✅ All migrations applied
- **Migrations Found:** 4 migrations
- **Schema Status:** Up to date

### 3. Schema Updates Needed ⚠️
- **PushNotification Model:** Needs to be added (migration in progress)
- **Action Required:** Run migration to add PushNotification table

---

## 🔍 Things to Check

### A. Database Tables Status
Check if all tables exist:
- ✅ `User` - Should exist
- ✅ `Session` - Should exist
- ✅ `LoyaltyPoint` - Should exist
- ✅ `DeviceToken` - Should exist
- ✅ `WishlistItem` - Should exist
- ⚠️ `PushNotification` - Needs to be created (new feature)

### B. Data Integrity
After months of downtime, check:

1. **Expired Sessions:**
   - Old sessions may still be in database
   - They will be ignored (expired check in code)
   - Optional: Clean up old sessions

2. **Device Tokens:**
   - Push notification tokens may be stale
   - Users may have uninstalled app
   - Optional: Clean up old device tokens

3. **Loyalty Points:**
   - Should be intact (no expiration in code)
   - Verify point balances are correct

### C. Supabase Project Status
1. **Check Supabase Dashboard:**
   - Go to: https://supabase.com/dashboard
   - Verify project is active (not paused)
   - Check database is running
   - Verify connection pooling is enabled

2. **Check Billing/Usage:**
   - Free tier may have limits
   - Verify project hasn't been paused due to inactivity
   - Check if any quotas exceeded

---

## 🚀 Next Steps

### 1. Run Migration for PushNotification
```bash
cd faceshine-backend
npx prisma migrate dev --name add_push_notification_history
```

### 2. Generate Prisma Client
```bash
npx prisma generate
```

### 3. Test Database Connection
```bash
# Start backend and check health endpoint
npm run dev
# In another terminal:
curl http://localhost:4000/health
```

### 4. Verify Tables
You can check tables in Supabase Dashboard:
- Go to: Table Editor
- Verify all tables are present
- Check if data exists

### 5. Optional: Clean Up Old Data
```sql
-- Clean expired sessions (older than 30 days)
DELETE FROM "Session" WHERE "expiresAt" < NOW() - INTERVAL '30 days';

-- Clean old device tokens (older than 90 days, no user)
DELETE FROM "DeviceToken" 
WHERE "createdAt" < NOW() - INTERVAL '90 days' 
AND "userId" NOT IN (SELECT id FROM "User");
```

---

## ⚠️ Important Notes

1. **Supabase Free Tier:**
   - Database may pause after inactivity
   - Check if project needs to be reactivated
   - May need to upgrade if usage exceeds free tier

2. **Connection Pooling:**
   - Your URL uses `pooler.supabase.com` (good!)
   - This is better for production
   - Supports more concurrent connections

3. **Backup:**
   - Supabase free tier includes daily backups
   - Check if backups are available
   - Consider exporting data before major changes

---

## 🧪 Test Checklist

- [ ] Database connection works
- [ ] All migrations applied
- [ ] PushNotification table created
- [ ] Prisma client generated
- [ ] Backend can connect to database
- [ ] Health endpoint returns success
- [ ] Can query users
- [ ] Can query loyalty points
- [ ] Supabase dashboard accessible

---

## 📊 Quick Health Check Commands

```bash
# Check connection
cd faceshine-backend
npx prisma db pull

# Check migrations
npx prisma migrate status

# Generate client
npx prisma generate

# Test backend
npm run dev
```

---

## 🆘 If Issues Found

### Database Connection Fails:
1. Check Supabase project is active
2. Verify DATABASE_URL is correct
3. Check if IP is whitelisted (if using direct connection)
4. Try connection pooling URL

### Migrations Fail:
1. Check database permissions
2. Verify schema matches
3. Check for conflicting migrations
4. Review migration files

### Data Missing:
1. Check Supabase backups
2. Verify tables exist
3. Check if data was deleted
4. Review Supabase logs

---

**Last Updated:** After months of downtime check


