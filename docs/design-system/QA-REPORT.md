# Visual and functional QA — Luminance, full admin

Dates: 2026-11-20 (first three screens) · 2026-11-21 (all remaining pages)
Branch `redesign/admin-premium` (local, not pushed) · Preview http://127.0.0.1:5180 against the isolated
preview backend (PostgreSQL 5434, Expo mocked, Shopify read-only). Nothing was deployed, merged or pushed.

## Summary of verification (real Chromium renders, final code)

| Check | Result |
|---|---|
| Every page × light/dark × desktop 1440 / tablet 834 / phone 390 (`qa/*.png`, 17 pages) | **102/102** rendered, **0 px horizontal overflow, 0 console errors** (`qa/qa-results.json`) |
| Interaction states (`qa/states/*.png`, `qa/states/states-results.json`) | **41/41** in both themes (Push, App orders, Analytics, Loyalty, App users phone/tablet/desktop, Accounts delete guard, Collections copy, Wishlists, Order detail, Login, reduced motion) |
| Full end-to-end regression (`preview/e2e.mjs`: sign-in rules, every page at three viewports, drawers, giveaway, typed-email delete, push validation, mocked broadcast + duplicate guard, phone nav, sign-out revokes token) | **66/66** after reseed (the 404 check now waits for its on-demand page chunk) |
| Admin unit tests / typecheck / lint | 19/19 · clean · clean |
| Production build | API base is only the live `faceshine.onrender.com`; no preview logins in the bundle; 15 self-hosted woff2, no Google Fonts; main chunk **~135 KB gzip** (was ~270 KB) — each page is its own chunk and the chart library (~99 KB gzip) loads only after sign-in |

## Page by page

Functional scope column = what was exercised in a browser, not only rendered. "Logic unchanged" means the
data calls, calculations, permissions and API parameters are byte-for-byte the previous ones; only markup changed.

| Page | Redesign | Phone layout | Functionally verified | Logic |
|---|---|---|---|---|
| **Login** | Night panel with rising key light and grid, display headline; lit sign-in; theme toggle on the page | Single column, brand mark, lit backdrop | Admin sign-in, customer account refused, wrong password error (e2e); submit enables only with both fields (states) | unchanged |
| **Dashboard** | (round 1) lit hero KPI, glowing chart, reach, loyalty, wishlist, activity, "Not measured" | Hero full width, 2-up KPIs | Range switch 7D/90D/12M, API error + retry, loading skeleton, no fabricated trend text (e2e) | unchanged |
| **Analytics** | Period-comparison strip (5 figures, real change chips; "No earlier data to compare" when the baseline is zero), 4 lit chart cards with empty states, glowing series, staggered entrance | Comparison 2-up, charts stacked | 12M switches to weekly buckets (states); CSV export unchanged | unchanged |
| **App users** | Summary strip, dense table (email-as-name when no name), sticky giveaway panel with participants figure, animated winners card, history | Selectable cards (whole row is the tap target), "select this page" row, **floating "N selected · Giveaway" bar** above the tab bar that scrolls to the draw panel (also on tablet) | Giveaway draws only among the 3 selected (e2e); 2 selected → 2 participants, confirm cancels without drawing (states); bar placement and scroll (states, phone + tablet) | unchanged |
| **Loyalty – overview** | Points-economy strip + redemption meter, leaderboard with ranks and balance meters, "All members" link | Leaderboard keeps rank, name, orders, points | Renders, links to members | unchanged |
| **Loyalty – members** | Sortable mono table, keyboard-openable rows | Cards with balance, earned/redeemed chips, sort switch (Balance / Recent) | Member drawer with ledger (e2e), opened by keyboard Enter (states) and by tap on phone (states); Escape closes (e2e) | unchanged |
| **Loyalty – member sheet** | Lit balance hero, earned/redeemed, ledger with direction icons | Full-height sheet | as above | unchanged |
| **All accounts** | Dense table, role badges, short record id, guarded delete | Cards; delete shown only where allowed, with the reason otherwise | Own/admin delete disabled, delete only after typing the exact email, account removed (e2e); mismatched email flagged + button disabled, cancel (states) | unchanged |
| **App orders** | (round 1) summary strip, payment filter, redesigned drawer | Cards + bottom sheet | Drawer + Shopify link (e2e); keyboard row, refunded filter (states) | unchanged |
| **Point-earning orders** | Summary strip (orders, value, points — points use the backend rule ⌊total⌋ shown per row before), mono table | Cards with points chip | Row opens the detail page (states) | unchanged |
| **Order detail** | Lit total hero, points-credited pill, customer block, ledger facts, Shopify id | Stacked | Opened from the list (states) | unchanged |
| **Products** | Mono prices, stock thresholds as badges (unchanged thresholds), Shopify links | Cards linking to Shopify with status + stock | Renders live catalog, cursor paging controls (e2e pages) | unchanged |
| **Product link page** (`/products/:id`) | Lit explainer card with back + Shopify actions | — | Renders (captures) | unchanged |
| **Collections** | Lit cards, image strip with hover zoom, product list, **copy-handle chip** (clipboard only, no server call) | 1 column | Copy puts the handle on the clipboard and confirms with a toast (states) | grouping unchanged |
| **Wishlists** | Demand strip, ranked table with meters (#1 lit), "All saves" view with thumbnails, link to Push composer | Ranked cards with meters; saves as cards | View switch (states) | unchanged |
| **Push composer** | (round 1) steps, live and inline preview, reach, sticky send bar | Sticky send bar above tab bar | Validation, real recipient count, mocked send, duplicate guard (e2e) | unchanged |
| **System & settings** | API status hero (live dot, round-trip ms), session card with avatar, ownership table with column headers, dashed note | Stacked, status line wraps | Sign out ends the server session (e2e) | unchanged |
| **Not found** | Lit 404 card with back action | — | Unknown route shows it inside the shell (e2e) | unchanged |

## Defects found in screenshots and fixed (this round)

1. Analytics charts looked empty at capture time — the paths existed (probed: 31/2/44/42 elements) but the
   staggered entrance had not finished; capture wait raised to 3 s. Not a product defect.
2. App users "Last updated" column clipped at 1440 px next to the giveaway rail → column shown from 2xl only
   (the date joined stays), shorter "Linked" badge in the table.
3. App users rows without a name showed a lone "—" → the email becomes the primary line.
4. Phone App users: the draw panel sat below 25 rows → floating selection bar with a Giveaway jump.
5. Analytics revenue tile wrapped "no earlier data" under the figure → moved to the hint line.
6. System status line truncated the check time on phones → wraps.
7. Order detail title in mono read as code, and the customer appeared twice → display title, one customer block.
8. `buttonClass` in the component file broke Fast Refresh lint → moved to `ui/buttonStyles.ts`.

Round 1 defects (first three screens) are listed in git history of this file (commit `64bff1c`).

## Comparison

**SaaS standards** (Linear / Stripe / Vercel-class): one primary action per view; consistent 4px rhythm;
display / text / data type roles everywhere; status = shape + colour + text; every table row with an action is
keyboard-reachable; skeleton, empty and error states for every data region; no fabricated numbers (count-ups
animate between real values only); per-route code splitting.

**SKY CARGO** (minimum benchmark): every page now uses the same strip → table → detail grammar instead of a
grid of boxes; phone layouts are designed (cards, sheets, floating bars), not shrunk tables; dark mode is a
first-class theme on all 17 pages, verified by capture.

## Known gaps (honest list)

- Full-page captures show fixed UI (sidebar, tab bar) mid-page; the viewport captures in `qa/states/` show real placement.
- Contrast was designed to the stated ratios but not machine-audited (no axe run yet).
- Products thumbnails and wishlist prices come from fixture data in the preview (many fixture products have no image, prices without currency) — the live catalog will look fuller.
- Bundle: main chunk 415 KB minified (React, router, framer-motion, shell, login); the shared chart chunk is 329 KB minified and is fetched after sign-in. Both are under Vite's 500 KB advisory.
