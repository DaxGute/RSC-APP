# Android build instructions

These steps reproduce the local Android build on this Windows machine. No EAS cloud build and no store upload are required.

## Toolchain

Install user-level tools. Admin rights are not required after Windows Hypervisor Platform, Virtual Machine Platform, and long paths are already enabled.

| Tool | Version used | Location |
|---|---|---|
| Node.js | 22.24.0 | `%LOCALAPPDATA%\node` |
| npm | 10.9.9 | with Node |
| JDK | Temurin 17.0.21.1 | `%LOCALAPPDATA%\jdk-17` |
| Android SDK | platform 36, build-tools 36.0.0, NDK 27.1.12297006, CMake 3.22.1 | `%LOCALAPPDATA%\Android\Sdk` |
| Emulator image | `system-images/android-36/google_apis/x86_64` | same SDK |
| AVD | `rsc_phone` (Pixel 6, 1536 MB RAM, 2 cores) | `%USERPROFILE%\.android\avd` |

The current Android command-line tools use `android sdk install`, not the old `sdkmanager` semicolon package ids.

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

Set for the user and for every build shell:

```powershell
$env:JAVA_HOME = "$env:LOCALAPPDATA\jdk-17"
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
$env:GRADLE_USER_HOME = "C:\g"
$env:TEMP = "C:\t"
$env:TMP = "C:\t"
$env:PATH = "$env:LOCALAPPDATA\node;$env:JAVA_HOME\bin;$env:ANDROID_HOME\platform-tools;$env:ANDROID_HOME\emulator;$env:PATH"
```

`GRADLE_USER_HOME=C:\g` is required. CMake 3.22.1's Ninja still rejects paths longer than 260 characters even when Windows long paths are enabled. The default sandbox Gradle cache path fails the native build.

## App setup

```powershell
cd C:\Users\DaxGute\Desktop\RSC-APP
npm ci
npx expo prebuild --platform android --no-install
```

Prebuild applies `plugins/withAndroidBuild.js`, which removes Mapbox's unused fine and coarse location permissions. Set `ANDROID_HOME` before prebuild so it writes `android\local.properties`. If that file is missing, Gradle still finds the SDK from `ANDROID_HOME`.

The generated `android\app\debug.keystore` is the standard React Native debug certificate (SHA-1 `5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25`). A fresh prebuild writes that same file, so losing it does not block an update install over the current APK. Do not replace it with a newly generated keystore. A future Play upload keystore is a different file and must be backed up. Uninstalling the app still creates another anonymous Supabase user on the next launch.

A clean clone of `android-port` was built and launched. See `MIGRATION_HANDOFF.md`.

Create `android\local.properties` if prebuild did not:

```text
sdk.dir=C:\\Users\\DaxGute\\AppData\\Local\\Android\\Sdk
```

Put public configuration in a gitignored `.env`. See `.env.example`. Do not commit it.

```text
EXPO_PUBLIC_SUPABASE_URL=
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
EXPO_PUBLIC_SUPABASE_ANON_KEY=
EXPO_PUBLIC_MAPBOX_TOKEN=
```

`EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` is preferred. `EXPO_PUBLIC_SUPABASE_ANON_KEY` is the fallback used by existing iOS environments. Either value may be a publishable key or a legacy anon JWT.

## Release APK

This produces a standalone APK. Metro is not required to install or launch it.

```powershell
cd C:\Users\DaxGute\Desktop\RSC-APP\android
.\gradlew.bat assembleRelease --max-workers=2 --no-daemon
```

Output:

`C:\Users\DaxGute\Desktop\RSC-APP\android\app\build\outputs\apk\release\app-release.apk`

The verified file is 115,948,793 bytes, SHA-256 `BBF2BCFE6EE254EFCF6623A9223195E063220E564FE208CCA9B33E33C0EA4538`. A copy is also at `C:\Users\DaxGute\Desktop\Rise-AQI-1.5.4-android.apk`.

The release build type is currently signed with the debug keystore so the APK can be sideloaded. That keystore is not a Play upload key. See `GOOGLE_PLAY_READINESS.md`.

Native ABIs in the APK are `arm64-v8a` (phones) and `x86_64` (this emulator). Gradle heap is 2048m and workers are capped at 2.

## Emulator

```powershell
& "$env:ANDROID_HOME\emulator\emulator.exe" -avd rsc_phone -netdelay none -netspeed full -no-boot-anim -gpu auto -memory 1536 -cores 2
& "$env:ANDROID_HOME\platform-tools\adb.exe" wait-for-device
& "$env:ANDROID_HOME\platform-tools\adb.exe" install -r "C:\Users\DaxGute\Desktop\RSC-APP\android\app\build\outputs\apk\release\app-release.apk"
& "$env:ANDROID_HOME\platform-tools\adb.exe" shell am start -n com.rscapp.metric/.MainActivity
```

Confirm Metro is not running. The release APK contains `assets/index.android.bundle`.

## Tests

```powershell
npm test
npx tsc --noEmit
```

`npm test` runs the Supabase public-key unit tests with Node's type stripper. There is no separate ESLint script in `package.json`.

With an emulator or phone connected:

```powershell
powershell -File android-migration\scripts\android-smoke.ps1
```

That cold-starts `com.rscapp.metric` and waits until the map, graph, and education tabs are present along with the alert button and a zoom control.
