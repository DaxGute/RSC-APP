# Android migration progress

## Current task

Install a user-level Android toolchain (Node.js 22, JDK 17, SDK platform 36, build-tools 36.0.0, NDK 27.1.12297006, CMake 3.22.1, platform-tools, emulator, Google APIs system image) and project dependencies.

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
- Created `android-port` from clean `main`.
- Set the Android package id in `app.json`.
- Public Supabase key selection prefers `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and falls back to `EXPO_PUBLIC_SUPABASE_ANON_KEY`, without assuming a JWT shape.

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
