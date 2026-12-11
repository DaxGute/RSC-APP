# Test results

Runtime checks used the release APK on emulator `rsc_phone` (Pixel 6, Android 16 / API 36, 1080x2400). Metro was not running. Evidence images are in `android-migration/evidence/`.

The notification-fallback edit in `hooks/useAirQualityReminder.ts` is not in the APK these screenshots came from. That APK is the `assembleRelease` that completed before the edit.

| Feature | Expected | Actual | Result | Evidence | Remaining concern |
|---|---|---|---|---|---|
| Standalone launch | App opens with the embedded bundle and no dev server | Splash, then the map. Log: `Running "main"`, key source `publishable` | PASS | `evidence/01-launch.png`, `02-after-load.png` | None for launch |
| Supabase connectivity | Public key works for live reads | `purple_air` probe returned 1 row from the host. The app loaded sensors | PASS | `02-after-load.png` | Probe was a single read |
| Anonymous auth | Session is created when none is stored | Log: `no session, signing in anonymously`, then a new user id | PASS | logcat | User `305a8bc5-bf5c-48c2-8ff4-e398283658cf` was created in production auth. No alert row was written |
| Live AQI map | South San Francisco area, sensors, timeline | Yellow sensor dots, Mapbox streets, timeline at NOW | PASS | `02-after-load.png` | Heatmap tint is visible; contour lines were not isolated as their own check |
| Selected-location AQI | Tap the map and see PM2.5, category, and nearest sensor | Panel showed 22.3 µg/m³, Moderado, nearest sensor 26.8 µg/m³, 0.27 mi | PASS | `evidence/12-map-selection.png` | The panel title is clipped under the top controls |
| Historical scrub | Drag the timeline off NOW | Scrubber moved to 2 a.m. and the panel reported no sensor or grid data for that hour | PASS | `evidence/13-timeline.png` | Empty historical hours are expected |
| Graph and calendar | 7-day bars and a colored month | Rolling 7-day chart, peak avg 57, December 2026 calendar with green and yellow days | PASS | `03-graph.png` | Month paging not tapped |
| Projection model | Wind-informed +5h controls and a surface | Loaded. Banner: 0 matches from 163 samples, recent-trend blend 100%. Hour buttons Now through +5h | PASS | `07-model.png`, `10-model-later.png` | Wind arrows were not obvious in the still. Analog match quality is data, not an Android failure |
| Education | Guidance and video entries | PM2.5 copy, AQI categories, health explorer, and a YouTube WebView for "Filtro de Aire Casero" | PASS | `04-education.png`, `08-education-scroll.png`, `14-video.png` | The YouTube play control was visible. The stream itself was not started |
| English / Spanish | Toggle updates copy | Alert banner and education body switched to Spanish. Tab labels stay Map / Graph / Education | PASS | `06-spanish.png`, `08-education-scroll.png` | Tab labels are hardcoded in `App.tsx` on both platforms |
| Alert location UI | Banner asks for a map tap | English and Spanish banners appeared and the close button dismissed them | PASS | `05-alert.png`, `06-spanish.png` | Saving a threshold was not completed |
| Notification permission | Android 13+ prompt or grant | `POST_NOTIFICATIONS` granted with `adb shell pm grant` before launch | PASS | command log | The system dialog itself was not shown |
| Remote Expo push | Token registered with Supabase | Saving Moderado failed with `Default FirebaseApp is not initialized`. No FCM credentials | BLOCKED | logcat during `16-reminder-saved.png` | Server delivery still needs Firebase |
| Local reminder without FCM | The on-device reminder stays when the Expo token cannot be created | Log: `Remote push registration failed; local reminder kept`. The map pin and bell stayed active. No connection alert | PASS | `evidence/16-reminder-saved.png` | A threshold-crossing notification was not fired |
| Persistence across restart | Session and language survive a process kill | After force-stop, log shows `existing session` and the map reopened in Spanish (`Alerta`, `Hoy`, `AHORA`) | PASS | `evidence/11-relaunch.png` | Reinstall would clear app storage. This check was a process restart |
| Background / foreground | Map recovers | Home, then the existing task returned to the map with the panel still open | PASS | `evidence/17-foreground.png` | |
| Network loss | The app stays up when wifi and mobile data are disabled | It stayed open. The projection remained on "Loading recent sensor history…" at 28% and did not crash. An explicit offline error was not shown in that window | PASS | `evidence/19-model-offline.png` | Error copy for a failed fetch was not confirmed |
| Second screen size | Layout holds on a different device | Only this 1080x2400 emulator | NOT TESTED | | |

## Static checks

| Check | Result |
|---|---|
| `npm test` (Supabase key resolver) | PASS, 5 tests, run before the release build |
| `tsc --noEmit` | PASS after `**/*.test.ts` was excluded. Node runs those tests directly and needs a `.ts` import suffix that `tsc` rejects |
| iOS runtime | NOT TESTED. No Apple toolchain on this PC |

## Mapbox native warnings

Logcat reported `ReactNoCrashSoftException` for `RNMBXCamera`, `RNMBXCircleLayer`, `RNMBXShapeSource`, `RNMBXFillLayer`, and `RNMBXLineLayer` (`getDelegate` not overridden). The map, sensors, and projection surface still rendered.
