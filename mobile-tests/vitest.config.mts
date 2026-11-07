import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: {
    alias: { "@": path.resolve(__dirname, "../shopifyApp") },
  },
  define: { __DEV__: "false" },
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
  },
});
