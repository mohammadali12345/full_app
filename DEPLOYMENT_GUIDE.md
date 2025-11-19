# 🚀 When to Redeploy - Quick Guide

## ✅ YES - Redeploy Required

### Backend Changes (faceshine-backend)
**When you change:**
- Routes (`src/routes/*.ts`)
- Database schema (`prisma/schema.prisma`)
- Environment variables
- Any backend code

**Action:** Redeploy to Railway

**How:**
```bash
cd faceshine-backend
npm run build
railway up
```

Or use Railway web dashboard → Redeploy

---

## ❌ NO - Just Restart Dev Server

### Mobile App Changes (shopifyApp)
**When you change:**
- UI components
- App screens
- Frontend logic
- Styles

**Action:** Just reload the app (shake device → Reload, or press `r` in terminal)

**No deployment needed** - changes appear immediately in development

---

### Admin Panel Changes (faceshine-admin)
**When you change:**
- Admin UI
- Admin components
- Frontend logic

**Action:** Just restart dev server
```bash
cd faceshine-admin
npm run dev
```

**No deployment needed** - changes appear immediately

---

## 🔄 Auto-Deploy Setup (Recommended)

### Connect Railway to GitHub for Auto-Deploy

**Benefits:**
- ✅ Automatic deployment on every `git push`
- ✅ No manual redeploy needed
- ✅ Version history

**Setup:**
1. Push code to GitHub:
```bash
git add .
git commit -m "Your changes"
git push origin master
```

2. In Railway Dashboard:
   - Your project → Settings
   - Click "Connect GitHub"
   - Select your repository
   - Railway will auto-deploy on every push

**After setup:**
- Just `git push` → Railway auto-deploys
- No more manual redeploy needed!

---

## 📋 Quick Reference

| What Changed | Action Needed |
|-------------|---------------|
| Backend code | ✅ Redeploy to Railway |
| Backend env vars | ✅ Update Railway + Redeploy |
| Database schema | ✅ Run migrations + Redeploy |
| Mobile app code | ❌ Just reload app |
| Admin panel code | ❌ Just restart dev server |

---

## 💡 Pro Tip

**For faster development:**
- Use Railway CLI: `railway up` (faster than web dashboard)
- Or connect to GitHub for auto-deploy (best for production)

**For testing:**
- Test backend changes locally first
- Then deploy to Railway
- Test mobile app against Railway backend


