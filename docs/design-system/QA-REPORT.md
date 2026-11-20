# Visual QA report — Luminance, first three screens

Date: 2026-11-20 · Branch `redesign/admin-premium` (local, not pushed) · Preview http://127.0.0.1:5180
against the isolated preview backend (PostgreSQL 5434, Expo mocked, Shopify read-only).

## What was verified (real Chromium renders)

| Check | Result |
|---|---|
| Dashboard, App orders, Push × light/dark × desktop 1440 / tablet 834 / phone 390 (`qa/*.png`) | 18/18 rendered, **0 px horizontal overflow, 0 console errors** (`qa/qa-results.json`) |
| Interaction states (`qa/states/*.png`) | **13/13** (`qa/states/states-results.json`) |
| — template chip pressed state, bracket validation inline, confirm dialog opens with real count and cancels without sending | pass, both themes |
| — focused table row opens the order with Enter; payment filter returns only refunded orders | pass, both themes |
| — phone: send button stays on screen above the tab bar while composing | pass, both themes |
| — reduced motion: ambient light static | pass |
| Full end-to-end regression (`preview/e2e.mjs`, all 13 pages, three viewports) | **66/66** after reseed |
| Admin unit tests / typecheck / lint | 19/19 · clean · clean |
| Production build | builds; API base is the live `faceshine.onrender.com` (loopback string present only in the preview guard); fonts bundled (15 woff2), no Google Fonts request |
| Unconverted pages in dark mode (Analytics, App users, Loyalty) | legible, 0 overflow, 0 errors (`qa/qa-legacy-results.json`) — layouts not yet redesigned |

## Defects found in screenshots and fixed

1. KPI tiles did not fill their grid cells (button elements shrink to content) → `w-full h-full`.
2. Performance and loyalty charts appeared empty at capture time — entrance animation started ~0.6s late →
   `animationBegin=0`, shorter durations; verified the path draws and the clip completes.
3. Loyalty / wishlist cards left dead space in the bottom row → chart flexes to fill; wishlist footnote.
4. Every right-aligned table cell was forced to mono (made "Check delivery" buttons mono) → mono only on figures.
5. Test-send email field collapsed to a sliver (`flex-1` in a column flex) → row layout.
6. "Not checked yet" wrapped in mono → sans, no-wrap, subtle.
7. Phone: payment filter chips cut off hard at the edge → fade mask; long KPI hint truncated → shorter copy.
8. Phone: live preview far below the fields → inline banner preview under the message (below xl).
9. Phone: sticky send bar + tab bar took ~⅓ of the screen → helper sentence hidden on phones (it is repeated in the confirm dialog).
10. Repeated logins hit the backend's auth rate limit during QA → capture scripts sign in once.

## Comparison

**Against professional SaaS standards** (Linear/Stripe/Vercel-class dashboards): one primary action per view;
consistent 4px rhythm; display/text/data type roles; status always shape + colour + text; keyboard paths for
rows, palette (Ctrl K), dialogs; focus visible everywhere; skeleton, empty and error states for every data
region; no fabricated numbers (count-ups animate between real values only).

**Against SKY CARGO** (the minimum benchmark):

| | SKY CARGO | FaceShine Luminance |
|---|---|---|
| Token depth | 252 light / 159 dark | full semantic set for both themes + legacy ink scale that inverts; type, radius, elevation, motion tokens |
| Dark mode | cobalt cockpit | warm night studio; the brand light glows instead of being painted |
| Motion | count-ups, spotlight, sheen | count-ups, spotlight, ambient key light, sliding indicators, spring panels — all reduced-motion safe |
| Density | ~20 boxes before the first table | App orders summary is one hairline strip; tables are dense mono with no extra chrome |
| Phone | responsive shrink | intentional phone layouts: tab bar, card lists instead of tables, inline preview, sticky send bar |
| Charts | two empty charts in its own audit | empty states written into each chart ("No revenue recorded in this period") |

## Known gaps (honest list)

- Eleven pages still use their previous layouts (themed, not redesigned): Analytics, App users, Loyalty,
  All accounts, Point-earning orders, Products, Product detail, Collections, Wishlists, System, Login.
- The JS bundle is 882 KB (270 KB gzip) in one chunk; route-level code splitting is a follow-up.
- Full-page captures show fixed/sticky UI (tab bar, send bar) mid-page; the viewport captures in `qa/states/` show the real placement.
- Contrast was designed to the stated ratios but not machine-audited (no axe run yet).
