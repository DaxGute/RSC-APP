# Android migration progress

## Current task

`android-port` is on GitHub. The current release APK no longer requests device location, and Mapbox still draws the live map. A clean clone was rebuilt and launched; the steps and the files to copy off this computer are in `MIGRATION_HANDOFF.md`. Remaining gaps are Firebase push, Play signing, an iOS runtime check, and the within-hour arrow pulse.

## Baseline

- Branch: `android-port`
- Initial commit: `bd90c2dcc8831d0a77604ba4f221461287366897`
- `android-port` tracks `origin/android-port`. The verified APK size and checksum are in `BUILD_INSTRUCTIONS.md`.
- Package: `com.rscapp.metric`
- Windows Hypervisor Platform and Virtual Machine Platform: enabled
- `LongPathsEnabled`: 1
- Local `.env` is gitignored. Formats only: HTTPS Supabase URL, publishable key, public Mapbox `pk.` token

## Completed

- User-level Node 22.24.0, Temurin JDK 17.0.21.1, Android SDK 36, build-tools 36.0.0, NDK 27.1.12297006, CMake 3.22.1, platform-tools, and emulator.
- AVD `rsc_phone` booted with WHPX. `adb` device `emulator-5554`.
- `npm ci`, prebuild, and `assembleRelease` succeeded after setting `GRADLE_USER_HOME=C:\g`.
- First release APK launched with Metro stopped. Embedded bundle: `assets/index.android.bundle`.
- Map selection, timeline scrub to 2 a.m., YouTube WebView, local reminder without FCM, backgrounding, and an offline projection load were exercised. See `TEST_RESULTS.md`.
- The reminder modal saved Moderado on the device. It was still there after force-stop. A cold start with the radios off kept the reminder pin and omitted live sensors; turning the network back on restored them.
- Screen recording (not in Git, about 10.9 MB): `android-migration/evidence/rsc-tour.mp4`.
- A later pass on the restored APK, map then graph then education, is `android-migration/evidence/rsc-current.mp4` (about 0.9 MB, not in Git).
- A recording of the current release APK, map then graph then education then back to the map, is `android-migration/evidence/rsc-now.mp4` (732,848 bytes, not in Git).
- `bundleRelease` succeeded and was rebuilt to match the latest APK. The AAB is debug-signed and was not uploaded. Its manifest has no location permission. Desktop copy: `C:\Users\DaxGute\Desktop\Rise-AQI-1.5.4-android.aab` (68,318,382 bytes, SHA-256 `7BF38B9416017576EAB18AD655DE33D5E5F484BD1B0C9338461E0A2EB728851F`).
- Supabase publishable key is preferred and the legacy anon variable remains the fallback. Five unit tests passed. A live read succeeded with `@supabase/supabase-js` 2.103.0.

## Build status

Final release APK, including the local-reminder fallback. Reinstalled on `rsc_phone` with Metro stopped. Relaunch reused the anonymous session and the Spanish preference.

- Repo path: `C:\Users\DaxGute\Desktop\RSC-APP\android\app\build\outputs\apk\release\app-release.apk`
- Desktop copy: `C:\Users\DaxGute\Desktop\Rise-AQI-1.5.4-android.apk`
- Size: 115948793 bytes
- SHA-256: `BBF2BCFE6EE254EFCF6623A9223195E063220E564FE208CCA9B33E33C0EA4538`
- Variant: `assembleRelease`, ABIs `arm64-v8a` and `x86_64`, debug-keystore signature, embedded `assets/index.android.bundle`
- `aapt dump permissions` has no `ACCESS_FINE_LOCATION` or `ACCESS_COARSE_LOCATION`

`npx tsc --noEmit` and `npm test` (5 tests) passed on this branch. The launch smoke script cold-starts the installed APK and waits for the alert button and a zoom control. A sanitized release-build excerpt is `evidence/release-build.log`.

## Decisions

- Local builds only. No Play upload. No production schema or Edge Function changes.
- Gradle heap 2048m, 2 workers, short Gradle home `C:\g`.
- Android keeps a local alert if Expo push registration fails. iOS still rolls back.

## Problems encountered

- `sdkmanager` semicolon ids were split by the new `android` CLI. Packages were installed as `platforms/android-36` and similar slash ids.
- Ninja failed on a Gradle cache path longer than 260 characters. `GRADLE_USER_HOME=C:\g` fixed it.
- Earlier `git push` attempts stopped because Git could not prompt for a username. A later push of `android-port` succeeded. The branch tracks `origin/android-port`.
- Forecast wind arrows paint, then stay still. Feature updates, a new source id, and a style-expression band were each installed and compared. None of them changed the arrow pixels, so those experiments were removed and the previous APK was restored.
- An Android-only `MarkerView` band (wave above 0.55, at most 36 arrows) was built and installed. Frames two seconds apart, `evidence/69-pulse-a.png` and `evidence/70-pulse-b.png`, were byte-identical (`4B7A67D3C1790933BC210533C15D5C6A4C32A292AAECA5BAD087184952452F3A`). The source change was reverted.
- Mapbox's Android library added fine and coarse location. The app does not read device location. `plugins/withAndroidBuild.js` now removes both permissions at manifest merge. The rebuilt APK still showed sensors and the heatmap (`evidence/71-no-location.png`). The same anonymous session stayed signed in.
- On the education tab, Bueno expanded, the health slider changed the mortality and ER estimates, Privacidad opened Chrome, and Comentarios showed the no-mail fallback. Burlete Para Puertas played in the WebView, and Supuestos de apoyo expanded.
- The language switch goes from Spanish to English and back. The education copy follows it. The saved preference was left on Spanish.
- Live-map zoom in reaches street names such as Forbes Blvd, and zoom out returns to the airport view. Zooming out from the default frame does not widen past the South San Francisco bounds. Citation 1 opens Chrome.
- The graph's yearly PM2.5 chart rendered January through December. The December calendar legend showed 7 good days and 2 moderate days.
- Citation 1 reaches a ScienceDirect article URL in Chrome. The emulator was not given a Google account. The publisher's bot check blocked the article text.
- The education privacy link opens the GitHub `PRIVACY.md` page, including the June 2026 policy title and introduction.
- With no selection, Alerta shows the map-pick banner. Cancelling it returns to the normal map and does not save a reminder.
- Revoking notification permission and choosing a reminder band shows the Android system prompt. Don't allow was tapped, and the permission was granted again. No reminder was saved.
- A later timeline scrub to 2 a.m. showed a live estimate of 28.5 Moderado. `npm test` and `tsc --noEmit` passed again on this branch.
- January 2019 still loads from the month menu, with a daily chart and sensor dots. The language was switched to English during that check and then restored to Spanish. The map is back on Hoy.
- Graph sections 4 and 5 render on Android: the 2016–2025 AQI line and the five industry-impact bars. The map tab is in front again.
- `android-migration/scripts/android-smoke.ps1` passed again on the installed release APK.
- An empty hour on Hace 7 días shows the Datos insuficientes card. The map is back on Hoy.
- The reminder modal shows the 30m through 24h cooldown chips, with 1h selected. The leftover reminder was cleared, and the map callout was closed.
- A cold start still logs a publishable Supabase key and an existing session. Firebase still has no default options. The saved log redacts the user id. The map is on Hoy.
- `evidence/rsc-now.mp4` records that same APK moving from the map to the graph, to education, and back to the map.
- Hardware back from the graph tab leaves to the launcher. Reopening returns to the map.
- On Hace 7 días, 10 p.m. still has active sensor dots and 8 p.m. is an empty hour. The stale-sensor note was not shown. The map is back on Hoy.
- The launch smoke script now cold-starts the app and waits for the alert button and a zoom control. That check passed.
- After that cold start, the app used about 257 MB PSS. The release AAB and the desktop APK still match the recorded hashes.

## External blockers

- No `google-services.json`, FCM service account, or `EXPO_TOKEN`.
- No Play Console credentials or upload keystore.
- iOS runtime cannot be run here.

## Next recommended action

Add Firebase and an Expo access token when remote Android push is needed. Play publication still needs an upload keystore. The within-hour wind pulse still does not repaint on Android.
