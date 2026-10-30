# Report E — Release and Update Strategy

## 1. Current configuration (verified)

| Item | Value | Source |
|---|---|---|
| Expo SDK | 54.0.33 installed (`~54.0.33`); 9 packages behind SDK patch versions | `package.json`, `expo install --check` |
| React Native | 0.81.5, New Architecture on, Hermes on | `package.json`, `android/gradle.properties:38,42` |
| App version | `1.0.11` | `app.json`, `android/app/build.gradle:96` |
| iOS buildNumber | `14` | `app.json` |
| Android versionCode | `12` | `app.json`, `android/app/build.gradle:95` |
| runtimeVersion | **static string `"1.0.10"`** | `app.json:11` **and** `android/app/src/main/res/values/strings.xml:5` |
| Updates URL | `https://u.expo.dev/<projectId>` | `app.json`, `AndroidManifest.xml:23` |
| Update check | `ALWAYS` on launch, `LAUNCH_WAIT_MS 0`: the update downloads in the background and **applies on the next cold start** | `AndroidManifest.xml:20-22` |
| Build profiles | `development` (dev client, APK), `preview` (channel `preview`, internal), `production` (channel `production`, AAB, `autoIncrement`) | `eas.json` |
| Version source | `appVersionSource: "local"` | `eas.json` |
| Native projects | **`android/` committed** (EAS skips prebuild for Android); **no `ios/`** (iOS uses CNG from `app.json`) | git |
| Android SDK | min 24, target 36, compile 36 | RN gradle catalog |
| Expo-updates JS API | Not used (no `Updates.*` calls) | grep |

### Is OTA safe today? Yes, with one rule

There have been no `package.json` or `package-lock.json` changes since before 1.0.10, the installed native modules match the lockfile, and the only native diffs between 1.0.10 and HEAD are version numbers. So **the 1.0.10 binaries (iOS build 13 / Android versionCode 8) and the 1.0.11 binaries (iOS 14 / Android 12) share runtime `1.0.10` with identical native code**. An update published to runtime `1.0.10` on the `production` channel reaches both. The rule: an OTA must never include a JS change that depends on a new native module or native config.

Not verified: which EAS branch the `production` channel points to, and which updates were already published. Check with `eas channel:view production` and `eas update:list` (both need your login).

## 2. What can ship how

| Change type | OTA (EAS Update) | New iOS + Android build |
|---|---|---|
| JS/TS logic, screens, styles, copy, bundled images and fonts | ✅ | — |
| Calls to new backend endpoints (once the backend is deployed first) | ✅ | — |
| Adding or upgrading any package with native code (Sentry RN, `expo-secure-store`, `expo-image`, FlashList, Checkout Sheet Kit, most analytics SDKs, Expo patch versions such as `expo-updates`/`expo-notifications`) | ❌ | ✅ |
| `app.json` native fields: permissions, `infoPlist`, plugins, notification icon/colour, scheme, splash, `allowBackup` | ❌ | ✅ (on Android, edit `android/` directly or switch to CNG) |
| `runtimeVersion` policy change | ❌ | ✅ |
| Backend / admin / Shopify settings | n/a | n/a: deployed separately |

## 3. Every roadmap item, classified

| Roadmap ID | Item | OTA | Native build | Backend | Admin | Shopify | Verify first |
|---|---|:-:|:-:|:-:|:-:|:-:|:-:|
| 1.1 | Loyalty idempotency | | | ✅ | | | ✅ (duplicate query) |
| 1.2 | Loyalty lifecycle | | | ✅ | | ✅ webhooks | |
| 1.3 | Account deletion fix | | | ✅ | | | ✅ (dev-store test) |
| 1.4 | Migration safety | | | ✅ (config) | | | |
| 1.5 | Ship working-tree fixes | ✅ | | | | | ✅ (QA) |
| 1.6 | Guest push tokens | | | ✅ | | | |
| 1.7 | Backend logging and errors | | | ✅ | | | |
| 1.8 | Backend dependency fixes | | | ✅ | | | |
| 1.9 | Trust cart email only when authenticated | | | ✅ | | | |
| 1.10 | Redeem race | | | ✅ | | | |
| 1.11 | Release discipline | process | | | | | |
| 2.1 | Remove 3 s splash | ✅ | | | | | |
| 2.2 | Search debounce | ✅ | | | | | |
| 2.3 | Out-of-stock guard | ✅ | | | | | |
| 2.4 | Checkout reliability | ✅ | | ✅ | | | ✅ (thank-you URL) |
| 2.5 | Home endpoint + cache | ✅ | | ✅ | | | |
| 2.6 | FlatList + sized images | ✅ | | ✅ | | | |
| 2.7 | Shopify API version | | | ✅ | | | ✅ (staging) |
| 2.8 | Collection pagination | ✅ | | ✅ | | | |
| 2.9 | Admin KPIs | | | ✅ | ✅ | | |
| 2.10 | Hide dead admin features | | | | ✅ | | |
| 2.11 | Indexes, ledger pagination | | | ✅ | | | |
| 2.12 | Error leakage, env check, limiter | | | ✅ | | | |
| 2.13 | Debug logs, toasts | ✅ | | | | | |
| 2.14 | Push receipts and history | | | ✅ | ✅ | | |
| 2.15 | Remove legacy endpoints | | | ✅ | | | ✅ (usage logs) |
| 3.1 / 3.2 / 3.7 | Accessibility, feedback, visual polish | ✅ | | | | | |
| 3.3 | `expo-image` | | ✅ | | | | |
| 3.4 | Native checkout (Checkout Sheet Kit) | | ✅ | ✅ | | ✅ | ✅ |
| 3.5 | Notification icon, permissions | | ✅ | | | | |
| 3.6 | iPad decision | | ✅ | | | | ✅ |
| 4.1 | Loyalty redemption | ✅ | | ✅ | | ✅ scope | |
| 4.2 | Buyer identity at checkout | ✅ | | ✅ | | | |
| 4.3 | Analytics SDK | | ✅ (most SDKs) | | | | ✅ |
| 4.4 | Abandoned-cart reminders | ✅ | | ✅ | | | |
| 4.5 | Push segmentation | | | ✅ | ✅ | | |
| 4.6 | Predictive search | ✅ | | ✅ | | | |
| 4.7 | Back-in-stock | ✅ | | ✅ | | ✅ webhook | |
| 5.x | Tests, CI, staging, monitoring | — | 5.4, 5.5, 5.6, 5.10 | 5.2, 5.7, 5.9 | 5.9 | | |
| — | Sentry for mobile (B-H6), SecureStore + `allowBackup=false` (B-M6) | | ✅ | | | | |

## 4. How to avoid breaking installed versions

1. **Deploy the backend first, and keep it backward compatible.** Old binaries (1.0.10 and 1.0.11, without the OTA) keep calling the current endpoints and response shapes. Changes must be additive: new fields or endpoints, never renames or removals, until analytics show the old versions are gone. This applies to 1.1–1.3, 2.5 and 2.15.
2. **One runtime, one native fingerprint.** Before every `eas update`, confirm `git diff <last-native-build-tag> -- package.json package-lock.json app.json android/` shows no native change. If anything native changed, it is a store build.
3. **Bump runtimeVersion with every native build.** For the next native release (proposed 1.1.0), set the runtime to `1.1.0` in **both** `app.json` and `android/.../strings.xml`, or adopt `fingerprint` (5.5). After that, publish separate updates per runtime: fixes for old users to `1.0.10`, features to `1.1.0`.
4. **Feature-flag new backend dependencies.** If an OTA calls a new endpoint, ship the endpoint first. If you need a kill switch, gate the feature on a backend-provided config flag.
5. **Remember the two-launch delay.** With `LAUNCH_WAIT_MS 0`, the first cold start after a publish still runs the old bundle. Plan urgent fixes on the backend where possible.

## 5. Recommended pipeline

| Stage | What | Gate |
|---|---|---|
| 1. Branch and CI | PR to the release branch; CI runs `tsc`, lint, tests, audit, `prisma migrate diff` | Green CI |
| 2. Staging backend | Deploy the backend to staging with its own database and Shopify dev store | Smoke tests: login, PDP, cart → checkout URL, webhook replay (same webhook id twice → one ledger row) |
| 3. Preview OTA | `eas update --channel preview` to internal preview builds (runtime `1.0.10`) | QA checklist on one iOS and one low-end Android device |
| 4. Production backend | Render deploy, backward compatible | `/health`, error-rate dashboard flat for 30 min |
| 5. Production OTA, staged | `eas update --channel production` with a rollout percentage (start 10%), then raise to 50% and 100% over 24–48 h | Crash-free sessions (once Sentry exists), support tickets, App Sales trend |
| 6. Native releases | `eas build --profile production`, TestFlight + Play internal track → Play staged rollout (10/50/100%) + App Store phased release | Same as above, per store |

## 6. Rollback

- **OTA:** roll back the channel to the previous update (`eas update:rollback`, or republish the previous update group). Clients pick it up on the next launch cycle. Always tag the commit of every published update so the rollback target is clear.
- **Backend:** Render "rollback to previous deploy". Migrations must be expand/contract (add columns, deploy, backfill, then remove later) so a code rollback never needs a schema rollback.
- **Native:** you can't roll back a store binary. Halt the Play staged rollout or pause the App Store phased release, then fix forward with an OTA (if JS) or a new build.
- **Data:** before 1.1's backfill, take a manual Supabase backup and keep the de-duplication script reversible (move rows to an archive table rather than deleting them).
