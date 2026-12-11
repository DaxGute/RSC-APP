# Android migration progress

## Current task

Push is blocked on GitHub authentication. A low map pin now keeps the callout above the timeline. Remaining gaps are Firebase push, Play signing, an iOS runtime check, and the one-line Spanish callout title.

## Baseline

- Branch: `android-port`
- Initial commit: `bd90c2dcc8831d0a77604ba4f221461287366897`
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
- Screen recording (not in Git, about 10.9 MB): `android-migration/evidence/rsc-tour.mp4`.
- `bundleRelease` succeeded and was rebuilt to match the latest APK. The AAB is debug-signed and was not uploaded. Desktop copy: `C:\Users\DaxGute\Desktop\Rise-AQI-1.5.4-android.aab` (68,318,408 bytes, SHA-256 `6C4227D782D35D41C5452BE6710C8463A6BDC5D4E1F77ECDC415A58247BBAD36`).
- Supabase publishable key is preferred and the legacy anon variable remains the fallback. Five unit tests passed. A live read succeeded with `@supabase/supabase-js` 2.103.0.

## Build status

Final release APK, including the local-reminder fallback. Reinstalled on `rsc_phone` with Metro stopped. Relaunch reused the anonymous session and the Spanish preference.

- Repo path: `C:\Users\DaxGute\Desktop\RSC-APP\android\app\build\outputs\apk\release\app-release.apk`
- Desktop copy: `C:\Users\DaxGute\Desktop\Rise-AQI-1.5.4-android.apk`
- Size: 115948833 bytes
- SHA-256: `1F5D9CAABD84A4A00980C4BB28188F0AEB065259883F965117F5DEB3CA8A0EBB`
- Variant: `assembleRelease`, ABIs `arm64-v8a` and `x86_64`, debug-keystore signature, embedded `assets/index.android.bundle`

`npx tsc --noEmit` passed. `npm test` passed (5 tests).

## Decisions

- Local builds only. No Play upload. No production schema or Edge Function changes.
- Gradle heap 2048m, 2 workers, short Gradle home `C:\g`.
- Android keeps a local alert if Expo push registration fails. iOS still rolls back.

## Problems encountered

- `sdkmanager` semicolon ids were split by the new `android` CLI. Packages were installed as `platforms/android-36` and similar slash ids.
- Ninja failed on a Gradle cache path longer than 260 characters. `GRADLE_USER_HOME=C:\g` fixed it.
- `git push` does not complete. With prompts disabled it asks for a GitHub username. With the credential manager enabled it waits and never opens a connection to GitHub. Local commits are intact.

## External blockers

- No `google-services.json`, FCM service account, or `EXPO_TOKEN`.
- No Play Console credentials or upload keystore.
- iOS runtime cannot be run here.

## Next recommended action

Sign in to GitHub in GitHub Desktop or Git Credential Manager, then run `git push -u origin android-port` from this repo. The local branch has not been pushed.
