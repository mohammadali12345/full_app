/**
 * Browser end-to-end checks for the admin preview (http://127.0.0.1:5180 + guarded backend :4300).
 * Uses playwright-core installed in $PREVIEW_DIR/e2e and the locally installed Chromium.
 * Writes screenshots to docs/admin-redesign/screenshots and prints a JSON report.
 *
 *   node preview/e2e.mjs
 *
 * Only touches the local preview database. The one broadcast it sends is answered by the preview
 * guard's Expo mock; nothing is delivered.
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
const API = "http://127.0.0.1:4300";
const SHOTS = path.resolve(HERE, "../docs/admin-redesign/screenshots");
fs.mkdirSync(SHOTS, { recursive: true });

const logins = fs.readFileSync(path.join(PREVIEW_DIR, "preview-admin-login.txt"), "utf8").split("\n");
const [, adminEmail, , adminPw] = logins[1].split(/\s+/);
const [, custEmail, , custPw] = logins[2].split(/\s+/);

const chromeDir = fs.readdirSync(path.join(process.env.LOCALAPPDATA, "ms-playwright")).find((d) => /^chromium-\d+$/.test(d));
const chromeExe = (() => {
  const root = path.join(process.env.LOCALAPPDATA, "ms-playwright", chromeDir);
  for (const sub of fs.readdirSync(root)) {
    const p = path.join(root, sub, "chrome.exe");
    if (fs.existsSync(p)) return p;
  }
  throw new Error("chrome.exe not found");
})();

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok: Boolean(ok), detail: String(detail).slice(0, 300) });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  — ${String(detail).slice(0, 160)}` : ""}`);
};

const ROUTES = [
  ["dashboard", "/"],
  ["analytics", "/analytics"],
  ["app-users", "/app-users"],
  ["loyalty", "/loyalty"],
  ["loyalty-members", "/loyalty?tab=members"],
  ["accounts", "/users"],
  ["app-orders", "/app-sales"],
  ["point-orders", "/orders"],
  ["products", "/products"],
  ["collections", "/collections"],
  ["wishlists", "/wishlist"],
  ["push", "/push"],
  ["system", "/settings"],
];
const VIEWPORTS = {
  desktop: { width: 1440, height: 900 },
  tablet: { width: 834, height: 1112 },
  mobile: { width: 390, height: 844 },
};

async function login(page, email, pw) {
  await page.goto(`${BASE}/login`);
  await page.fill("#login-email", email);
  await page.fill("#login-password", pw);
  await page.click('button[type="submit"]');
}

async function settle(page) {
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(700); // chart + page-transition animations
}

const browser = await chromium.launch({ executablePath: chromeExe, headless: true });
try {
  // ---------------------------------------------------------------- auth
  {
    const ctx = await browser.newContext({ viewport: VIEWPORTS.desktop });
    const page = await ctx.newPage();
    await page.goto(`${BASE}/`);
    await page.waitForURL(/\/login/, { timeout: 5000 }).catch(() => {});
    check("unauthenticated visit redirects to /login", page.url().endsWith("/login"), page.url());
    await login(page, custEmail, custPw);
    await page.waitForSelector("text=not an administrator", { timeout: 8000 }).catch(() => {});
    const token = await page.evaluate(() => localStorage.getItem("faceshine_admin_token"));
    check("non-admin customer is refused at sign-in and no token is kept", (await page.content()).includes("not an administrator") && !token);
    await login(page, adminEmail, "wrong-password");
    await page.waitForSelector("text=Invalid credentials", { timeout: 8000 }).catch(() => {});
    check("wrong password shows the server error", (await page.content()).includes("Invalid credentials"));
    await page.screenshot({ path: path.join(SHOTS, "login.png") });
    await ctx.close();
  }

  const ctx = await browser.newContext({ viewport: VIEWPORTS.desktop });
  const page = await ctx.newPage();
  const consoleErrors = [];
  page.on("console", (m) => {
    // HTTP errors the suite provokes on purpose (simulated 500, duplicate 409) are logged by the browser as
    // "Failed to load resource"; only script errors count here.
    if (m.type() === "error" && !m.text().includes("[API ERROR]") && !m.text().startsWith("Failed to load resource")) consoleErrors.push(m.text());
  });
  page.on("pageerror", (e) => consoleErrors.push(String(e)));
  const externalRequests = new Set();
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (!["127.0.0.1", "localhost"].includes(u.hostname)) externalRequests.add(u.hostname);
  });

  await login(page, adminEmail, adminPw);
  await page.waitForURL(`${BASE}/`);
  check("admin signs in and lands on the dashboard", true);
  const token = await page.evaluate(() => localStorage.getItem("faceshine_admin_token"));

  // ---------------------------------------------------------------- every page, every viewport
  for (const [vpName, vp] of Object.entries(VIEWPORTS)) {
    await page.setViewportSize(vp);
    for (const [name, route] of ROUTES) {
      await page.goto(`${BASE}${route}`);
      await settle(page);
      const m = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        errorState: document.body.innerText.includes("Couldn’t load"),
        h1: document.querySelector("h1")?.textContent ?? "",
      }));
      check(`${vpName} ${name}: renders, no error state, no horizontal page scroll`, !m.errorState && m.overflow <= 1 && m.h1, `h1="${m.h1}" overflow=${m.overflow}`);
      if (vpName !== "tablet" || ["dashboard", "push", "app-users"].includes(name)) {
        await page.screenshot({ path: path.join(SHOTS, `${vpName}-${name}.png`), fullPage: vpName !== "desktop" || ["dashboard", "push", "analytics"].includes(name) });
      }
    }
  }
  await page.setViewportSize(VIEWPORTS.desktop);

  // ---------------------------------------------------------------- navigation
  await page.goto(`${BASE}/`);
  await settle(page);
  await page.keyboard.press("Control+k");
  await page.fill('input[aria-label="Search pages"]', "loyal");
  await page.keyboard.press("Enter");
  await page.waitForURL(/\/loyalty/);
  check("Ctrl+K palette finds and opens a page", page.url().includes("/loyalty"));
  await page.goto(`${BASE}/user-loyalty`);
  await page.waitForURL(/tab=members/, { timeout: 5000 }).catch(() => {});
  check("legacy /user-loyalty redirects to Loyalty → Members", page.url().includes("/loyalty?tab=members"), page.url());
  await page.goto(`${BASE}/does-not-exist`);
  await page.waitForSelector("text=Page not found", { timeout: 5000 }).catch(() => {}); // page chunk loads on demand
  check("unknown route shows Not found inside the shell", (await page.content()).includes("Page not found"));

  // ---------------------------------------------------------------- dashboard honesty + states
  await page.goto(`${BASE}/`);
  await settle(page);
  const dashText = await page.evaluate(() => document.body.innerText);
  check("dashboard has no fabricated trend text", !/12\.5%|\+24 this week|8\.2% increase|15\.3% growth/.test(dashText));
  check("dashboard lists unmeasured metrics", /not measured/i.test(dashText) && dashText.includes("Active users"));
  for (const r of ["7D", "90D", "12M"]) {
    await page.click(`role=radio[name="${r}"]`);
    await settle(page);
  }
  check("date range switch keeps the dashboard rendered", !(await page.evaluate(() => document.body.innerText.includes("Couldn’t load"))));

  await page.route("**/admin/overview**", (route) => route.fulfill({ status: 500, contentType: "application/json", body: '{"error":"Simulated failure"}' }));
  await page.goto(`${BASE}/`);
  await settle(page);
  check("error state with retry when the API fails", (await page.content()).includes("Simulated failure") && (await page.locator("text=Try again").count()) > 0);
  await page.screenshot({ path: path.join(SHOTS, "state-error.png") });
  await page.unroute("**/admin/overview**");
  await page.route("**/admin/overview**", async (route) => {
    await new Promise((r) => setTimeout(r, 2500));
    await route.continue().catch(() => {});
  });
  await page.goto(`${BASE}/`);
  await page.waitForTimeout(600);
  check("loading skeleton shows while data loads", (await page.locator(".skeleton").count()) > 0);
  await page.screenshot({ path: path.join(SHOTS, "state-loading.png") });
  await page.waitForTimeout(2600);
  await page.unroute("**/admin/overview**");

  // ---------------------------------------------------------------- loyalty drawer
  await page.goto(`${BASE}/loyalty?tab=members`);
  await settle(page);
  await page.locator("tbody tr").first().click();
  await page.waitForSelector("text=Ledger (latest 100)");
  await settle(page);
  check("loyalty member drawer opens with a ledger", (await page.locator('[role="dialog"] li').count()) > 0);
  await page.screenshot({ path: path.join(SHOTS, "desktop-loyalty-drawer.png") });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  check("Escape closes the drawer", (await page.locator('[role="dialog"]').count()) === 0);

  // ---------------------------------------------------------------- app order drawer
  await page.goto(`${BASE}/app-sales`);
  await settle(page);
  await page.locator("tbody tr").first().click();
  await page.waitForSelector("text=Open in Shopify");
  await settle(page);
  check("app order drawer shows items and a Shopify link", (await page.locator('[role="dialog"] >> text=Items').count()) > 0);
  await page.screenshot({ path: path.join(SHOTS, "desktop-app-order-drawer.png") });
  await page.keyboard.press("Escape");

  // ---------------------------------------------------------------- giveaway (selected users only)
  await page.goto(`${BASE}/app-users`);
  await settle(page);
  const boxes = page.locator('tbody input[type="checkbox"]');
  const picked = [];
  for (let i = 0; i < 3; i++) {
    await boxes.nth(i).check();
    picked.push((await page.locator("tbody tr").nth(i).locator("td").nth(1).innerText()).split("\n").pop().trim());
  }
  await page.click('button:has-text("Draw")');
  await page.waitForSelector('[role="dialog"]');
  await page.click('[role="dialog"] button:has-text("Draw 1 winner")');
  await page.waitForSelector("[data-testid=giveaway-result]", { timeout: 10000 });
  await settle(page);
  const winnerText = await page.locator("[data-testid=giveaway-result]").innerText();
  check("giveaway draws only among the 3 selected users", picked.some((e) => winnerText.includes(e)) && winnerText.includes("of 3 participants"), winnerText.replace(/\s+/g, " "));
  await page.screenshot({ path: path.join(SHOTS, "desktop-giveaway-result.png") });

  // ---------------------------------------------------------------- accounts delete safety
  await page.goto(`${BASE}/users`);
  await settle(page);
  await page.fill('input[aria-label="Search accounts"]', "preview-admin@");
  await page.waitForTimeout(300);
  check("own/admin account delete button is disabled", await page.locator("tbody tr").first().locator("button").isDisabled());
  await page.fill('input[aria-label="Search accounts"]', "web.customer.8@");
  await page.waitForTimeout(300);
  await page.locator("tbody tr").first().locator("button").click();
  await page.waitForSelector('[role="dialog"]');
  const delBtn = page.locator('[role="dialog"] button:has-text("Delete account")');
  check("permanent delete stays disabled until the email is typed", await delBtn.isDisabled());
  await page.fill("#confirm-email", "web.customer.8@example.test");
  await page.screenshot({ path: path.join(SHOTS, "desktop-delete-confirm.png") });
  await delBtn.click();
  await page.waitForTimeout(1200);
  check("preview account deleted after typed confirmation", (await page.locator("text=No accounts found").count()) > 0);

  // ---------------------------------------------------------------- push: validation + mocked broadcast
  await page.goto(`${BASE}/push`);
  await settle(page);
  await page.click('button:has-text("New arrival")');
  await page.click('button:has-text("Review and send to everyone")');
  check("bracketed template text blocks sending", (await page.content()).includes("Replace the [bracketed] template text"));
  await page.fill("#push-title", "Preview check");
  await page.fill("#push-message", "E2E broadcast in the isolated preview (mocked, not delivered).");
  await page.click('role=radio[name="Message"]');
  await page.click('button:has-text("Review and send to everyone")');
  await page.waitForSelector('[data-testid="recipient-count"]', { timeout: 10000 });
  const count = await page.locator('[data-testid="recipient-count"]').innerText();
  check("confirmation shows the server's real recipient count", /\d+ devices?/.test(count), count);
  await page.screenshot({ path: path.join(SHOTS, "desktop-push-confirm.png") });
  await page.click('[role="dialog"] button:has-text("Send to")');
  await page.waitForSelector("text=Broadcast history");
  await page.waitForTimeout(1500);
  const pushText = await page.evaluate(() => document.body.innerText);
  check("mocked broadcast reports a result and appears in history", pushText.includes("Preview check"));
  // same content again -> duplicate guard asks for explicit confirmation
  await page.fill("#push-title", "Preview check");
  await page.fill("#push-message", "E2E broadcast in the isolated preview (mocked, not delivered).");
  // The template set the label to "promotion"; the form reset it after sending. Same label = same content.
  await page.selectOption("#push-category", "promotion");
  await page.click('button:has-text("Review and send to everyone")');
  await page.waitForSelector('[data-testid="recipient-count"]');
  await page.click('[role="dialog"] button:has-text("Send to")');
  await page.waitForSelector("text=Send the same notification again?", { timeout: 10000 }).catch(() => {});
  check("repeating the same broadcast requires explicit confirmation", (await page.content()).includes("Send the same notification again?"));
  await page.screenshot({ path: path.join(SHOTS, "desktop-push-duplicate-guard.png") });
  await page.click('[role="dialog"] button:has-text("Cancel")');

  // ---------------------------------------------------------------- mobile nav drawer
  await page.setViewportSize(VIEWPORTS.mobile);
  await page.goto(`${BASE}/`);
  await settle(page);
  await page.click('button[aria-label="Open navigation menu"]');
  await page.waitForSelector("#admin-mobile-nav");
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(SHOTS, "mobile-nav-open.png") });
  await page.click('#admin-mobile-nav a:has-text("Push notifications")');
  await page.waitForURL(/\/push/);
  await page.locator("#admin-mobile-nav").waitFor({ state: "detached", timeout: 3000 }).catch(() => {}); // exit animation
  check("mobile navigation drawer navigates and closes", (await page.locator("#admin-mobile-nav").count()) === 0);
  await page.setViewportSize(VIEWPORTS.desktop);

  // ---------------------------------------------------------------- sign out revokes the session
  await page.goto(`${BASE}/settings`);
  await settle(page);
  await page.click('button[aria-label="Sign out"] >> nth=0');
  await page.waitForURL(/\/login/);
  const after = await fetch(`${API}/admin/overview?days=7`, { headers: { Authorization: `Bearer ${token}` } });
  check("after Sign out the old token is rejected by the server", after.status === 401, `HTTP ${after.status}`);

  check("no uncaught console errors", consoleErrors.length === 0, consoleErrors.slice(0, 3).join(" | "));
  const ext = [...externalRequests].filter((h) => !/fonts\.(googleapis|gstatic)\.com|cdn\.shopify\.com/.test(h));
  check("browser called no external host except fonts and Shopify CDN images", ext.length === 0, [...externalRequests].join(", "));
  await ctx.close();
} finally {
  await browser.close();
}

const failed = results.filter((r) => !r.ok);
fs.writeFileSync(path.resolve(HERE, "../docs/admin-redesign/e2e-results.json"), JSON.stringify({ at: new Date().toISOString(), passed: results.length - failed.length, failed: failed.length, results }, null, 2));
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
