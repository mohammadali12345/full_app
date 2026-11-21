import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    // Real-PostgreSQL suites run with vitest.integration.config.mts.
    exclude: ["tests/integration/**", "node_modules/**"],
    environment: "node",
    testTimeout: 60_000,
    env: {
      NODE_ENV: "test",
      JWT_SECRET: "test-secret-test-secret-test-secret",
      SHOPIFY_WEBHOOK_SECRET: "whsec_test",
      SHOPIFY_STORE_DOMAIN: "example.myshopify.com",
      SHOPIFY_ADMIN_TOKEN: "test",
      SHOPIFY_STOREFRONT_TOKEN: "test",
      DATABASE_URL: "postgresql://never:never@127.0.0.1:1/never",
    },
  },
});
