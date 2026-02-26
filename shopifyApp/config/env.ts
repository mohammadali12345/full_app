export const ENV = {
  API_URL: process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:4000",
  SHOP_DOMAIN: process.env.EXPO_PUBLIC_SHOP_DOMAIN ?? "faceshine.me",
  STOREFRONT_DOMAIN:
    process.env.EXPO_PUBLIC_STOREFRONT_DOMAIN ?? "yourshop.myshopify.com",
  EXPO_PUBLIC_EXPO_PROJECT_ID: process.env.EXPO_PUBLIC_EXPO_PROJECT_ID ?? "",
} as const;
