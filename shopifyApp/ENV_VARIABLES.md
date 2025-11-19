# Environment Variables Documentation

This document lists all environment variables required for the FaceShine mobile app.

## Mobile App Environment Variables

### Required Variables

#### `EXPO_PUBLIC_API_URL`
- **Description**: Backend API base URL
- **Example**: `https://amused-intuition-production-1873.up.railway.app`
- **Location**: `shopifyApp/.env` or `shopifyApp/.env.local`
- **Used in**: API calls throughout the app
- **Required**: Yes

#### `EXPO_PUBLIC_SENTRY_DSN` (Optional)
- **Description**: Sentry DSN for error tracking and crash reporting
- **Example**: `https://xxxxx@xxxxx.ingest.sentry.io/xxxxx`
- **Location**: `shopifyApp/.env` or `shopifyApp/.env.local`
- **Used in**: `utils/sentry.ts`
- **Required**: No (app works without it, but no error tracking)

## Backend Environment Variables

These are set on Railway (or your hosting platform) and are not needed in the mobile app.

### Required Backend Variables

#### `DATABASE_URL`
- **Description**: PostgreSQL database connection string
- **Example**: `postgresql://user:password@host:5432/dbname?sslmode=require`
- **Location**: Railway environment variables
- **Required**: Yes

#### `JWT_SECRET`
- **Description**: Secret key for JWT token signing
- **Example**: `your-super-secret-jwt-key`
- **Location**: Railway environment variables
- **Required**: Yes

#### `SHOPIFY_STORE_DOMAIN`
- **Description**: Your Shopify store domain (without https://)
- **Example**: `faceshine.myshopify.com`
- **Location**: Railway environment variables
- **Required**: Yes

#### `SHOPIFY_API_VERSION`
- **Description**: Shopify API version to use
- **Example**: `2023-10`
- **Location**: Railway environment variables
- **Required**: Yes

#### `SHOPIFY_ADMIN_TOKEN`
- **Description**: Shopify Admin API access token
- **Example**: `shpat_xxxxxxxxxxxxxxxxxxxxxxxxxxxxx`
- **Scopes Required**: 
  - `read_customers`
  - `write_customers`
  - `read_products`
  - `read_orders`
- **Location**: Railway environment variables
- **Required**: Yes

#### `SHOPIFY_STOREFRONT_TOKEN`
- **Description**: Shopify Storefront API access token
- **Example**: `xxxxxxxxxxxxxxxxxxxxxxxxxxxxx`
- **Scopes Required**:
  - `unauthenticated_read_product_listings`
  - `unauthenticated_read_product_inventory`
  - `unauthenticated_read_checkouts`
  - `unauthenticated_write_checkouts`
  - `unauthenticated_read_customer_tags`
  - `unauthenticated_write_customers`
- **Location**: Railway environment variables
- **Required**: Yes

### Optional Backend Variables

#### `PORT`
- **Description**: Port number for the backend server
- **Default**: `4000`
- **Location**: Railway environment variables
- **Required**: No

#### `NODE_ENV`
- **Description**: Environment mode
- **Values**: `development`, `production`
- **Default**: `production`
- **Location**: Railway environment variables
- **Required**: No

## Setup Instructions

### For Mobile App Development

1. Create a `.env` file in the `shopifyApp` directory:
   ```bash
   cd shopifyApp
   touch .env
   ```

2. Add the required variables:
   ```env
   EXPO_PUBLIC_API_URL=https://your-backend-url.up.railway.app
   EXPO_PUBLIC_SENTRY_DSN=your-sentry-dsn-here  # Optional
   ```

3. Restart the Expo development server:
   ```bash
   npm start
   ```

### For Backend Deployment (Railway)

1. Go to your Railway project dashboard
2. Select your backend service
3. Go to the "Variables" tab
4. Add all required environment variables listed above
5. Redeploy the service

### Verifying Environment Variables

#### Mobile App
- Check `shopifyApp/config/env.ts` to see how variables are loaded
- Variables prefixed with `EXPO_PUBLIC_` are available in the app

#### Backend
- Check Railway logs to see if variables are loaded
- Test API endpoints to verify Shopify tokens are working

## Security Notes

- **Never commit `.env` files to git** - they are in `.gitignore`
- **Never share API tokens** - regenerate if exposed
- **Use different tokens for development and production**
- **Rotate tokens periodically** for security

## Troubleshooting

### Mobile App Can't Connect to Backend
- Verify `EXPO_PUBLIC_API_URL` is correct
- Check that the backend is running and accessible
- Ensure the URL doesn't have a trailing slash

### Backend Can't Connect to Shopify
- Verify `SHOPIFY_STORE_DOMAIN` is correct (no https://)
- Check that `SHOPIFY_ADMIN_TOKEN` and `SHOPIFY_STOREFRONT_TOKEN` are valid
- Ensure tokens have the required scopes
- Check Railway logs for specific error messages

### Database Connection Issues
- Verify `DATABASE_URL` is correct
- Ensure the connection string includes `?sslmode=require` for Neon
- Check that the database is accessible from Railway


