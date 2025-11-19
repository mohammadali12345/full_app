# Admin Panel Setup Guide

## Environment Variables

The admin panel needs to know where your backend API is located.

### Step 1: Create `.env` file

In the `faceshine-admin` folder, create a `.env` file:

```env
VITE_API_URL=https://amused-intuition-production-1873.up.railway.app
```

**Important:** 
- Use your actual Railway URL
- No trailing slash at the end
- Must start with `https://`

### Step 2: Restart the Dev Server

After creating/updating `.env`:

```bash
cd faceshine-admin
# Stop the current server (Ctrl+C)
npm run dev
```

The admin panel will now connect to your Railway backend instead of localhost.

---

## Admin Login Credentials

From the seed file:
- **Email**: `1@2`
- **Password**: `12`

---

## Testing Admin Login

1. Make sure `.env` file exists with `VITE_API_URL` set
2. Restart the admin dev server
3. Go to the login page
4. Enter email: `1@2` and password: `12`
5. Should login successfully!

---

## Troubleshooting

### Still connecting to localhost?
- Check that `.env` file exists in `faceshine-admin` folder
- Verify `VITE_API_URL` is correct (no typos)
- Restart the dev server after creating `.env`
- Check browser console for the actual API URL being used

### 401 Unauthorized?
- Make sure admin account exists in database (run seed)
- Verify password is correct
- Check Railway logs for login errors

### 500 Error?
- Check Railway logs for backend errors
- Verify backend is running and accessible
- Test backend directly: `GET https://your-railway-url/debug/env`


