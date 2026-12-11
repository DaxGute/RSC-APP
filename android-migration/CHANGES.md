# Changes

Branch: `android-port`  
Baseline: `bd90c2dcc8831d0a77604ba4f221461287366897` (`origin/main` at branch creation)

## Files changed

| File | Why |
|---|---|
| `app.json` | Set `android.package` to `com.rscapp.metric`, matching the iOS bundle id. Registered the Gradle config plugin. |
| `plugins/withAndroidBuild.js` | Caps Gradle at 2048m and 2 workers. Builds `arm64-v8a` and `x86_64` only. Removes Mapbox's unused fine and coarse location permissions. |
| `lib/shell/supabasePublicKey.ts` | Chooses the public Supabase key without treating it as a JWT. |
| `lib/shell/supabasePublicKey.test.ts` | Covers publishable preference, anon fallback, and empty values. |
| `lib/shell/supabase.ts` | Uses that resolver. Logs only presence and source, never the key. |
| `hooks/useAirQualityReminder.ts` | On Android, a failed Expo push-token registration keeps the local reminder. iOS still rolls the reminder back. |
| `components/map/SsfAirQualityScreen.tsx` | The selection callout uses the real compact-panel height and clears the shared alert/model/zoom stack before it is placed above a pin. It also stays above the timeline when a low pin would push the card into that chrome. The day/month menu parent covers the submenu so Android hit testing matches the visible rows. Empty space uses `box-none`, so map taps still pass through. |
| `components/map/projection/WindArrowLayer.tsx` | The arrow symbol uses a font stack that includes Arial Unicode, because the Streets default font has no arrow glyph and the symbols were not painting. |
| `components/map/panel/AqiPanel.tsx` | The compact callout title can use two lines so the Spanish heading is not cut off. |
| `.env.example` | Documents both key variables and the public Mapbox token. No real values. |
| `README.md` | Documents the preferred publishable key and the anon-key fallback. States that the remote iOS EAS environment was not changed. |
| `package.json` | Adds `npm test` for the key resolver. |
| `android-migration/*` | Progress, build, test, and Play notes. |

Generated `android/` stays gitignored. `android/local.properties` points at the local SDK and is not committed.

## Dependencies

No dependency versions were added or upgraded. `npm ci` installed the existing lockfile (`@supabase/supabase-js` 2.103.0). A live `purple_air` read with the publishable key succeeded on that version, so a client upgrade was not required.

## Android decisions

- Local `assembleRelease` instead of EAS.
- Package id `com.rscapp.metric`.
- Release signing currently uses the debug keystore so the APK can be installed without a Play upload key.
- Mapbox's download token stays unset. `@rnmapbox/maps` 10.3 does not require it.
- `expo-dev-client` remains in the project. The release APK still embeds `assets/index.android.bundle` and launches without Metro.
- Gradle home is `C:\g` because Ninja cannot open the longer default cache path.
- Device location stays unused. The config plugin strips `ACCESS_FINE_LOCATION` and `ACCESS_COARSE_LOCATION` that `@rnmapbox/maps` merges in. This matches the existing iOS plist note. Alert locations are still map taps.

## iOS implications

Shared changes are the key resolver and the Android-only branch in reminder saving.

- iOS builds that set only `EXPO_PUBLIC_SUPABASE_ANON_KEY` keep working. The new variable is optional.
- iOS reminder failure handling is unchanged: a failed token write still clears the reminder and surfaces the existing connection alert.
- No remote EAS environment variable was edited. A future optional change is to add `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` on EAS. It is not required.
- The location-permission removal is Android-only. The iOS plist note is unchanged.
- iOS runtime was not executed. This machine is Windows.

## Environment variables

| Name | Role |
|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | Required. |
| `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Preferred public key. Publishable key or legacy JWT. |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Fallback when the preferred variable is unset. |
| `EXPO_PUBLIC_MAPBOX_TOKEN` | Public `pk.` token used at runtime. |

The local `.env` is gitignored. Real values are not in Git.
