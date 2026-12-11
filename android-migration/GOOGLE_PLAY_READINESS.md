# Google Play readiness

Nothing was uploaded or submitted.

| Requirement | Status |
|---|---|
| Application id | `com.rscapp.metric` |
| Version | `1.5.4` (`versionCode` 1) |
| targetSdk / compileSdk | 36, from the Expo SDK 54 prebuild |
| minSdk | 24 |
| Release APK | Built locally. Sideloadable. Signed with the debug keystore |
| Android App Bundle | Rebuilt locally to match the latest APK and not submitted. `android\app\build\outputs\bundle\release\app-release.aab` (68,318,382 bytes, SHA-256 `7BF38B9416017576EAB18AD655DE33D5E5F484BD1B0C9338461E0A2EB728851F`). Desktop copy: `C:\Users\DaxGute\Desktop\Rise-AQI-1.5.4-android.aab`. Same debug signing as the APK, so Play will not accept it as an upload |
| Upload keystore | Missing. Play requires a key that is not the debug keystore, plus Play App Signing |
| Play Console app | Not created from this machine |
| Service account for `eas submit` | Missing. `eas.json` `submit.production` is empty |
| Firebase / FCM | Missing. Needed for Expo push, not for a listing by itself |
| Privacy policy | `PRIVACY.md` is public at `https://github.com/DaxGute/RSC-APP/blob/main/PRIVACY.md`. Chrome on the emulator opened it and showed "Privacy Policy for Rise South City", last updated June 2026. Play Console still needs that URL entered on the listing |
| Data safety form | Not filled in. The app uses Supabase anonymous auth, location-like map picks the user chooses, and notification tokens when alerts are enabled |
| Store assets | Adaptive icon uses `assets/rise-south-city-logo.png`. A 512 feature graphic and phone screenshots for the listing were not prepared. Emulator evidence is in `evidence/` |
| Permissions | The release APK does not request fine or coarse location. `plugins/withAndroidBuild.js` removes the two permissions `@rnmapbox/maps` merges in. `POST_NOTIFICATIONS` remains for local reminders. The merged APK also includes internet, network state, vibrate, boot completed, wake lock, audio settings, record audio, storage, system alert window, and launcher-badge permissions that Expo modules add. Location is no longer one of them |
| Content rating, target audience, ads | Not started. The app does not show ads in source |
| Testing track | Internal testing was not configured |

Play publication is blocked on a developer account, an upload key, an AAB signed with that key, the store listing, and the data-safety form. The sideload APK does not unblock those.
