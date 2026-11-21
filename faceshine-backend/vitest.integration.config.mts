import { defineConfig } from "vitest/config";

/**
 * Integration tests against a REAL PostgreSQL database (no fake Prisma).
 * Only the isolated local test database is allowed; the helper refuses anything else.
 *
 *   npx vitest run -c vitest.integration.config.mts
 *
 * Requires the preview cluster on 127.0.0.1:5434 with database faceshine_test (migrations applied).
 */
export default defineConfig({
  test: {
    include: ["tests/integration/**/*.pg.test.ts"],
    environment: "node",
    testTimeout: 60_000,
    hookTimeout: 60_000,
    fileParallelism: false,
    env: {
      NODE_ENV: "test",
      JWT_SECRET: "integration-secret-integration-secret",
      SHOPIFY_WEBHOOK_SECRET: "whsec_integration",
      SHOPIFY_STORE_DOMAIN: "example.myshopify.com",
      SHOPIFY_ADMIN_TOKEN: "test",
      SHOPIFY_STOREFRONT_TOKEN: "test",
      DATABASE_URL: "postgresql://preview@127.0.0.1:5434/faceshine_test",
    },
  },
});
