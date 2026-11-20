/**
 * Visual QA captures for the redesigned screens: every page × theme × viewport, plus layout checks
 * (horizontal overflow, console errors). Read-only: it only navigates and opens drawers.
 *
 *   node preview/shots.mjs [page ...]        e.g. node preview/shots.mjs dashboard push
 *
 * Writes PNGs to docs/design-system/qa/ and a JSON summary to docs/design-system/qa/qa-results.json.
 */
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PREVIEW_DIR = process.env.PREVIEW_DIR || "C:/Users/Moham/Desktop/faceshine-admin-preview";
const require = createRequire(path.join(PREVIEW_DIR, "e2e/package.json"));
const { chromium } = require("playwright-core");

const BASE = "http://127.0.0.1:5180";
const OUT = path.resolve(HERE, "../docs/design-system/qa");
fs.mkdirSync(OUT, { recursive: true });

const logins = fs.readFileSync(path.join(PREVIEW_DIR, "preview-admin-login.txt"), "utf8").split("\n");
const [, adminEmail, , adminPw] = logins[1].split(/\s+/);

const chromeDir = fs.readdirSync(path.join(process.env.LOCALAPPDATA, "ms-playwright")).find((d) => /^chromium-\d+$/.test(d));
const chromeExe = (() => {
  const root = path.join(process.env.LOCALAPPDATA, "ms-playwright", chromeDir);
  for (const sub of fs.readdirSync(root)) {
    const p = path.join(root, sub, "chrome.exe");
    if (fs.existsSync(p)) return p;
  }
  throw new Error("chrome.exe not found");
})();

const PAGES = {
  dashboard: "/",
  "app-orders": "/app-sales",
  push: "/push",
  analytics: "/analytics",
  "app-users": "/app-users",
  loyalty: "/loyalty",
  "loyalty-members": "/loyalty?tab=members",
  accounts: "/users",
  orders: "/orders",
  products: "/products",
  collections: "/collections",
  wishlists: "/wishlist",
  system: "/settings",
  "not-found": "/does-not-exist",
  "product-detail": "/products/123",
  "order-detail": null, // resolved after sign-in from the first point-earning order
  login: "/login", // captured signed out
};
const DEFAULT_PAGES = Object.keys(PAGES);
const VIEWPORTS = {
  desktop: { width: 1440, height: 900 },
  tablet: { width: 834, height: 1112 },
  mobile: { width: 390, height: 844 },
};
const THEMES = ["light", "dark"];
const only = process.argv.slice(2);
const pages = Object.entries(PAGES).filter(([k]) => (only.length ? only : DEFAULT_PAGES).includes(k));

const summary = [];
const browser = await chromium.launch({ executablePath: chromeExe, headless: true });
// Sign in once and reuse the session (the backend rate-limits repeated logins).
const authCtx = await browser.newContext();
const authPage = await authCtx.newPage();
await authPage.goto(`${BASE}/login`);
await authPage.fill("#login-email", adminEmail);
await authPage.fill("#login-password", adminPw);
await authPage.click('button[type="submit"]');
await authPage.waitForURL((u) => !u.pathname.startsWith("/login"));
if (pages.some(([k]) => k === "order-detail")) {
  await authPage.goto(`${BASE}/orders`);
  await authPage.locator("tbody tr").first().click();
  await authPage.waitForURL(/\/orders\/.+/);
  const route = new URL(authPage.url()).pathname;
  for (const p of pages) if (p[0] === "order-detail") p[1] = route;
}
const storageState = await authCtx.storageState();
await authCtx.close();
try {
  for (const theme of THEMES) {
    for (const [vpName, vp] of Object.entries(VIEWPORTS)) {
      const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: vpName === "mobile" ? 2 : 1, colorScheme: theme, storageState });
      const anonCtx = await browser.newContext({ viewport: vp, deviceScaleFactor: vpName === "mobile" ? 2 : 1, colorScheme: theme });
      await anonCtx.addInitScript((t) => localStorage.setItem("fs-admin-theme", t), theme);
      await ctx.addInitScript((t) => localStorage.setItem("fs-admin-theme", t), theme);
      const authed = await ctx.newPage();
      const anon = await anonCtx.newPage();
      const errors = [];
      for (const pg of [authed, anon]) {
        pg.on("console", (m) => m.type() === "error" && errors.push(m.text()));
        pg.on("pageerror", (e) => errors.push(String(e)));
      }
      for (const [name, route] of pages) {
        const page = name === "login" ? anon : authed;
        errors.length = 0;
        await page.goto(`${BASE}${route}`);
        await page.waitForLoadState("networkidle").catch(() => {});
        await page.waitForTimeout(3000);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        const file = `${name}-${vpName}-${theme}.png`;
        await page.screenshot({ path: path.join(OUT, file), fullPage: true });
        summary.push({ page: name, viewport: vpName, theme, overflowPx: overflow, consoleErrors: [...errors], file });
        console.log(`${overflow > 0 || errors.length ? "WARN" : "ok  "}  ${file}  overflow=${overflow}  errors=${errors.length}${errors.length ? " " + errors[0].slice(0, 120) : ""}`);
      }
      await ctx.close();
      await anonCtx.close();
    }
  }
} finally {
  await browser.close();
}
// Merge with earlier runs so partial re-captures keep the full table.
const resultsFile = path.join(OUT, "qa-results.json");
const prev = fs.existsSync(resultsFile) ? JSON.parse(fs.readFileSync(resultsFile, "utf8")) : [];
const fresh = new Set(summary.map((r) => r.file));
fs.writeFileSync(resultsFile, JSON.stringify([...prev.filter((r) => !fresh.has(r.file)), ...summary], null, 2));
