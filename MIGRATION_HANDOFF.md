# Migration handoff

This file is the starting point on a new computer. It does not depend on the previous chat or on this machine.

## Final branch and commit

| Item | Value |
|---|---|
| Repository | https://github.com/DaxGute/RSC-APP.git |
| Branch | `android-port` |
| Do not merge | Leave `main` at `bd90c2dcc8831d0a77604ba4f221461287366897` |
| Instructions commit | `a5b09145f7e23d688b98a023dda7a1cad3a31cef` |
| Tip commit | The next commit on `android-port`, subject `Record the handoff commit hash in the migration document.` Check out that tip. `git rev-parse HEAD` should show it, and its parent should be `a5b09145f7e23d688b98a023dda7a1cad3a31cef`. |

Confirm after clone:

```powershell
git checkout android-port
git rev-parse HEAD
```

The hash must match the handoff commit above, and `git status` must be clean.

## Current application functionality

Rise AQI 1.5.4 (`com.rscapp.metric`, versionCode 1) runs on Android as a standalone release APK. Metro, Expo Go, and a dev server are not required. The JavaScript bundle and the public environment values are inside the APK.

Verified on emulator `rsc_phone` (`emulator-5554`, 1080x2400):

- Live South San Francisco map, sensor dots, heatmap, and a tapped-point estimate
- Timeline, day menu, month menu including January 2019, and the empty-hour card
- Projection screen, visible wind arrows, hour steps, help sheet, and hardware back
- Graph calendar, yearly PM2.5, 2016–2025 AQI trend, and industry bars
- Education videos, AQI categories, health slider, assumptions, privacy page, and feedback fallback
- Spanish and English
- Local air-quality reminder, cooldown chips, and the Android notification permission dialog
- Launch without a network connection, then recovery when the network returns
- No `ACCESS_FINE_LOCATION` or `ACCESS_COARSE_LOCATION` in the installed APK

The verified sideload APK is 115,948,793 bytes, SHA-256 `BBF2BCFE6EE254EFCF6623A9223195E063220E564FE208CCA9B33E33C0EA4538`. It is signed with the standard React Native debug certificate, not a Play upload key. A matching debug-signed AAB exists and was not submitted.

## Reproducible setup

Install these user-level tools. Admin rights are not required once Windows Hypervisor Platform, Virtual Machine Platform, and long paths are enabled.

| Tool | Version used here | Suggested location |
|---|---|---|
| Node.js | 22.24.0 | `%LOCALAPPDATA%\node` |
| npm | 10.9.9 | with Node |
| JDK | Temurin 17.0.21.1 | `%LOCALAPPDATA%\jdk-17` |
| Android SDK | platform 36, build-tools 36.0.0, NDK 27.1.12297006, CMake 3.22.1, platform-tools | `%LOCALAPPDATA%\Android\Sdk` |
| Emulator image | `system-images/android-36/google_apis/x86_64` | same SDK |

```powershell
$android = "$env:LOCALAPPDATA\Android\Sdk\cmdline-tools\latest\bin\android.exe"
$sdk = "$env:LOCALAPPDATA\Android\Sdk"
& $android --sdk=$sdk sdk install --no-metrics `
  "platforms/android-36" `
  "build-tools/36.0.0" `
  "ndk/27.1.12297006" `
  "cmake/3.22.1" `
  "system-images/android-36/google_apis/x86_64"
```

Every build shell needs a short Gradle home and a short temp directory. CMake 3.22.1's Ninja rejects cache paths longer than 260 characters even when Windows long paths are enabled.

```powershell
$env:JAVA_HOME = "$env:LOCALAPPDATA\jdk-17"
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
$env:GRADLE_USER_HOME = "C:\g"
$env:TEMP = "C:\t"
$env:TMP = "C:\t"
$env:CI = "1"
$env:PATH = "$env:LOCALAPPDATA\node;$env:JAVA_HOME\bin;$env:ANDROID_HOME\platform-tools;$env:ANDROID_HOME\emulator;$env:PATH"
```

`C:\g` and `C:\t` are only short paths. Create the directories. They are not project files.

Do not set `RNMAPBOX_MAPS_DOWNLOAD_TOKEN` or `MAPBOX_DOWNLOADS_TOKEN`. `@rnmapbox/maps` 10.3 does not need a secret download token, and a stale token makes Gradle return 401.

## Exact build commands

```powershell
git clone --branch android-port --single-branch https://github.com/DaxGute/RSC-APP.git
cd RSC-APP
# Place the backed-up .env here before prebuild.
npm ci
npx expo prebuild --platform android --no-install
cd android
.\gradlew.bat assembleRelease --max-workers=2 --no-daemon
```

Output: `android\app\build\outputs\apk\release\app-release.apk`

The APK will not be byte-for-byte identical to the verified file, because zip timestamps change. It should be the same size, the same package, the same debug certificate, and it should contain `assets/index.android.bundle`.

```powershell
npm test
npx tsc --noEmit
```

With an emulator or phone connected:

```powershell
adb install -r android\app\build\outputs\apk\release\app-release.apk
powershell -File android-migration\scripts\android-smoke.ps1
```

More detail is in `android-migration/BUILD_INSTRUCTIONS.md`.

## Required environment variables

Copy `.env.example` to `.env`. `.env` is gitignored. Names only:

| Name | Required to build the current app |
|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | Yes |
| `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Preferred public key. Publishable key or legacy anon JWT. |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Fallback when the preferred variable is empty. Existing iOS environments use this one. |
| `EXPO_PUBLIC_MAPBOX_TOKEN` | Yes. Public `pk.` token. This is not a Mapbox secret download token. |

The app reads the publishable variable first. Either public Supabase value may be a publishable key or a legacy anon JWT. No production Supabase schema, RLS, Edge Function, or remote iOS EAS environment was changed.

## Required external credentials

On this computer, the only file that must be copied by hand is:

`C:\Users\DaxGute\Desktop\RSC-APP\.env`

Store it outside Git. On the new computer, put it at the clone root before `npx expo prebuild`.

These credentials are not on this computer. Development of the current APK does not need them:

- Firebase Android app, `google-services.json`, and an FCM v1 service account
- `EXPO_TOKEN` for Expo owner `dxgt` and EAS project `6bfd8f88-d971-4664-95ba-12233aaf9471`
- A Google Play upload keystore and Play Console access

The release APK is signed with `android\app\debug.keystore` (store password `android`, alias `androiddebugkey`). That file is the standard React Native debug keystore. A fresh prebuild reproduced it byte for byte (SHA-256 `221E0A3106AA4C3CCC154E0A418B55020B3F9EA6E84F92E8749CD9E2F39F5E58`). Certificate SHA-1 is `5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25`. Certificate SHA-256 is `FA:C6:17:45:DC:09:03:78:6F:B9:ED:E6:2A:96:2B:39:9F:73:48:F0:BB:6F:89:9B:83:32:66:75:91:03:3B:9C`. Losing this file does not prevent a later APK from installing over the current one, as long as prebuild regenerates this same keystore. Do not commit it, and do not replace it with `keytool -genkeypair`.

A Play upload keystore does not exist yet. Once one is created, losing it would block Play updates. Back that file up separately and do not commit it.

## Outstanding development tasks

Resume from `android-migration/REMAINING_TASKS.md`.

1. Remote push. Android keeps a local reminder when `getExpoPushTokenAsync` fails, because Firebase is not configured. Add an Android app with package `com.rscapp.metric`, keep `google-services.json` out of Git, create an FCM v1 service account, set `EXPO_TOKEN`, and upload the FCM key to the existing EAS project. Do not change the iOS reminder rollback.
2. Play signing and publication. The debug-signed AAB will be rejected. Nothing has been submitted. See `android-migration/GOOGLE_PLAY_READINESS.md`.
3. iOS runtime check on a Mac. Shared edits are the Supabase key resolver and an Android-only branch in `hooks/useAirQualityReminder.ts`. iOS was not launched from this Windows machine. Do not claim it was.
4. Wind-arrow pulse inside one hour. Arrows are visible. Changing the forecast hour paints a new field. A pulse inside one hour does not. Feature-property updates, a new source id, a style-expression band, and an Android `MarkerView` band were each reverted after on-device frames did not change. Do not put those experiments back without a repaint path that changes arrow pixels.
5. Optional: delete the anonymous production auth user `305a8bc5-bf5c-48c2-8ff4-e398283658cf` in the Supabase dashboard. No notification-settings row was written. Do not create another user by uninstalling the app.

## Known limitations

- Tab labels stay English. The language switch is a shared overlay and covers the left edge of the graph.
- Calendar weekday headings stay English.
- Zoom out from the default live map does not widen past the South San Francisco bounds.
- Contour strokes use the same color as the fills.
- The inactive-sensor note was not observed on the hours that were tested.
- Citation 1 opens a ScienceDirect URL. The publisher's bot check blocked the article text. Do not solve that captcha and do not add a Google account to the emulator.
- `expo-dev-client` remains installed. The release APK still embeds its own bundle and launches without Metro.
- Audio, storage, and system-alert-window permissions are still in the manifest. They were not removed.

## Fresh-clone verification

Verified on 11 December 2026 from commit `afc9a0a3395c5c5c75af81b713cbfbd1144612f2`, then this handoff was added.

| Step | Result |
|---|---|
| Clone into `C:\rsc-audit` | `android-port` at `afc9a0a3395c5c5c75af81b713cbfbd1144612f2` |
| `npm ci` | 828 packages, exit 0 |
| `npx expo prebuild --platform android --no-install` | Exit 0. The original `android\` directory was not used. |
| Native source diff | 44 source files, zero content differences, including `debug.keystore` |
| Location permissions | Fresh manifest contains `tools:node="remove"` for fine and coarse location |
| `assembleRelease` | `BUILD SUCCESSFUL in 12m 6s`. Project `android\build` and `android\.gradle` were new. The machine-wide dependency cache `C:\g` was reused. |
| Clone APK | 115,948,793 bytes, SHA-256 `373A27320878A81A45FCD1BA7A5547735B70801254E30716B4C2381146047A69` |
| Clone APK contents | Package `com.rscapp.metric`, versionName 1.5.4, versionCode 1, minSdk 24, target/compile 36, ABIs `arm64-v8a` and `x86_64`, `assets/index.android.bundle` present |
| Clone APK permissions | No fine or coarse location. `POST_NOTIFICATIONS` remains. |
| Clone APK certificate | Same debug certificate SHA-256 `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c` |
| Install and smoke | `adb install -r` succeeded. Smoke check printed `SMOKE_PASS`. The original APK was installed again afterward. |
| Restored device APK | 115,948,793 bytes, SHA-256 `BBF2BCFE6EE254EFCF6623A9223195E063220E564FE208CCA9B33E33C0EA4538` |
| `npm test` in the clone | 5 passed |
| `npx tsc --noEmit` in the clone | Exit 0 |

`local.properties` was absent in that prebuild because `ANDROID_HOME` was set only for Gradle, not for prebuild. The build still found the SDK. On a new computer, set `ANDROID_HOME` before prebuild so the file is written.

Not verified:

- A computer that does not already have Node, Temurin 17, and the Android SDK installed
- A Gradle run with an empty dependency cache
- Byte-identical APK output
- iOS, Firebase push, and Play upload signing

## Resume on a new computer

1. Install Git, Node 22, Temurin JDK 17, and the Android SDK packages listed above.
2. Clone `android-port` from https://github.com/DaxGute/RSC-APP.git. Do not start from `main`.
3. Copy the backed-up `.env` into the clone root.
4. Set the environment block in this file, including `GRADLE_USER_HOME=C:\g`.
5. Run `npm ci`, `npx expo prebuild --platform android --no-install`, then `.\gradlew.bat assembleRelease --max-workers=2 --no-daemon` inside `android`.
6. Read `android-migration/REMAINING_TASKS.md` before changing product code. The next product gap is Firebase push, not another native-project experiment.
7. Do not run `expo prebuild --clean` against a tree whose `debug.keystore` you have replaced. A normal prebuild of this branch recreates the standard debug keystore and can update the current install. Uninstalling the app creates a new anonymous Supabase user.

## Files to copy before leaving this computer

Required:

| Path | Why |
|---|---|
| `C:\Users\DaxGute\Desktop\RSC-APP\.env` | Supabase URL, both public Supabase keys, and the public Mapbox token. Not in Git. |

Optional. Development can continue without these:

| Path | Why |
|---|---|
| `C:\Users\DaxGute\Desktop\Rise-AQI-1.5.4-android.apk` | Exact verified APK bytes. A new build matches the signature and size, not this hash. |
| `C:\Users\DaxGute\Desktop\Rise-AQI-1.5.4-android.aab` | Exact debug-signed bundle, 68,318,382 bytes, SHA-256 `7BF38B9416017576EAB18AD655DE33D5E5F484BD1B0C9338461E0A2EB728851F`. Not submitted. |
| `C:\Users\DaxGute\Desktop\RSC-APP\android\app\debug.keystore` | Optional copy of the standard debug keystore. Prebuild recreates the same file. |
| `C:\Users\DaxGute\Desktop\RSC-APP\android-migration\evidence\rsc-tour.mp4` | 10,918,999 bytes. Gitignored screen recording. |
| `C:\Users\DaxGute\Desktop\RSC-APP\android-migration\evidence\rsc-current.mp4` | 970,903 bytes. Gitignored screen recording. |
| `C:\Users\DaxGute\Desktop\RSC-APP\android-migration\evidence\rsc-now.mp4` | 732,848 bytes. Gitignored screen recording. |

Do not copy `node_modules`, `android\.gradle`, `android\app\build`, `.expo`, or `C:\g`. Do not commit `.env` or any keystore.

## Recovery categories

| Item | Category |
|---|---|
| App source, `plugins/withAndroidBuild.js`, `package-lock.json`, tests, `app.json`, `eas.json` | SAVED TO GITHUB |
| `android-migration` docs, smoke script, 94 screenshots, sanitized logs | SAVED TO GITHUB |
| Generated `android\` project, including the debug keystore and location-permission removal | EASILY RECREATABLE |
| `node_modules`, `.expo`, Gradle caches, `local.properties` | EASILY RECREATABLE |
| Node, JDK, Android SDK, emulator, AVD `rsc_phone` | EASILY RECREATABLE |
| Release APK and AAB bytes | EASILY RECREATABLE for a new install with the same signature. The exact SHA-256 changes. |
| `.env` | REQUIRES MANUAL BACKUP |
| Three evidence `.mp4` files | REQUIRES MANUAL BACKUP only if the recordings themselves must be kept |
| Desktop APK and AAB copies | REQUIRES MANUAL BACKUP only if those exact bytes must be kept |
| Future Play upload keystore | REQUIRES MANUAL BACKUP once it exists. It does not exist yet. |
| Firebase, `google-services.json`, FCM service account, `EXPO_TOKEN` | UNRESOLVED. Not on this computer. |
| Google Play submission | UNRESOLVED |
| iOS runtime check | UNRESOLVED on this machine |
| Within-hour wind-arrow pulse | UNRESOLVED. Failed approaches were reverted. |
| Anonymous auth user `305a8bc5-bf5c-48c2-8ff4-e398283658cf` | UNRESOLVED if it should be deleted. Delete it in the Supabase dashboard. |
