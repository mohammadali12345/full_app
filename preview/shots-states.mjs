/**
 * Interaction-state captures for visual QA (viewport-sized, so sticky/fixed UI is shown as a user
 * sees it). Read-only: the broadcast confirm dialog is opened and then cancelled; nothing is sent.
 *
 *   node preview/shots-states.mjs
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
const OUT = path.resolve(HERE, "../docs/design-system/qa/states");
fs.mkdirSync(OUT, { recursive: true });
const [, email, , pw] = fs.readFileSync(path.join(PREVIEW_DIR, "preview-admin-login.txt"), "utf8").split("\n")[1].split(/\s+/);
const root = path.join(process.env.LOCALAPPDATA, "ms-playwright", fs.readdirSync(path.join(process.env.LOCALAPPDATA, "ms-playwright")).find((d) => /^chromium-\d+$/.test(d)));
const exe = fs.readdirSync(root).map((s) => path.join(root, s, "chrome.exe")).find((p) => fs.existsSync(p));

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`);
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

async function ctxFor(theme, viewport, extra = {}) {
  const ctx = await browser.newContext({ viewport, storageState, deviceScaleFactor: viewport.width < 600 ? 2 : 1, ...extra });
  await ctx.addInitScript((t) => localStorage.setItem("fs-admin-theme", t), theme);
  const page = await ctx.newPage();
  return { ctx, page };
}
const shot = (page, name) => page.screenshot({ path: path.join(OUT, `${name}.png`) });
const settle = async (page, ms = 1600) => {
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(ms);
};

try {
  for (const theme of ["light", "dark"]) {
    // ---- push composer filled + confirm dialog (desktop)
    {
      const { ctx, page } = await ctxFor(theme, { width: 1440, height: 900 });
      await page.goto(`${BASE}/push`);
      await settle(page);
      await page.click('button:has-text("Loyalty reminder")');
      await page.waitForTimeout(500);
      await shot(page, `push-composer-filled-desktop-${theme}`);
      const pressed = await page.getAttribute('button:has-text("Loyalty reminder")', "aria-pressed");
      check(`[${theme}] template chip reports pressed state`, pressed === "true");
      await page.click('button:has-text("Review and send to everyone")');
      await page.waitForSelector('[data-testid="recipient-count"]');
      await page.waitForTimeout(500);
      await shot(page, `push-confirm-dialog-desktop-${theme}`);
      await page.click('[role="dialog"] button:has-text("Cancel")');
      const closed = await page.waitForSelector('[role="dialog"]', { state: "detached", timeout: 3000 }).then(() => true, () => false);
      check(`[${theme}] confirm dialog cancels without sending`, closed);
      // invalid state: bracketed template text
      await page.click('button:has-text("New arrival")');
      await page.waitForTimeout(300);
      await shot(page, `push-validation-desktop-${theme}`);
      check(`[${theme}] bracket text flagged inline`, (await page.locator("text=Replace the [bracketed] template text").count()) > 0);
      await page.click('role=radio[name="Product"]');
      await settle(page, 1500);
      await shot(page, `push-product-picker-desktop-${theme}`);
      await ctx.close();
    }
    // ---- order drawer + keyboard row (desktop)
    {
      const { ctx, page } = await ctxFor(theme, { width: 1440, height: 900 });
      await page.goto(`${BASE}/app-sales`);
      await settle(page);
      await page.locator("tbody tr").first().focus();
      await page.waitForTimeout(200);
      await shot(page, `orders-row-focus-desktop-${theme}`);
      await page.keyboard.press("Enter");
      await page.waitForSelector("text=Open in Shopify");
      await settle(page, 700);
      check(`[${theme}] Enter on a focused row opens the order`, true);
      await shot(page, `orders-drawer-desktop-${theme}`);
      await page.keyboard.press("Escape");
      await page.waitForTimeout(400);
      await page.click('role=radio[name="Refunded"]');
      await settle(page, 900);
      const rows = await page.locator("tbody tr").count();
      const allRefunded = await page.evaluate(() => [...document.querySelectorAll("tbody tr")].every((r) => r.textContent.includes("Refunded")));
      check(`[${theme}] payment filter shows only refunded orders`, rows > 0 && allRefunded, `${rows} rows`);
      await shot(page, `orders-filter-refunded-desktop-${theme}`);
      await page.keyboard.press("Control+k");
      await page.waitForTimeout(400);
      await page.keyboard.type("push");
      await page.waitForTimeout(250);
      await shot(page, `command-palette-desktop-${theme}`);
      await ctx.close();
    }
    // ---- phone: composer viewport, sticky bar, nav drawer, order sheet
    {
      const { ctx, page } = await ctxFor(theme, { width: 390, height: 844 }, { isMobile: true, hasTouch: true });
      await page.goto(`${BASE}/push`);
      await settle(page);
      await page.click('button:has-text("Weekend") >> nth=0').catch(() => {});
      await page.click('button:has-text("Seasonal edit")');
      await page.evaluate(() => window.scrollTo(0, 420));
      await page.waitForTimeout(500);
      await shot(page, `push-composer-mobile-${theme}`);
      const bar = await page.locator('button:has-text("Review and send to everyone")').boundingBox();
      check(`[${theme}] phone: send button stays on screen while composing`, bar && bar.y > 0 && bar.y + bar.height < 844, bar ? `y=${Math.round(bar.y)}` : "");
      await page.goto(`${BASE}/app-sales`);
      await settle(page);
      await shot(page, `orders-mobile-viewport-${theme}`);
      await page.locator('ul[aria-label="App orders"] button').first().click();
      await page.waitForSelector("text=Open in Shopify");
      await settle(page, 700);
      await shot(page, `orders-drawer-mobile-${theme}`);
      await page.keyboard.press("Escape");
      await page.waitForTimeout(400);
      await page.click('button[aria-label="Open navigation menu"]');
      await page.waitForTimeout(600);
      await shot(page, `nav-drawer-mobile-${theme}`);
      await ctx.close();
    }
    // ---- remaining pages, desktop (read-only: dialogs are opened and cancelled)
    {
      const { ctx, page } = await ctxFor(theme, { width: 1440, height: 900 }, { permissions: ["clipboard-read", "clipboard-write"] });
      await page.goto(`${BASE}/analytics`);
      await settle(page, 2400);
      await page.click('role=radio[name="12M"]');
      await settle(page, 2400);
      check(`[${theme}] analytics 12M switches to weekly buckets`, (await page.locator("text=Weekly · orders placed in the app").count()) > 0);
      await shot(page, `analytics-12m-desktop-${theme}`);

      await page.goto(`${BASE}/loyalty?tab=members`);
      await settle(page);
      await page.locator("tbody tr").first().focus();
      await page.keyboard.press("Enter");
      await page.waitForSelector("text=Ledger (latest 100)");
      await settle(page, 900);
      check(`[${theme}] loyalty member opens from the keyboard with a ledger`, (await page.locator('[role="dialog"] li').count()) > 0);
      await shot(page, `loyalty-member-drawer-desktop-${theme}`);
      await page.keyboard.press("Escape");
      await page.waitForTimeout(400);

      await page.goto(`${BASE}/app-users`);
      await settle(page);
      await page.locator('tbody input[type="checkbox"]').nth(0).check();
      await page.locator('tbody input[type="checkbox"]').nth(1).check();
      await page.waitForTimeout(900);
      const participants = await page.locator("#giveaway .figure").first().innerText();
      check(`[${theme}] app users: selecting 2 rows makes 2 participants`, /2\s*$/.test(participants.trim()), participants);
      await page.click('#giveaway button:has-text("Draw")');
      await page.waitForSelector('[role="dialog"]');
      await page.waitForTimeout(400);
      await shot(page, `app-users-draw-confirm-desktop-${theme}`);
      await page.click('[role="dialog"] button:has-text("Cancel")');
      const drawClosed = await page.waitForSelector('[role="dialog"]', { state: "detached", timeout: 3000 }).then(() => true, () => false);
      check(`[${theme}] giveaway confirm cancels without drawing`, drawClosed && (await page.locator("[data-testid=giveaway-result]").count()) === 0);

      await page.goto(`${BASE}/users`);
      await settle(page);
      await page.fill('input[aria-label="Search accounts"]', "web.customer");
      await page.waitForTimeout(400);
      await page.locator("tbody tr").first().locator("button").click();
      await page.waitForSelector('[role="dialog"]');
      await page.fill("#confirm-email", "wrong@");
      await page.waitForTimeout(300);
      const delDisabled = await page.locator('[role="dialog"] button:has-text("Delete account")').isDisabled();
      const invalid = await page.getAttribute("#confirm-email", "aria-invalid");
      check(`[${theme}] delete stays disabled and flags a mismatched email`, delDisabled && invalid === "true");
      await shot(page, `accounts-delete-guard-desktop-${theme}`);
      await page.click('[role="dialog"] button:has-text("Cancel")');
      await page.waitForTimeout(400);

      await page.goto(`${BASE}/collections`);
      await settle(page, 2000);
      await page.locator('button[aria-label^="Copy handle"]').first().click();
      await page.waitForSelector("text=Handle copied", { timeout: 3000 }).catch(() => {});
      const clip = await page.evaluate(() => navigator.clipboard.readText()).catch(() => "");
      check(`[${theme}] collection handle copies to the clipboard`, clip.length > 0 && (await page.locator("text=Handle copied").count()) > 0, clip);
      await shot(page, `collections-copied-desktop-${theme}`);

      await page.goto(`${BASE}/wishlist`);
      await settle(page);
      await page.click('role=radio[name="All saves"]');
      await page.waitForTimeout(500);
      check(`[${theme}] wishlist switches to all saves`, (await page.locator("thead >> text=Customer").count()) > 0);

      await page.goto(`${BASE}/orders`);
      await settle(page);
      await page.locator("tbody tr").first().click();
      await page.waitForURL(/\/orders\/.+/);
      await settle(page, 900);
      check(`[${theme}] point-earning order opens its detail page`, (await page.locator("text=points credited").count()) > 0);
      await shot(page, `order-detail-desktop-${theme}`);
      await ctx.close();
    }
    // ---- remaining pages, phone and tablet
    {
      const { ctx, page } = await ctxFor(theme, { width: 390, height: 844 }, { isMobile: true, hasTouch: true });
      await page.goto(`${BASE}/app-users`);
      await settle(page);
      check(`[${theme}] phone: app users table replaced by cards`, !(await page.locator("table").isVisible()));
      await page.locator('ul[aria-label="App users"] label').nth(1).click();
      await page.waitForTimeout(700);
      const giveawayBtn = page.locator('button:has-text("Giveaway")');
      const gb = await giveawayBtn.boundingBox();
      check(`[${theme}] phone: selection bar appears above the tab bar`, gb && gb.y + gb.height < 844 - 60, gb ? `y=${Math.round(gb.y)}` : "");
      await shot(page, `app-users-selected-mobile-${theme}`);
      await giveawayBtn.click();
      await page.waitForTimeout(1200);
      const gTop = await page.locator("#giveaway").evaluate((el) => el.getBoundingClientRect().top);
      check(`[${theme}] phone: Giveaway button scrolls to the draw panel`, gTop >= 0 && gTop < 300, `top=${Math.round(gTop)}`);
      await shot(page, `app-users-giveaway-mobile-${theme}`);

      await page.goto(`${BASE}/loyalty?tab=members`);
      await settle(page);
      await page.locator('ul[aria-label="Loyalty members"] button').first().click();
      await page.waitForSelector("text=Ledger (latest 100)");
      await settle(page, 900);
      check(`[${theme}] phone: member sheet opens`, true);
      await shot(page, `loyalty-member-mobile-${theme}`);
      await page.keyboard.press("Escape");
      await page.waitForTimeout(300);
      await page.goto(`${BASE}/users`);
      await settle(page);
      await shot(page, `accounts-mobile-viewport-${theme}`);
      await ctx.close();

      const anon = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true });
      await anon.addInitScript((t) => localStorage.setItem("fs-admin-theme", t), theme);
      const lp = await anon.newPage();
      await lp.goto(`${BASE}/login`);
      await settle(lp, 800);
      await lp.fill("#login-email", "someone@example.test");
      await lp.fill("#login-password", "x");
      await shot(lp, `login-filled-mobile-${theme}`);
      check(`[${theme}] login: submit enables once both fields are filled`, await lp.locator('button[type="submit"]').isEnabled());
      await anon.close();

      const t = await ctxFor(theme, { width: 834, height: 1112 });
      await t.page.goto(`${BASE}/app-users`);
      await settle(t.page);
      await t.page.locator('tbody input[type="checkbox"]').first().check();
      await t.page.waitForTimeout(700);
      check(`[${theme}] tablet: table kept, selection bar shown`, (await t.page.locator("table").isVisible()) && (await t.page.locator('button:has-text("Giveaway")').isVisible()));
      await shot(t.page, `app-users-selected-tablet-${theme}`);
      await t.ctx.close();
    }
  }
  // ---- reduced motion: content must be visible immediately and the ambient light static
  {
    const { ctx, page } = await ctxFor("dark", { width: 1440, height: 900 }, { reducedMotion: "reduce" });
    await page.goto(`${BASE}/`);
    await page.waitForLoadState("networkidle").catch(() => {});
    await page.waitForTimeout(300);
    const anim = await page.evaluate(() => getComputedStyle(document.querySelector(".ambient")).animationDuration);
    check("reduced motion: ambient light does not drift", anim === "0.001s" || anim === "1ms", anim);
    await shot(page, "dashboard-reduced-motion-dark");
    await ctx.close();
  }
} finally {
  await browser.close();
}
fs.writeFileSync(path.join(OUT, "states-results.json"), JSON.stringify(results, null, 2));
console.log(`${results.filter((r) => r.ok).length}/${results.length} checks passed`);
