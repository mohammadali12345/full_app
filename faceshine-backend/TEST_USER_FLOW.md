# 🧪 Testing User Signup/Login Flow

## Expected Behavior

### Admin Login
- **Email**: `1@2`
- **Password**: `12`
- **Expected `shopifyCustomer`**: `null` ✅ (Admin users don't need Shopify accounts)

### Regular User Signup
- **Email**: `test@example.com`
- **Password**: `password123`
- **Expected `shopifyCustomer`**: `gid://shopify/Customer/123456789` ✅ (Should have a value)

### Regular User Login
- **Email**: `test@example.com`
- **Password**: `password123`
- **Expected `shopifyCustomer`**: `gid://shopify/Customer/123456789` ✅ (Should have a value)

---

## Testing in Postman

### Test 1: Regular User Signup

**Request:**
```
POST https://amused-intuition-production-1873.up.railway.app/auth/signup
Content-Type: application/json

{
  "email": "newuser@example.com",
  "password": "password123",
  "name": "Test User"
}
```

**Expected Response:**
```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": "...",
    "email": "newuser@example.com",
    "name": "Test User",
    "role": "USER",
    "shopifyCustomer": "gid://shopify/Customer/123456789",  // ✅ Should NOT be null
    ...
  }
}
```

### Test 2: Regular User Login

**Request:**
```
POST https://amused-intuition-production-1873.up.railway.app/auth/login
Content-Type: application/json

{
  "email": "newuser@example.com",
  "password": "password123"
}
```

**Expected Response:**
```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": "...",
    "email": "newuser@example.com",
    "name": "Test User",
    "role": "USER",
    "shopifyCustomer": "gid://shopify/Customer/123456789",  // ✅ Should NOT be null
    ...
  }
}
```

---

## If `shopifyCustomer` is `null` for Regular Users

### Possible Causes:

1. **Shopify customer creation failed during signup**
   - Check Railway logs for errors
   - Verify `SHOPIFY_ADMIN_TOKEN` has `write_customers` scope
   - Check if customer already exists in Shopify

2. **Shopify customer not found during login**
   - User might not exist in Shopify
   - Check if user was created in Shopify store
   - Verify Storefront token has correct permissions

3. **Database not updated**
   - Check if `shopifyCustomer` field is being saved
   - Verify database connection

---

## Debug Steps

### Step 1: Check Railway Logs
Look for:
- `[/auth/signup] Shopify customer created successfully: gid://shopify/Customer/...`
- `[/auth/login] Admin login attempt for: ...`
- Any error messages about Shopify API

### Step 2: Check Shopify Store
- Go to Shopify Admin → Customers
- Verify the customer exists
- Check the customer ID

### Step 3: Test with Debug Endpoint
```
GET https://amused-intuition-production-1873.up.railway.app/debug/admin
```
This shows admin user info (should have `shopifyCustomer: null`)

---

## What to Report

If `shopifyCustomer` is `null` for regular users, please share:
1. Which endpoint you tested (signup or login)
2. The email you used
3. Railway logs around that time
4. Whether the customer appears in Shopify Admin → Customers


