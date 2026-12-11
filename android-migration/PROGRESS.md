# Android migration progress

## Current task

Compile the release APK (`assembleRelease`) for `arm64-v8a` and `x86_64`.

## Baseline

- Branch: `android-port`
- Initial commit (same as `origin/main` at branch creation): `bd90c2dcc8831d0a77604ba4f221461287366897`
- Package id: `com.rscapp.metric`
- Windows Hypervisor Platform: enabled
- Virtual Machine Platform: enabled
- `LongPathsEnabled`: 1
- Local `.env` is present and gitignored. Key formats were checked without recording values: Supabase URL is HTTPS, the anon variable holds a publishable key, and the Mapbox variable holds a public `pk.` token.

## Completed

- Verified the post-reboot Windows configuration.
- Created `android-port` from clean `main`. First checkpoint commit: `28b2959963458b41b441091ad819ffc7cbc0ace7`.
- Set the Android package id in `app.json`.
- Public Supabase key selection prefers `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and falls back to `EXPO_PUBLIC_SUPABASE_ANON_KEY`, without assuming a JWT shape. Unit tests passed (5/5).
- A live read of `purple_air` with the publishable key returned one row. `@supabase/supabase-js` 2.103.0 accepts that key without a library upgrade.
- Installed Node v22.24.0, npm 10.9.9, Temurin JDK 17.0.21.1, Android platform 36, build-tools 36.0.0, NDK 27.1.12297006, CMake 3.22.1, platform-tools, emulator, and the Android 36 Google APIs x86_64 system image.
- `npm ci` installed 828 packages.
- `npx expo prebuild --platform android` generated `android/` (gitignored). Package `com.rscapp.metric`.
- Created AVD `rsc_phone` (Pixel 6, API 36, 1536 MB RAM, 2 cores). Not booted yet, so Gradle can use the RAM.
- Gradle is limited to 2 workers and a 2048m heap via `plugins/withAndroidBuild.js`. Native ABIs are `arm64-v8a` and `x86_64`.

## Remaining

- Finish toolchain install and `npm ci`.
- Prebuild, compile, install, and launch on an emulator.
- Verify feature parity and produce a standalone release APK.
- Notification credentials, Play readiness, docs, and push the branch.

## Decisions

- Local builds only. No EAS cloud builds and no store submission.
- User-level toolchain under `%LOCALAPPDATA%` so admin installers are unnecessary.
- Gradle heap 2048m and at most 2 workers. Emulator RAM capped near 2 GB for this 16 GB machine.
- Generated `android/` and `ios/` stay gitignored. Durable Android settings live in Expo config.
- Production Supabase, remote EAS env, and iOS notification setup are unchanged.

## Problems encountered

None yet.

## External blockers

- No Expo access token, `google-services.json`, or FCM service account. Remote push delivery stays blocked. Local notification code can still be implemented.
- No Google Play Console credentials.
- iOS runtime cannot be executed on this Windows machine.

## Next recommended action

Finish the toolchain install, run `npm ci`, then `npx expo prebuild --platform android` and a debug build.
