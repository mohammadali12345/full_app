# FaceShine Admin — "Luminance" design system

Approved direction: **B · Luminance** with **A · Formula** data discipline (see `docs/design-direction/concepts.html`).

> Light is the brand. Surfaces are warm and lit, not decorated; the FaceShine yellow appears as *light*
> exactly where attention belongs — the active place, the key figure, the primary action, live state.
> Tables, forms and lists follow Formula: mono tabular figures, hairlines instead of boxes, dense rows.

Status (2026-11-21): **every admin page** is on the system: Login, Dashboard, Analytics, App users, Loyalty
(overview, members, member sheet), All accounts, App orders, Point-earning orders and order detail, Products,
Product link page, Collections, Wishlists, Push composer, System & settings, and Not found. Pages load per route
(code-split); the chart library is fetched only after sign-in.

## Files

| Area | File |
|---|---|
| Tokens (colour, type, radius, elevation, motion, patterns) | `faceshine-admin/src/index.css` |
| Motion tokens for framer-motion | `src/ui/motion.ts` |
| Theme runtime (preference, apply, no-flash) | `src/ui/theme.ts`, `ThemeProvider.tsx`, `themeContext.ts`, inline script in `index.html` |
| Chart palette per theme | `src/ui/chartTheme.ts` (`useChartTheme()`) |
| Components | `src/ui/primitives.tsx`, `Table.tsx`, `KpiCard.tsx`, `charts.tsx`, `Dialog.tsx`, `Toast.tsx`, `CountUp.tsx`, `useSpotlight.ts` |
| Button look for links (`<Link>`, `<a>`) | `src/ui/buttonStyles.ts` (`buttonClass(variant, size)`) |
| Shell (+ route-level `Suspense` fallback) | `src/layout/AppShell.tsx`; lazy routes in `src/App.tsx` |

## Tokens

All colours are CSS variables switched by `data-theme` on `<html>`; Tailwind utilities read them, so
components need no `dark:` variants.

### Colour (semantic)

| Token (utility) | Light | Dark | Use |
|---|---|---|---|
| `canvas` | #f6f3ec | #0e0d0a | page background |
| `surface` | #fffefb | #16140f | cards, tables |
| `raised` | #ffffff | #1c1a13 | inputs, dialogs, popovers |
| `sunken` | #f3efe5 | #121109 | table header, insets, tracks |
| `hover` / `selected` | #faf6ea / #fff6cf | #1d1a12 / #2a2412 | row hover / selection |
| `line` / `line-soft` / `line-strong` | #e6e0d2 / #efeadf / #d0c7b0 | #2a2619 / #211e15 / #4a4128 | hairlines |
| `fg` | #17150f | #f4f0e4 | primary text |
| `fg-muted` | #5f5b51 | #b3ad9c | secondary text |
| `fg-subtle` | #6e695d | #968f7e | meta, labels (≥4.5:1 on surface) |
| `fg-faint` | #a29c8e | #6b6656 | placeholders, disabled only |
| `inverse` / `on-inverse` | ink / warm white | warm white / ink | strong neutral controls |
| `accent` | #866500 | #ffd92e | brand as text (deep gold in light) |
| `brand-500` | #fcd913 | #fcd913 | the light source (never body text on light) |
| `on-brand` | #1b1600 | #1b1600 | text on yellow |
| `side`, `side-fg`, `side-muted`, `side-line` | warm night | deeper night | sidebar, tab bar |
| `success/warning/danger/info-50/500/700` | tint / solid / text | dark tint / solid / light text | status |

The legacy `ink-50…950` scale still exists for unconverted pages and **inverts in dark mode**
(900 is always the strongest foreground). New code uses the semantic tokens.

### Type

| Role | Family | Notes |
|---|---|---|
| Display, page titles, KPI figures | Bricolage Grotesque (variable, optical size) | `.display`, `.figure` |
| UI text | Inter (variable) | body 13.5px |
| Data: IDs, money in tables, dates, counters | JetBrains Mono (variable) | `.num` (tabular) |
| Eyebrows, group labels, table headers | JetBrains Mono, 10.5px, uppercase, +0.08em | `.label-caps` |

Scale (`text-*`): 2xs 10.5 · xs 11.5 · sm 12.5 · base 13.5 · md 14.5 · lg 16 · xl 19 · 2xl 24 · 3xl 30 · 4xl 38 · 5xl 48.
Fonts are **self-hosted** via `@fontsource-variable/*` (OFL, CSS + woff2 only, no runtime JS) — no request to
Google Fonts, works offline and under a strict CSP.

### Spacing, radius, breakpoints

- Spacing: Tailwind 4px grid. Card padding 16 (phone) / 20 (≥sm); section gaps 16 / 20; page bottom
  padding leaves room for the phone tab bar.
- Radius: xs 5 · sm 7 · md 9 · lg 12 (cards) · xl 16 (sheets, palette) · 2xl 22.
- Breakpoints: sm 640 · md 768 (tables replace phone card lists) · lg 1024 (sidebar appears, tab bar hides) · xl 1280 · 2xl 1536.

### Elevation (theme-aware)

`shadow-xs` (controls) · `shadow-card` (resting card: inner top highlight + warm soft drop) ·
`shadow-lift` (hovered interactive card; in dark adds a faint gold rim) · `shadow-pop` (menus, toasts) ·
`shadow-dialog` · `shadow-glow` (lit focus/primary).

### Motion

| Token | Value | Use |
|---|---|---|
| `--dur-micro` / `DUR.micro` | 90ms | press, exit of page |
| `--dur-fast` | 150ms | hover colour, toggles |
| `--dur-base` | 240ms | entrances, page transition |
| `--dur-slow` | 360ms | theme cross-fade, spotlight fade |
| `--ease-out` | cubic-bezier(.2,.8,.2,1) | default |
| `SPRING.indicator` | stiffness 520 / damping 42 | sliding indicators (nav rail, segmented, tabs, chips) |
| `SPRING.panel` | 380 / 38 | dialogs, drawers, toasts |
| `stagger` | 45ms | card groups on first load |

Reduced motion: `MotionConfig reducedMotion="user"` + a global CSS rule collapse all transitions and
animations; the spotlight listener is never attached; `CountUp` shows final values immediately.

## Signature effects (all cheap: CSS gradients + transforms, no WebGL, no new animation library)

1. **Ambient key light** — a large radial glow behind the content drifting over 22s (`.ambient`, transform only).
2. **Lit surfaces** — `.lit` cards catch a specular highlight under the pointer (`useSpotlight`: one passive
   listener, ≤1 style write per frame, disabled on touch and reduced motion).
3. **Hero key light** — `.lit-hero` lights the single most important figure of a view from the top-right.
4. **Lit navigation** — the active nav item is lit (gold rail with glow, sliding between items).
5. **Glowing data line** — `.chart-glow` on the primary series.
6. **Count-up figures** — real values animate from the previous real value (never invented in-between data).

## Components (states)

| Component | Variants / states |
|---|---|
| `Button` | primary (lit gold) · inverse · secondary · ghost · danger; sm/md/lg; hover, active (1px press), focus-visible ring, disabled, loading (`aria-busy`) |
| `IconButton` | hover, focus, disabled |
| `Badge` | neutral, success, warning, danger, info, brand, dark; `dot`; `live` (pulsing, reduced-motion safe) |
| `Card` | `lit`, `hero`, `padded` |
| `CardHeader` / `PageHeader` | eyebrow, title, description, actions; wrap on narrow widths |
| `Input` / `Textarea` / `Select` | rest, hover, focus (lit ring), invalid (`aria-invalid`), disabled |
| `Field` | label, `aside` (e.g. `Counter`), hint, error (icon + text) |
| `Counter` | neutral → warning at 85% → danger at 100% |
| `Segmented` | sliding pill, `mono` option labels, full-width on phones |
| `Tabs` | lit sliding underline, counts |
| `Meter` | neutral / `lit`, animated fill |
| `Stat` | label-caps + display figure + hint (stat strips separated by hairlines) |
| `KpiCard` | default / `hero`, change chip (real comparison only), sparkline, loading skeleton, clickable lift |
| `TableFrame` + `Th/Tr/Td` | dense 44px rows, mono figures, sortable headers, focusable rows (Enter/Space open), selected, skeleton rows, empty, error |
| `MobileList` / `MobileRow` / `MobileSkeleton` | phone card layout used instead of tables below md |
| `Pagination` | mono range, prev/next |
| `Dialog` / `Drawer` | spring entrance, blur scrim, focus trap, Escape, non-dismissable while sending |
| `Toast` | success / error / info, sits above the phone tab bar |
| `EmptyState` / `ErrorState` / `Skeleton` | lit empty icon, retry |
| `ThemeSwitch` (shell) | light / dark / system |

## Responsive rules

- **Desktop (≥1024)**: fixed night sidebar, sticky translucent header, content max 1440.
- **Tablet (768–1023)**: drawer navigation + phone tab bar; tables shown; KPI grid 3-up with the hero full width.
- **Phone (<768)**: tab bar for the four most-used destinations + search; tables become card lists
  (no sideways scrolling); KPI hero full width, others 2-up; the Push composer has an inline banner
  preview and a sticky send bar above the tab bar.

## Theme

Light / Dark / System, stored per browser (`localStorage["fs-admin-theme"]`). An inline script in
`index.html` applies it before first paint (no flash). Switching cross-fades colours once (skipped for
reduced motion). The header button toggles light/dark; the sidebar has the three-way switch.

## QA

See `QA-REPORT.md`. Re-run captures with `node preview/shots.mjs` and `node preview/shots-states.mjs`
(preview stack must be running; both are read-only).
