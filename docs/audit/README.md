# FaceShine Production Audit — October 2026

**Audit date:** 2026-10-30
**Scope:** mobile app (`shopifyApp/`), backend (`faceshine-backend/`), admin dashboard (`faceshine-admin/`), Prisma schema and migrations, Expo/EAS and Android native configuration.
**Mode:** read-only. No source code, dependency, database, Shopify, EAS or production-API changes were made. The only files written are the ones in this folder.

| Report | File |
|---|---|
| A — Executive Assessment | [A-executive-assessment.md](A-executive-assessment.md) |
| B — Detailed Technical Audit | [B-technical-audit.md](B-technical-audit.md) |
| C — Feature-by-Feature Ratings | [C-feature-ratings.md](C-feature-ratings.md) |
| D — Improvement Roadmap | [D-improvement-roadmap.md](D-improvement-roadmap.md) |
| E — Release and Update Strategy | [E-release-update-strategy.md](E-release-update-strategy.md) |
| F — Recommended Next Development Phase | [F-next-phase.md](F-next-phase.md) |
| Dashboard (all reports in one page) | [index.html](index.html) |

## Code baseline

| Baseline | What it is | Confidence that it is "production" |
|---|---|---|
| **HEAD** `c2d3c0e` on `backup-before-final-build` | Last commit (2026-10-15). 12 commits ahead of `master`, which is stale (2026-04-26, before 1.0.10). | **Mobile:** high. No mobile commit exists after `4f4256c` (2026-08-18), the commit that set version 1.0.11 / build 14 / versionCode 12, so the mobile code in HEAD matches the 1.0.11 store binary. Whether an OTA update was later published from uncommitted code **cannot be verified** without EAS access. **Backend:** unknown. Depends on what Render deployed. |
| **Working tree** | 75 modified files and 6 untracked files (+1,932 / −786 lines). In the mobile app: 31 files (forgot-password screen, signup and auth rework, retry policy fix, money formatting, search rewrite, recompressed banners). In the backend: only a cosmetic `app.ts` change plus a `tsconfig` module change; the remaining modified backend files are compiled `dist/`. | **Not production.** It has no commit, so it cannot be deployed reproducibly. |

Every finding in Report B is tagged **[HEAD+WT]** (in both baselines), **[HEAD only]** (fixed in the working tree, still live in production) or **[WT only]**.

## Verification legend

- **Confirmed**: proven by reading the code, or by a check that was run.
- **Probable**: strong code evidence, but needs a device or staging run to prove the runtime effect.
- **Risk**: a plausible failure mode that has not been shown to occur.
- **Unverified**: cannot be assessed without devices, production data or service access.

## Checks that were run (all read-only)

| Check | Result |
|---|---|
| `tsc --noEmit`: mobile, backend, admin | **Pass** for all three (0 errors) |
| `eslint .`: admin | **16 problems** (15 errors, 1 warning): 13× `no-explicit-any`, 1× **`rules-of-hooks`** (`pages/Push.tsx:449`, a function named `useTemplate` called in a callback), 1 unused var, 1 missing effect dependency |
| `eslint`: mobile and backend | Not run. Neither project has an ESLint config. |
| `npm audit`: mobile | 47 advisories (2 critical, 24 high, 8 moderate, 13 low). Almost all are transitive build/dev tooling (`tar`, `shell-quote`, `node-forge`, `xmldom`…). Direct ones: `expo-router` (via `query-string`/`decode-uri-component`), `postcss`, and `react-native-snap-carousel`, which is installed but not imported anywhere. |
| `npm audit`: backend | 15 advisories (1 critical, 12 high). Runtime-relevant: **`jws`** (HMAC verification flaw, used by `jsonwebtoken`), **`proxy-addr`** (critical, IP spoofing with `trust proxy`), `body-parser`, `path-to-regexp`, `zod`. Non-breaking fixes are available for all of them except `prisma`, which needs a major version. |
| `npm audit`: admin | 23 advisories (1 critical, 16 high). Direct: `axios`, `react-router-dom`, `vite`. Fixes available. |
| `expo install --check` | 9 Expo packages are behind their SDK 54 patch versions (`expo` 54.0.33 → 54.0.37, `expo-updates` 29.0.16 → 29.0.20, `expo-notifications`, `expo-router`…). These patches contain native code, so they can only ship in a new store build. |
| `expo-doctor` | **Not run.** It is not installed locally, and running it would download a package. |
| `expo config --type public` | Resolved runtimeVersion `1.0.10`, version `1.0.11`, iOS build `14`, Android versionCode `12` |
| Native dependency parity, 1.0.10 → HEAD → working tree | `package.json` and `package-lock.json` have no changes since before 1.0.10. Installed native modules match the lockfile. |
| Automated tests | **None exist** in any project (`npm test` is the `echo "Error: no test specified"` stub). There is no CI (`.github/` is absent). |

## Not verified (needs access the audit did not have)

- Real startup time, frame rate, memory and low-end Android behaviour (no device runs).
- Production database contents, such as the actual number of duplicate loyalty rows. A read-only SQL query for this is in Report B.
- Shopify webhook subscriptions and API version configured on the live store and backend.
- EAS update history, channels and branches, and which update each installed build is running.
- Render plan (cold starts), backups and Supabase point-in-time recovery.
- Visual design quality on real screens. This audit reviewed code, not screenshots.
