const shopDomain = process.env.EXPO_PUBLIC_SHOP_DOMAIN ?? "faceshine.me";

const isDev =
  typeof __DEV__ !== "undefined" ? __DEV__ : process.env.NODE_ENV !== "production";

const rawApiUrl = (process.env.EXPO_PUBLIC_API_URL ?? "").trim();

/**
 * Release / production app builds: require a real API base URL (no localhost / emulator hosts).
 * Development (__DEV__) keeps localhost default for local backend.
 */
function assertReleaseApiUrl(url: string): void {
  if (isDev) return;
  if (!url) {
    throw new Error(
      "[ENV] EXPO_PUBLIC_API_URL is required for release builds. Set it to your HTTPS API base URL."
    );
  }
  const lower = url.toLowerCase();
  if (
    lower.includes("localhost") ||
    lower.includes("127.0.0.1") ||
    lower.includes("10.0.2.2") ||
    lower.includes("0.0.0.0")
  ) {
    throw new Error(
      "[ENV] EXPO_PUBLIC_API_URL must not point to localhost or emulator loopback in release builds."
    );
  }
  if (!lower.startsWith("https://")) {
    throw new Error("[ENV] EXPO_PUBLIC_API_URL must use https:// in release builds.");
  }
}

assertReleaseApiUrl(rawApiUrl);

export const ENV = {
  API_URL: rawApiUrl || "http://localhost:3000",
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
