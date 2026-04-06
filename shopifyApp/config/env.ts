const shopDomain = process.env.EXPO_PUBLIC_SHOP_DOMAIN ?? "faceshine.me";

export const ENV = {
  API_URL: process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:3000",
  SHOP_DOMAIN: shopDomain,
  STOREFRONT_DOMAIN:
    process.env.EXPO_PUBLIC_STOREFRONT_DOMAIN ?? "yourshop.myshopify.com",
  EXPO_PROJECT_ID: process.env.EXPO_PUBLIC_EXPO_PROJECT_ID ?? "",
  /** Override with EXPO_PUBLIC_PRIVACY_URL for store review / custom policy host */
  PRIVACY_POLICY_URL:
    process.env.EXPO_PUBLIC_PRIVACY_URL?.trim() ||
    `https://${shopDomain}/policies/privacy-policy`,
  TERMS_URL:
    process.env.EXPO_PUBLIC_TERMS_URL?.trim() ||
    `https://${shopDomain}/policies/terms-of-service`,
} as const;
