/**
 * Feature-by-feature functional verification of the admin in a real browser against the isolated preview
 * backend. Unlike e2e.mjs (rendering + core flows) this compares what the UI shows with what the API
 * returns, downloads every export and checks its rows, and drives every list control.
 *
 *   node preview/verify.mjs          (reseed first: it deletes one fixture account and sends mocked pushes)
 *
 * Writes docs/audit/verification-results.json. Expo is mocked and Shopify is read-only (backend guard).
 */
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PREVIEW_DIR = process.env.PREVIEW_DIR || "C:/Users/Moham/Desktop/faceshine-admin-preview";
const require = createRequire(path.join(PREVIEW_DIR, "e2e/package.json"));
const { chromium } = require("playwright-core");
const BASE = "http://127.0.0.1:5180";
const API = "http://127.0.0.1:4300";
const OUT = path.resolve(HERE, "../docs/audit");
fs.mkdirSync(OUT, { recursive: true });
const PSQL = "C:/Program Files/PostgreSQL/15/bin/psql.exe";

const logins = fs.readFileSync(path.join(PREVIEW_DIR, "preview-admin-login.txt"), "utf8").split("\n");
const [, adminEmail, , adminPw] = logins[1].split(/\s+/);
const [, custEmail, , custPw] = logins[2].split(/\s+/);
const root = path.join(process.env.LOCALAPPDATA, "ms-playwright", fs.readdirSync(path.join(process.env.LOCALAPPDATA, "ms-playwright")).find((d) => /^chromium-\d+$/.test(d)));
const exe = fs.readdirSync(root).map((s) => path.join(root, s, "chrome.exe")).find((p) => fs.existsSync(p));

/** Read-only query on the preview database (never any other). */
function sql(q) {
  return execFileSync(PSQL, ["-h", "127.0.0.1", "-p", "5434", "-U", "preview", "-d", "faceshine_admin_preview", "-tAc", q], { encoding: "utf8" }).trim();
}

const nf = new Intl.NumberFormat("en-US");
const num = (n) => nf.format(n);
const money = (n, compact = false) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: compact && Math.abs(n) >= 10000 ? "compact" : "standard",
    maximumFractionDigits: compact ? 1 : 2,
    minimumFractionDigits: compact ? 0 : 2,
  }).format(n);

const results = [];
let area = "";
const check = (id, name, ok, detail = "") => {
  results.push({ area, id, name, status: ok ? "PASS" : "FAIL", detail: String(detail).slice(0, 300) });
  console.log(`${ok ? "PASS" : "FAIL"}  [${area}] ${id} ${name}${detail ? "  — " + String(detail).slice(0, 160) : ""}`);
};
const attempt = async (id, name, fn) => {
  try {
    await fn();
  } catch (e) {
    check(id, name, false, `error: ${e.message.split("\n")[0]}`);
  }
};

const browser = await chromium.launch({ executablePath: exe });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true, permissions: ["clipboard-read", "clipboard-write"] });
const page = await ctx.newPage();
const consoleErrors = [];
page.on("pageerror", (e) => consoleErrors.push(String(e)));
page.on("console", (m) => m.type() === "error" && !m.text().startsWith("Failed to load resource") && !m.text().includes("[API ERROR]") && consoleErrors.push(m.text()));

const settle = async (ms = 1200) => {
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(ms);
};
const bodyText = () => page.evaluate(() => document.body.innerText);
const waitText = (t, timeout = 8000) => page.waitForFunction((s) => document.body.innerText.includes(s), t, { timeout }).then(() => true, () => false);
let token = "";
const get = async (p) => (await fetch(API + p, { headers: { Authorization: `Bearer ${token}` } })).json();
const download = async (click) => {
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 15000 }), click()]);
  return fs.readFileSync(await dl.path(), "utf8");
};
const csvRows = (csv) => csv.trim().split("\n").length - 1;

async function login(email, pw) {
  await page.goto(`${BASE}/login`);
  await page.fill("#login-email", email);
  await page.fill("#login-password", pw);
  await page.click('button[type="submit"]');
}

try {
  // ======================================================================== authentication
  area = "Authentication";
  await attempt("AUTH-1", "unauthenticated visit redirects to sign-in", async () => {
    await page.goto(`${BASE}/app-users`);
    await page.waitForURL(/\/login/, { timeout: 6000 });
    check("AUTH-1", "unauthenticated visit redirects to sign-in", true);
  });
  await attempt("AUTH-2", "wrong password shows an error and stays signed out", async () => {
    await login(adminEmail, "definitely-wrong");
    const shown = await waitText("Invalid credentials", 6000);
    check("AUTH-2", "wrong password shows an error and stays signed out", shown && page.url().includes("/login"));
  });
  await attempt("AUTH-3", "customer account is refused and its new session revoked", async () => {
    await login(custEmail, custPw);
    const shown = await waitText("not an administrator", 8000);
    const leftover = await page.evaluate(() => localStorage.getItem("faceshine_admin_token"));
    check("AUTH-3", "customer account is refused and its new session revoked", shown && !leftover, `token left: ${Boolean(leftover)}`);
  });
  await attempt("AUTH-4", "admin signs in and lands on the dashboard", async () => {
    await login(adminEmail, adminPw);
    await page.waitForURL(`${BASE}/`, { timeout: 10000 });
    token = await page.evaluate(() => localStorage.getItem("faceshine_admin_token"));
    check("AUTH-4", "admin signs in and lands on the dashboard", Boolean(token));
  });

  // ======================================================================== dashboard
  area = "Dashboard";
  await attempt("DASH-1", "30-day KPIs equal the overview API", async () => {
    await settle(2200);
    const o = await get("/admin/overview?days=30");
    const t = await bodyText();
    const expect = [money(o.sales.revenue, true), num(o.sales.orders), num(o.appUsers.total)];
    const missing = expect.filter((e) => !t.includes(e));
    check("DASH-1", "30-day KPIs equal the overview API", missing.length === 0, `expected ${expect.join(" | ")}; missing ${missing.join(", ")}`);
  });
  await attempt("DASH-2", "7-day range re-queries and shows the 7-day figures", async () => {
    await page.click('role=radio[name="7D"]');
    await settle(2200);
    const o = await get("/admin/overview?days=7");
    const t = await bodyText();
    check("DASH-2", "7-day range re-queries and shows the 7-day figures", t.includes(money(o.sales.revenue, true)) && t.includes("last 7 days"), money(o.sales.revenue, true));
  });
  await attempt("DASH-3", "push reach card equals the broadcast preview count", async () => {
    const p = await get("/admin/push/broadcast/preview");
    check("DASH-3", "push reach card equals the broadcast preview count", (await bodyText()).includes(num(p.recipients)), `${p.recipients} recipients`);
  });
  await attempt("DASH-4", "revenue KPI opens App orders", async () => {
    await page.locator("button", { hasText: "App revenue" }).first().click();
    await page.waitForURL(/\/app-sales/, { timeout: 5000 });
    check("DASH-4", "revenue KPI opens App orders", true);
  });

  // ======================================================================== analytics
  area = "Analytics and exports";
  await attempt("AN-1", "comparison strip equals the API (90 days)", async () => {
    await page.goto(`${BASE}/analytics`);
    await settle(2600);
    const o = await get("/admin/overview?days=90");
    const t = await bodyText();
    const exp = [num(o.appUsers.newInRange), num(o.sales.orders), money(o.sales.revenue), money(o.sales.aov), num(o.sales.customers)];
    const missing = exp.filter((e) => !t.includes(e));
    check("AN-1", "comparison strip equals the API (90 days)", missing.length === 0, `missing ${missing.join(", ")}`);
  });
  await attempt("AN-2", "daily CSV export: one row per day, totals match the API", async () => {
    const csv = await download(() => page.click('button:has-text("Export CSV")'));
    const o = await get("/admin/overview?days=90");
    const rows = csv.trim().split("\n").slice(1).map((l) => l.split(","));
    const rev = Math.round(rows.reduce((s, r) => s + Number(r[3]), 0) * 100) / 100;
    const ok = rows.length === o.series.length && csv.startsWith("date,new_app_users,app_orders,revenue_USD") && Math.abs(rev - o.series.reduce((s, d) => s + d.revenue, 0)) < 0.01;
    check("AN-2", "daily CSV export: one row per day, totals match the API", ok, `${rows.length} rows, revenue ${rev}`);
  });

  // ======================================================================== app users + giveaways
  area = "App users and giveaways";
  await page.goto(`${BASE}/app-users`);
  await settle(1500);
  const appSummary = await get("/admin/app-users/summary");
  await attempt("USR-1", "eligible total equals the API", async () => {
    check("USR-1", "eligible total equals the API", (await bodyText()).includes(num(appSummary.totalEligible)), appSummary.totalEligible);
  });
  await attempt("USR-2", "search narrows the list to the API's matches", async () => {
    await page.fill('input[aria-label="Search app users"]', "haddad");
    await settle(1200);
    const api = await get("/admin/app-users?q=haddad&limit=25");
    const rows = await page.locator("tbody tr").count();
    const allMatch = await page.evaluate(() => [...document.querySelectorAll("tbody tr")].every((r) => /haddad/i.test(r.textContent)));
    check("USR-2", "search narrows the list to the API's matches", rows === api.items.length && allMatch, `${rows} rows vs API ${api.items.length}`);
    await page.fill('input[aria-label="Search app users"]', "");
    await settle(1200);
  });
  await attempt("USR-3", "pagination shows the next page", async () => {
    const first = await page.locator("tbody tr").first().innerText();
    await page.click('button[aria-label="Next page"]');
    await settle(1000);
    const second = await page.locator("tbody tr").first().innerText();
    check("USR-3", "pagination shows the next page", first !== second && (await bodyText()).includes("26–"), "");
    await page.click('button[aria-label="Previous page"]');
    await settle(800);
  });
  let picked = [];
  await attempt("USR-4", "export of selected users contains exactly the selection", async () => {
    for (let i = 0; i < 3; i++) {
      await page.locator('tbody input[type="checkbox"]').nth(i).check();
      picked.push((await page.locator("tbody tr").nth(i).locator("td").nth(1).innerText()).split("\n").pop().trim());
    }
    const csv = await download(() => page.click('button:has-text("Export 3 selected")'));
    const emails = csv.trim().split("\n").slice(1).map((l) => l.split(",")[1]);
    check("USR-4", "export of selected users contains exactly the selection", emails.sort().join() === [...picked].sort().join(), emails.join(" "));
  });
  await attempt("GIV-1", "draw among the 3 selected picks one of them and is recorded", async () => {
    const before = (await get("/admin/app-users/giveaway/history")).length;
    await page.click('#giveaway button:has-text("Draw")');
    await page.click('[role="dialog"] button:has-text("Draw 1 winner")');
    await page.waitForSelector("[data-testid=giveaway-result]", { timeout: 10000 });
    const txt = await page.locator("[data-testid=giveaway-result]").innerText();
    const after = await get("/admin/app-users/giveaway/history");
    check("GIV-1", "draw among the 3 selected picks one of them and is recorded", picked.some((e) => txt.includes(e)) && txt.includes("of 3 participants") && after.length === before + 1, txt.replace(/\s+/g, " "));
  });
  await attempt("GIV-2", "winners CSV downloads with the winner", async () => {
    const csv = await download(() => page.locator("[data-testid=giveaway-result] button", { hasText: "CSV" }).click());
    check("GIV-2", "winners CSV downloads with the winner", csvRows(csv) === 1 && picked.some((e) => csv.includes(e)), csv.split("\n")[1]);
  });
  await attempt("GIV-3", "winner count above the pool is blocked in the UI", async () => {
    await page.fill("#giveaway-winners", "9");
    const disabled = await page.locator('#giveaway button:has-text("Draw")').isDisabled();
    check("GIV-3", "winner count above the pool is blocked in the UI", disabled && (await waitText("More winners than participants", 2000)));
    await page.fill("#giveaway-winners", "1");
  });
  await attempt("USR-5", "select all eligible + export downloads every eligible user", async () => {
    await page.click('button:has-text("Clear")');
    await page.click('button:has-text("Select all eligible")');
    const csv = await download(() => page.click(`button:has-text("Export all ${num(appSummary.totalEligible)}")`));
    check("USR-5", "select all eligible + export downloads every eligible user", csvRows(csv) === appSummary.totalEligible, `${csvRows(csv)} rows`);
    await page.click('button:has-text("Clear")');
  });

  // ======================================================================== loyalty
  area = "Loyalty";
  const stats = await get("/admin/loyalty/stats");
  const lUsers = await get("/admin/loyalty/users");
  await attempt("LOY-1", "overview figures equal the API", async () => {
    await page.goto(`${BASE}/loyalty`);
    await settle(1800);
    const t = await bodyText();
    const outstanding = lUsers.reduce((s, u) => s + u.totalPoints, 0);
    const exp = [num(stats.totalPointsIssued), num(stats.totalPointsRedeemed), num(outstanding)];
    check("LOY-1", "overview figures equal the API", exp.every((e) => t.includes(e)), exp.join(" | "));
  });
  await attempt("LOY-2", "leaderboard order equals the API top members", async () => {
    const names = await page.locator("ol li button span.block.truncate.font-medium").allInnerTexts();
    const exp = stats.topEarners.map((m) => m.name || m.email);
    check("LOY-2", "leaderboard order equals the API top members", names.slice(0, exp.length).join("|") === exp.join("|"), names.slice(0, 3).join(", "));
  });
  await attempt("LOY-3", "members tab: count, balance sort and search", async () => {
    await page.click('role=tab[name=/Members/]');
    await settle(800);
    const active = lUsers.filter((u) => u.totalEarned > 0 || u.totalSpent > 0);
    const countShown = (await bodyText()).includes(`of ${num(active.length)}`) || active.length <= 25;
    const balances = await page.locator("tbody tr td:nth-child(2)").evaluateAll((tds) => tds.map((t) => Number(t.innerText.replace(/,/g, ""))));
    const sorted = balances.every((b, i) => i === 0 || balances[i - 1] >= b);
    await page.fill('input[aria-label="Search members"]', active[0].email.slice(0, 8));
    await settle(500);
    const filtered = await page.locator("tbody tr[tabindex]").count();
    const expectFiltered = active.filter((u) => u.email.toLowerCase().includes(active[0].email.slice(0, 8).toLowerCase()) || (u.name ?? "").toLowerCase().includes(active[0].email.slice(0, 8).toLowerCase())).length;
    check("LOY-3", "members tab: count, balance sort and search", countShown && filtered === Math.min(25, expectFiltered), `${active.length} active; search ${filtered}/${expectFiltered}`);
    check("LOY-3b", "members sorted by balance, highest first", sorted && balances.length > 0, balances.slice(0, 5).join(","));
    await page.fill('input[aria-label="Search members"]', "");
  });
  await attempt("LOY-4", "member sheet balance equals the full-ledger balance", async () => {
    await page.locator("tbody tr").first().click();
    await page.waitForSelector("text=Ledger (latest 100)");
    await settle(800);
    const name = await page.locator('[role="dialog"] h2').first().innerText();
    const member = lUsers.find((u) => (u.name || u.email) === name.trim());
    const detail = await get(`/admin/loyalty/${member.id}`);
    const shown = await page.locator('[role="dialog"] .figure').first().innerText();
    check("LOY-4", "member sheet balance equals the full-ledger balance", Number(shown.replace(/,/g, "")) === detail.balance && detail.balance === member.totalPoints, `${shown} vs ${detail.balance}`);
    await page.keyboard.press("Escape");
  });

  // ======================================================================== accounts
  area = "Customer accounts";
  const users = await get("/admin/users");
  await attempt("ACC-1", "filter counts equal the database", async () => {
    await page.goto(`${BASE}/users`);
    await settle(1200);
    const admins = users.filter((u) => u.role === "ADMIN").length;
    const t = await bodyText();
    check("ACC-1", "filter counts equal the database", t.includes(`All ${num(users.length)}`) && t.includes(`Admins ${num(admins)}`), `${users.length} / ${admins}`);
  });
  await attempt("ACC-2", "admins filter shows only admins; email sort ascending", async () => {
    await page.click('role=radio[name=/Admins/]');
    await settle(400);
    const roles = await page.locator("tbody tr td:nth-child(3)").allInnerTexts();
    await page.click('role=radio[name=/^All/]');
    await page.click("thead >> text=Account");
    await settle(400);
    const emails = await page.locator("tbody tr td:first-child .font-medium").allInnerTexts();
    const asc = emails.every((e, i) => i === 0 || emails[i - 1].toLowerCase() <= e.toLowerCase());
    check("ACC-2", "admins filter shows only admins; email sort ascending", roles.every((r) => r.includes("Admin")) && asc, `${roles.length} admin rows`);
  });
  await attempt("ACC-3", "own and admin accounts cannot be deleted", async () => {
    await page.fill('input[aria-label="Search accounts"]', adminEmail.split("@")[0]);
    await settle(300);
    check("ACC-3", "own and admin accounts cannot be deleted", await page.locator("tbody tr").first().locator("button").isDisabled());
  });
  await attempt("ACC-4", "typed-email delete removes the account (and nothing else)", async () => {
    const target = "web.customer.8@example.test";
    const before = users.length;
    await page.fill('input[aria-label="Search accounts"]', target);
    await settle(300);
    await page.locator("tbody tr").first().locator("button").click();
    const del = page.locator('[role="dialog"] button:has-text("Delete account")');
    const lockedBefore = await del.isDisabled();
    await page.fill("#confirm-email", target);
    await del.click();
    await settle(1000);
    const after = await get("/admin/users");
    check("ACC-4", "typed-email delete removes the account (and nothing else)", lockedBefore && after.length === before - 1 && !after.some((u) => u.email === target), `${before} → ${after.length}`);
  });

  // ======================================================================== app orders
  area = "App orders";
  const salesSummary = await get("/admin/app-sales/summary");
  await attempt("ORD-1", "summary equals the API", async () => {
    await page.goto(`${BASE}/app-sales`);
    await settle(1800);
    const t = await bodyText();
    const exp = [num(salesSummary.totalOrders), money(salesSummary.averageOrderValue), num(salesSummary.uniqueCustomers)];
    check("ORD-1", "summary equals the API", exp.every((e) => t.includes(e)), exp.join(" | "));
  });
  await attempt("ORD-2", "payment filter and search match the API", async () => {
    await page.click('role=radio[name="Pending"]');
    await settle(800);
    const api = await get("/admin/app-sales?financialStatus=pending&limit=25");
    const rows = await page.locator("tbody tr[tabindex]").count();
    const emptyShown = api.items.length === 0 ? await waitText("No orders match", 2000) : true;
    await page.click('role=radio[name="All"]');
    await settle(600);
    const term = (await get("/admin/app-sales?limit=5")).items[3].customerEmail.split("@")[0];
    await page.fill('input[aria-label="Search orders"]', term);
    await page.keyboard.press("Enter");
    await settle(800);
    const s = await get(`/admin/app-sales?q=${encodeURIComponent(term)}&limit=25`);
    const sRows = await page.locator("tbody tr[tabindex]").count();
    const refunded = await get("/admin/app-sales?financialStatus=refunded&limit=25");
    check("ORD-2", "payment filter and search match the API", rows === api.items.length && emptyShown && sRows === s.items.length && s.items.length > 0, `pending ${rows}/${api.items.length}, search "${term}" ${sRows}/${s.items.length}, refunded in API ${refunded.items.length}`);
    await page.fill('input[aria-label="Search orders"]', "");
    await page.keyboard.press("Enter");
    await settle(800);
  });
  await attempt("ORD-3", "order drawer shows the API's items and total", async () => {
    const first = (await get("/admin/app-sales?limit=1")).items[0];
    const d = await get(`/admin/app-sales/${first.id}`);
    await page.locator("tbody tr").first().click();
    await page.waitForSelector("text=Open in Shopify");
    const t = await page.locator('[role="dialog"]').innerText();
    const items = Array.isArray(d.lineItems) ? d.lineItems : [];
    check("ORD-3", "order drawer shows the API's items and total", t.includes(money(Number(d.total))) && items.every((li) => t.includes(li.title)), `${items.length} items`);
    await page.keyboard.press("Escape");
  });
  await attempt("ORD-4", "CSV export has every app order", async () => {
    const csv = await download(() => page.click('button:has-text("Export CSV")'));
    check("ORD-4", "CSV export has every app order", csvRows(csv) === salesSummary.totalOrders, `${csvRows(csv)} rows`);
  });

  // ======================================================================== point-earning orders
  area = "Point-earning orders";
  const pOrders = await get("/admin/orders");
  await attempt("PTS-1", "list and totals equal the ledger", async () => {
    await page.goto(`${BASE}/orders`);
    await settle(1600);
    const t = await bodyText();
    const pts = pOrders.reduce((s, o) => s + Math.floor(o.total), 0);
    check("PTS-1", "list and totals equal the ledger", t.includes(num(pOrders.length)) && t.includes(num(pts)), `${pOrders.length} orders, ${pts} pts`);
  });
  await attempt("PTS-2", "order detail opens for a real (numeric) Shopify order id", async () => {
    await page.locator("tbody tr").first().click();
    await page.waitForURL(/\/orders\/\d+/, { timeout: 5000 });
    const ok = await waitText("points credited", 6000);
    const href = await page.locator('a:has-text("Open in Shopify")').getAttribute("href");
    check("PTS-2", "order detail opens for a real (numeric) Shopify order id", ok && /\/orders\/\d+$/.test(href ?? ""), href);
  });

  // ======================================================================== products / collections (Shopify read-only)
  area = "Shopify catalog (read-only)";
  await attempt("SHP-1", "products list, untracked stock shows —, Shopify links", async () => {
    await page.goto(`${BASE}/products`);
    await settle(3000);
    const rows = await page.locator("tbody tr").count();
    const stock = await page.locator("tbody tr td:nth-child(4)").allInnerTexts();
    const links = await page.locator('tbody a[aria-label^="Open"]').evaluateAll((as) => as.map((a) => a.href));
    check("SHP-1", "products list, untracked stock shows —, Shopify links", rows > 0 && stock.every((s) => s.trim() === "—") && links.every((h) => /\/products\/\d+$/.test(h)), `${rows} rows`);
  });
  await attempt("SHP-2", "product search and next page", async () => {
    const firstPage = await page.locator("tbody tr").first().innerText();
    const hasNext = !(await page.locator('button[aria-label="Next page"]').isDisabled());
    if (hasNext) {
      await page.click('button[aria-label="Next page"]');
      await settle(2500);
    }
    const second = await page.locator("tbody tr").first().innerText();
    await page.fill('input[aria-label="Search products"]', "serum");
    await settle(3000);
    const titles = await page.locator("tbody tr td:first-child .font-medium").allInnerTexts();
    const apiTitles = (await get("/admin/products?first=25&search=serum")).products.map((p) => p.title);
    check("SHP-2", "product search and next page", (!hasNext || firstPage !== second) && titles.length > 0 && titles.join("|") === apiTitles.join("|"), `${titles.length} results, next page ${hasNext ? "changed" : "n/a"}`);
  });
  await attempt("SHP-3", "collections grouped in tabs, search and copy handle", async () => {
    await page.goto(`${BASE}/collections`);
    await settle(2500);
    const tabs = await page.locator('[role="tab"]').count();
    await page.fill('input[aria-label="Find a collection"]', "serum");
    await settle(400);
    const titles = await page.locator("article h3").allInnerTexts();
    await page.locator('button[aria-label^="Copy handle"]').first().click();
    const clip = await page.evaluate(() => navigator.clipboard.readText());
    check("SHP-3", "collections grouped in tabs, search and copy handle", tabs >= 2 && titles.length > 0 && titles.every((t) => /serum/i.test(t)) && clip.length > 0, `${tabs} tabs, ${titles.length} found, copied ${clip}`);
  });
  await attempt("SHP-4", "no Shopify write was attempted (guard log)", async () => {
    const log = fs.readFileSync(path.join(PREVIEW_DIR, "backend.log"), "utf8");
    check("SHP-4", "no Shopify write was attempted (guard log)", !/REFUSED: Shopify mutation/.test(log));
  });

  // ======================================================================== wishlists
  area = "Wishlists";
  const wish = (await get("/admin/wishlist")).wishlist;
  await attempt("WSH-1", "figures and ranking equal the API", async () => {
    await page.goto(`${BASE}/wishlist`);
    await settle(1600);
    const counts = new Map();
    for (const w of wish) counts.set(w.productGid, (counts.get(w.productGid) ?? 0) + 1);
    const top = [...counts.values()].sort((a, b) => b - a);
    const shown = await page.locator("tbody tr td:nth-child(3)").evaluateAll((tds) => tds.map((t) => Number(/(\d+)/.exec(t.innerText)?.[1])));
    const t = await bodyText();
    check("WSH-1", "figures and ranking equal the API", t.includes(num(wish.length)) && shown.join() === top.slice(0, shown.length).join(), shown.slice(0, 5).join(","));
  });
  await attempt("WSH-2", "all-saves view and customer search", async () => {
    await page.click('role=radio[name="All saves"]');
    const someone = wish[0].user.name || wish[0].user.email;
    await page.fill('input[aria-label="Search wishlists"]', someone);
    await settle(400);
    const rows = await page.locator("tbody tr").allInnerTexts();
    check("WSH-2", "all-saves view and customer search", rows.length > 0 && rows.every((r) => r.includes(someone)), `${rows.length} rows for ${someone}`);
  });

  // ======================================================================== push
  area = "Push notifications (Expo mocked)";
  await page.goto(`${BASE}/push`);
  await settle(1500);
  const reach = await get("/admin/push/broadcast/preview");
  await attempt("PSH-1", "reach count equals the server", async () => {
    check("PSH-1", "reach count equals the server", (await bodyText()).includes(`Reaches ${num(reach.recipients)}`), reach.recipients);
  });
  await attempt("PSH-2", "bracketed template text blocks sending", async () => {
    await page.click('button:has-text("New arrival")');
    await page.click('button:has-text("Review and send to everyone")');
    check("PSH-2", "bracketed template text blocks sending", await waitText("Replace the [bracketed] template text", 3000));
  });
  await attempt("PSH-3", "broadcast: confirm shows server count, mocked send recorded in history", async () => {
    await page.fill("#push-title", "Verification broadcast");
    await page.fill("#push-message", "Functional verification in the isolated preview (mocked).");
    await page.click('role=radio[name="Message"]');
    await page.click('button:has-text("Review and send to everyone")');
    await page.waitForSelector('[data-testid="recipient-count"]', { timeout: 10000 });
    const count = await page.locator('[data-testid="recipient-count"]').innerText();
    await page.click('[role="dialog"] button:has-text("Send to")');
    await waitText("Verification broadcast", 10000);
    await settle(1200);
    const hist = await get("/admin/push/history?limit=5");
    const row = hist.find((r) => r.title === "Verification broadcast");
    check("PSH-3", "broadcast: confirm shows server count, mocked send recorded in history", count.includes(num(reach.recipients)) && row && row.totalCount === reach.recipients, count);
  });
  await attempt("PSH-4", "same content again requires explicit confirmation; cancel sends nothing", async () => {
    const before = (await get("/admin/push/history?limit=50")).length;
    await page.fill("#push-title", "Verification broadcast");
    await page.fill("#push-message", "Functional verification in the isolated preview (mocked).");
    await page.selectOption("#push-category", "promotion").catch(() => {});
    await page.click('button:has-text("Review and send to everyone")');
    await page.waitForSelector('[data-testid="recipient-count"]');
    await page.click('[role="dialog"] button:has-text("Send to")');
    const asked = await waitText("Send the same notification again?", 10000);
    await page.click('[role="dialog"] button:has-text("Cancel")');
    await settle(600);
    const after = (await get("/admin/push/history?limit=50")).length;
    check("PSH-4", "same content again requires explicit confirmation; cancel sends nothing", asked && after === before, `${before} → ${after}`);
  });
  await attempt("PSH-5", "delivery receipts check updates the history row", async () => {
    await page.locator('button:has-text("Check delivery")').first().click();
    check("PSH-5", "delivery receipts check updates the history row", await waitText("Delivery receipts updated", 8000));
  });
  await attempt("PSH-6", "single-customer test: device check, confirm, mocked send", async () => {
    const email = sql(`SELECT u.email FROM "User" u JOIN "DeviceToken" d ON d."userId"=u.id WHERE u."pushNotificationsEnabled" AND u.role='USER' AND u.email <> 'guest@faceshine.app' GROUP BY u.email HAVING count(*)=1 ORDER BY u.email LIMIT 1`);
    await page.fill('input[aria-label="Customer email"]', email);
    await page.click('button:has-text("Check devices")');
    const can = await waitText("Exactly one eligible device", 8000);
    await page.fill("#test-title", "Verification test");
    await page.fill("#test-body", "Single-device test (mocked).");
    await page.locator('button:has-text("Send test")').first().click();
    await page.locator('[role="dialog"] button:has-text("Send test")').click();
    const sent = await waitText("Accepted by Expo", 10000).then((ok) => ok || waitText("Sent", 1000));
    check("PSH-6", "single-customer test: device check, confirm, mocked send", can && sent, email);
  });
  await attempt("PSH-7", "product destination picker searches the storefront catalog", async () => {
    await page.click('role=radio[name="Product"]');
    await settle(1500);
    await page.fill("#push-product-search", "serum");
    await settle(2500);
    const n = await page.locator('[id^="push-product"] ~ * button, [data-testid="product-option"]').count().catch(() => 0);
    const t = await bodyText();
    check("PSH-7", "product destination picker searches the storefront catalog", /serum/i.test(t), `${n} options`);
  });
  await attempt("PSH-8", "Expo was mocked for every send (guard log)", async () => {
    const log = fs.readFileSync(path.join(PREVIEW_DIR, "backend.log"), "utf8");
    check("PSH-8", "Expo was mocked for every send (guard log)", /push MOCKED/.test(log) && !/exp\.host.*REFUSED/.test(log));
  });

  // ======================================================================== system, navigation, theme
  area = "System and navigation";
  await attempt("SYS-1", "API status operational in the preview environment", async () => {
    await page.goto(`${BASE}/settings`);
    const ok = await waitText("Operational", 8000);
    check("SYS-1", "API status operational in the preview environment", ok && (await bodyText()).includes("Local preview"));
  });
  await attempt("NAV-1", "every sidebar link opens its page", async () => {
    const links = await page.locator('aside nav a').evaluateAll((as) => as.map((a) => [a.getAttribute("href"), a.innerText.trim()]));
    const bad = [];
    for (const [href, label] of links) {
      await page.click(`aside nav a[href="${href}"]`);
      await page.waitForURL((u) => u.pathname === href, { timeout: 5000 }).catch(() => bad.push(label));
      await page.waitForSelector("h1", { timeout: 6000 }).catch(() => bad.push(label + " (no h1)"));
    }
    check("NAV-1", "every sidebar link opens its page", links.length === 11 && bad.length === 0, `${links.length} links; bad: ${bad.join(", ")}`);
  });
  await attempt("NAV-2", "Ctrl+K palette, unknown route, legacy redirect", async () => {
    await page.keyboard.press("Control+k");
    await page.fill('input[aria-label="Search pages"]', "wish");
    await page.keyboard.press("Enter");
    await page.waitForURL(/\/wishlist/, { timeout: 5000 });
    await page.goto(`${BASE}/nope`);
    const nf = await waitText("Page not found", 6000);
    await page.goto(`${BASE}/user-loyalty`);
    await page.waitForURL(/tab=members/, { timeout: 5000 });
    check("NAV-2", "Ctrl+K palette, unknown route, legacy redirect", nf);
  });
  await attempt("NAV-3", "theme choice persists across reloads", async () => {
    await page.click('role=radio[name="Dark"]');
    await page.reload();
    await settle(600);
    const dark = await page.evaluate(() => document.documentElement.dataset.theme);
    await page.click('role=radio[name="Light"]');
    check("NAV-3", "theme choice persists across reloads", dark === "dark");
  });

  // ======================================================================== session lifecycle
  area = "Authentication";
  await attempt("AUTH-5", "a session revoked on the server sends the browser back to sign-in", async () => {
    await page.goto(`${BASE}/`);
    await settle(800);
    await fetch(`${API}/auth/logout`, { method: "POST", headers: { Authorization: `Bearer ${token}` } });
    await page.goto(`${BASE}/app-users`);
    await page.waitForURL(/\/login\?expired=1/, { timeout: 8000 });
    check("AUTH-5", "a session revoked on the server sends the browser back to sign-in", await waitText("Your session ended", 4000));
  });
  await attempt("AUTH-6", "sign out ends the server session", async () => {
    await login(adminEmail, adminPw);
    await page.waitForURL(`${BASE}/`, { timeout: 10000 });
    const t2 = await page.evaluate(() => localStorage.getItem("faceshine_admin_token"));
    await page.click('button[aria-label="Sign out"] >> nth=0');
    await page.waitForURL(/\/login/);
    const r = await fetch(`${API}/admin/overview?days=7`, { headers: { Authorization: `Bearer ${t2}` } });
    check("AUTH-6", "sign out ends the server session", r.status === 401, `HTTP ${r.status}`);
  });
  await attempt("AUTH-7", "login rate limit blocks repeated failures (429)", async () => {
    let last = 0;
    for (let i = 0; i < 14; i++) {
      const r = await fetch(`${API}/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "ratelimit.probe@example.test", password: "wrong-password" }) });
      last = r.status;
    }
    check("AUTH-7", "login rate limit blocks repeated failures (429)", last === 429, `last status ${last}`);
  });

  area = "Console";
  check("CON-1", "no uncaught script errors during the run", consoleErrors.length === 0, consoleErrors.slice(0, 2).join(" | "));
} finally {
  await browser.close();
}

fs.writeFileSync(path.join(OUT, "verification-results.json"), JSON.stringify(results, null, 2));
const pass = results.filter((r) => r.status === "PASS").length;
console.log(`\n${pass}/${results.length} verification checks passed`);
