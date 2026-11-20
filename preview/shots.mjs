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
  // not yet converted (checked for legibility only)
  analytics: "/analytics",
  "app-users": "/app-users",
  loyalty: "/loyalty",
};
const DEFAULT_PAGES = ["dashboard", "app-orders", "push"];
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
const storageState = await authCtx.storageState();
await authCtx.close();
try {
  for (const theme of THEMES) {
    for (const [vpName, vp] of Object.entries(VIEWPORTS)) {
      const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: vpName === "mobile" ? 2 : 1, colorScheme: theme, storageState });
      await ctx.addInitScript((t) => localStorage.setItem("fs-admin-theme", t), theme);
      const page = await ctx.newPage();
      const errors = [];
      page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
      page.on("pageerror", (e) => errors.push(String(e)));
      for (const [name, route] of pages) {
        errors.length = 0;
        await page.goto(`${BASE}${route}`);
        await page.waitForLoadState("networkidle").catch(() => {});
        await page.waitForTimeout(2200);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        const file = `${name}-${vpName}-${theme}.png`;
        await page.screenshot({ path: path.join(OUT, file), fullPage: true });
        summary.push({ page: name, viewport: vpName, theme, overflowPx: overflow, consoleErrors: [...errors], file });
        console.log(`${overflow > 0 || errors.length ? "WARN" : "ok  "}  ${file}  overflow=${overflow}  errors=${errors.length}${errors.length ? " " + errors[0].slice(0, 120) : ""}`);
      }
      await ctx.close();
    }
  }
} finally {
  await browser.close();
}
fs.writeFileSync(path.join(OUT, "qa-results.json"), JSON.stringify(summary, null, 2));
