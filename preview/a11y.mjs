/**
 * Automated accessibility audit (axe-core, WCAG 2.0/2.1 A + AA) of every admin page, light and dark,
 * desktop and phone. Also records page-load timings. Read-only.
 *
 *   node preview/a11y.mjs
 *
 * axe-core lives only in the preview test tooling (faceshine-admin-preview/e2e), not in the app.
 */
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PREVIEW_DIR = process.env.PREVIEW_DIR || "C:/Users/Moham/Desktop/faceshine-admin-preview";
const require = createRequire(path.join(PREVIEW_DIR, "e2e/package.json"));
const { chromium } = require("playwright-core");
const AXE = require.resolve("axe-core/axe.min.js");
const BASE = "http://127.0.0.1:5180";
const OUT = path.resolve(HERE, "../docs/audit");
const [, email, , pw] = fs.readFileSync(path.join(PREVIEW_DIR, "preview-admin-login.txt"), "utf8").split("\n")[1].split(/\s+/);
const root = path.join(process.env.LOCALAPPDATA, "ms-playwright", fs.readdirSync(path.join(process.env.LOCALAPPDATA, "ms-playwright")).find((d) => /^chromium-\d+$/.test(d)));
const exe = fs.readdirSync(root).map((s) => path.join(root, s, "chrome.exe")).find((p) => fs.existsSync(p));

const PAGES = {
  login: "/login",
  dashboard: "/",
  analytics: "/analytics",
  "app-users": "/app-users",
  loyalty: "/loyalty",
  "loyalty-members": "/loyalty?tab=members",
  accounts: "/users",
  "app-orders": "/app-sales",
  orders: "/orders",
  products: "/products",
  collections: "/collections",
  wishlists: "/wishlist",
  push: "/push",
  system: "/settings",
  "not-found": "/nope",
};

const browser = await chromium.launch({ executablePath: exe });
const auth = await browser.newContext();
const ap = await auth.newPage();
await ap.goto(`${BASE}/login`);
await ap.fill("#login-email", email);
await ap.fill("#login-password", pw);
await ap.click('button[type="submit"]');
await ap.waitForURL((u) => !u.pathname.startsWith("/login"));
const storageState = await auth.storageState();
await auth.close();

const findings = [];
const timings = [];
try {
  for (const theme of ["light", "dark"]) {
    for (const [vp, size] of [["desktop", { width: 1440, height: 900 }], ["mobile", { width: 390, height: 844 }]]) {
      for (const [name, route] of Object.entries(PAGES)) {
        const ctx = await browser.newContext({ viewport: size, storageState: name === "login" ? undefined : storageState, isMobile: vp === "mobile" });
        await ctx.addInitScript((t) => localStorage.setItem("fs-admin-theme", t), theme);
        const page = await ctx.newPage();
        const t0 = Date.now();
        await page.goto(BASE + route);
        await page.waitForLoadState("networkidle").catch(() => {});
        const loadMs = Date.now() - t0;
        await page.waitForTimeout(1800); // entrance animations finish (count-ups, charts)
        if (theme === "light") {
          const nav = await page.evaluate(() => {
            const n = performance.getEntriesByType("navigation")[0];
            const lcp = performance.getEntriesByType("largest-contentful-paint").pop();
            return { domContentLoaded: Math.round(n?.domContentLoadedEventEnd ?? 0), lcp: lcp ? Math.round(lcp.startTime) : null };
          });
          timings.push({ page: name, viewport: vp, networkIdleMs: loadMs, ...nav });
        }
        await page.addScriptTag({ path: AXE });
        const r = await page.evaluate(async () =>
          // eslint-disable-next-line no-undef
          axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] }, resultTypes: ["violations"] })
        );
        for (const v of r.violations) {
          findings.push({
            page: name,
            theme,
            viewport: vp,
            rule: v.id,
            impact: v.impact,
            help: v.help,
            nodes: v.nodes.length,
            targets: v.nodes.slice(0, 4).map((n) => n.target.join(" ")),
            summary: v.nodes[0]?.failureSummary?.split("\n").slice(0, 3).join(" "),
          });
        }
        console.log(`${r.violations.length ? "VIOL" : "ok  "} ${theme} ${vp} ${name} ${r.violations.map((v) => `${v.id}×${v.nodes.length}`).join(" ")}`);
        await ctx.close();
      }
    }
  }
} finally {
  await browser.close();
}
fs.writeFileSync(path.join(OUT, "a11y-results.json"), JSON.stringify({ findings, timings }, null, 2));
const byRule = {};
for (const f of findings) byRule[f.rule] = (byRule[f.rule] ?? 0) + f.nodes;
console.log("\nviolations by rule (nodes):", byRule);
console.log(`${findings.length} page/theme/viewport violation groups`);
