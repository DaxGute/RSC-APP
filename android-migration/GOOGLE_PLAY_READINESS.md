# Google Play readiness

Nothing was uploaded or submitted.

| Requirement | Status |
|---|---|
| Application id | `com.rscapp.metric` |
| Version | `1.5.4` (`versionCode` 1) |
| targetSdk / compileSdk | 36, from the Expo SDK 54 prebuild |
| minSdk | 24 |
| Release APK | Built locally. Sideloadable. Signed with the debug keystore |
| Android App Bundle | Rebuilt locally to match the latest APK and not submitted. `android\app\build\outputs\bundle\release\app-release.aab` (68,317,928 bytes, SHA-256 `AA6B5D2495FB8383A4A16024DA92AE12C4E4949DAA01E9FEFD9DDCCC7DD28684`). Desktop copy: `C:\Users\DaxGute\Desktop\Rise-AQI-1.5.4-android.aab`. Same debug signing as the APK, so Play will not accept it as an upload |
| Upload keystore | Missing. Play requires a key that is not the debug keystore, plus Play App Signing |
| Play Console app | Not created from this machine |
| Service account for `eas submit` | Missing. `eas.json` `submit.production` is empty |
| Firebase / FCM | Missing. Needed for Expo push, not for a listing by itself |
| Privacy policy | `PRIVACY.md` exists in the repo. Play needs a public URL. That URL was not verified |
| Data safety form | Not filled in. The app uses Supabase anonymous auth, location-like map picks the user chooses, and notification tokens when alerts are enabled |
| Store assets | Adaptive icon uses `assets/rise-south-city-logo.png`. A 512 feature graphic and phone screenshots for the listing were not prepared. Emulator evidence is in `evidence/` |
| Permissions | Internet and network state come from the template. `POST_NOTIFICATIONS` is requested by `expo-notifications`. The Mapbox SDK's location APIs are declared on iOS as unused; confirm the generated Android manifest before the listing and remove unused location permissions if the plugin added them |
| Content rating, target audience, ads | Not started. The app does not show ads in source |
| Testing track | Internal testing was not configured |

Play publication is blocked on a developer account, an upload key, an AAB signed with that key, the store listing, and the data-safety form. The sideload APK does not unblock those.
