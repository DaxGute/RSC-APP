# Test results

Runtime checks used the release APK on emulator `rsc_phone` (Pixel 6, Android 16 / API 36, 1080x2400). Metro was not running. Evidence images are in `android-migration/evidence/`.

Later screenshots, including the callout and the local notification, are from the release APK that contains those code changes.

| Feature | Expected | Actual | Result | Evidence | Remaining concern |
|---|---|---|---|---|---|
| Standalone launch | App opens with the embedded bundle and no dev server | Splash, then the map. Log: `Running "main"`, key source `publishable` | PASS | `evidence/01-launch.png`, `02-after-load.png` | None for launch |
| Supabase connectivity | Public key works for live reads | `purple_air` probe returned 1 row from the host. The app loaded sensors | PASS | `02-after-load.png` | Probe was a single read |
| Anonymous auth | Session is created when none is stored | Log: `no session, signing in anonymously`, then a new user id | PASS | logcat | User `305a8bc5-bf5c-48c2-8ff4-e398283658cf` was created in production auth. No alert row was written |
| Live AQI map | South San Francisco area, sensors, timeline, contour fills | Yellow sensor dots, Mapbox streets, timeline at NOW, and EPA-colored contour fills | PASS | `02-after-load.png`, `evidence/43-sensors.png` | Outline strokes use the same color as the fills, so they do not read as separate dark lines |
| Selected-location AQI | Tap the map and see PM2.5, category, and nearest sensor | Panel showed 19.4, Moderado, nearest sensor 19.0, 0.56 mi. The Spanish title wraps onto two lines: "Estimación de calidad del aire" | PASS | `evidence/49-title-wrap.png` | |
| PM2.5 / AQI toggle | The callout can switch metrics | Switching to AQI showed ICA ESTIMADO 81, Moderado, nearest sensor 86 AQI | PASS | `evidence/48-aqi-toggle.png` | |
| Sensor marker | Tap a sensor dot and see its own reading | Panel title was "Lectura del sensor" with PM2.5 OBSERVADO 27.1, Moderado. The nearest-sensor cards were not shown | PASS | `evidence/44-sensor-tap.png` | |
| Historical scrub | Drag the timeline off NOW | Scrubber moved to 2 a.m. and the panel reported no sensor or grid data for that hour | PASS | `evidence/13-timeline.png` | Empty historical hours are expected |
| Historical day | The day menu loads a past day | "Hace 3 días" loaded a day timeline ending at 11 p.m. | PASS | `evidence/34-ayer.png` | The first submenu taps missed until the menu's parent was expanded |
| Historical month | The month menu loads a past month | "Oct '26" loaded, timeline labeled 31 Oct 26, selected point 3.3 Bueno | PASS | `evidence/36-month-picked.png` | |
| Graph and calendar | 7-day bars and a colored month, including a month change | Rolling 7-day chart, peak avg 57, then the calendar moved from December 2026 to November 2026 | PASS | `03-graph.png`, `evidence/38-graph-prev-month.png` | |
| Projection model | Wind-informed +5h controls, a surface, and wind arrows | Loaded. Banner: 0 matches from 163 samples, recent-trend blend 100%. Next hour changed the header to Projection: +1h, and −1h returned it to Projection: Now. −1h did nothing while already on Now. The +5h tick changed the header to Projection: +5h and showed a stronger arrow field | PASS | `evidence/62-projection-plus1.png`, `evidence/63-projection-plus5.png`, `evidence/67-projection-back.png` | Within one hour the arrows stay still. Feature updates, a new source, a style-expression band, and an Android MarkerView band did not animate them. The MarkerView frames `evidence/69-pulse-a.png` and `evidence/70-pulse-b.png` are byte-identical |
| Projection help | The forecast help sheet opens | Spanish sheet "Cómo funciona este pronóstico" opened, with 163 library samples and +1h through +5h coverage | PASS | `evidence/64-projection-help.png` | |
| Map zoom | Zoom in changes the map scale | Two taps on Acercar mapa enlarged the projection streets. Street names such as Orange Memorial Park became readable | PASS | `evidence/65-zoom-before.png`, `evidence/66-zoom-after.png` | |
| Education videos | The WebView plays an embedded YouTube video | "Filtro de Aire Casero" played (pause control visible, 0:00 / 5:06). "Burlete Para Puertas" opened in the same WebView, showed 0:00 / 5:56, and then advanced into the demonstration | PASS | `evidence/21-video-playing.png`, `evidence/78-second-video-playing.png`, `evidence/79-second-video-later.png` | |
| Education AQI guide | Tapping a category expands health advice and actions | Tapping Bueno expanded "La calidad del aire es satisfactoria" and the outdoor-activity actions | PASS | `evidence/72-aqi-category.png` | |
| Health explorer | Dragging the AQI track changes the published-study estimates | At the low end the panel showed mortality +1.32% and ER visits +2.72%. After a drag toward the high end those became +23.57% and +48.59%. Mask and filter efficacy stayed at 72% and 57%. Supuestos de apoyo expanded the EPA conversion note | PASS | `evidence/74-feedback.png`, `evidence/75-health-scrub.png`, `evidence/80-assumptions.png` | The assumptions header is only about 40 pixels tall |
| Education privacy link | Privacy opens the policy in the browser | Privacidad left the app and opened Chrome | PASS | `evidence/73-privacy.png` | Chrome's first-run screen covered the policy page, so the page contents were not read |
| Education feedback | Feedback opens mail, or shows the fallback when mail is unavailable | The emulator has no mail app. The dialog "Enviar comentarios" appeared with Compartir correo and OK | PASS | `evidence/74-feedback.png` | |
| English / Spanish | Toggle updates copy in both directions | Alert banner and education body switched to Spanish. From the education tab, the same switch then showed How-To Videos, DIY Home Air Filter, and Tap to play, with EN highlighted. Switching again restored Videos prácticos and Toca para reproducir, with ES highlighted. Tab labels stay Map / Graph / Education | PASS | `06-spanish.png`, `08-education-scroll.png`, `evidence/81-english.png`, `evidence/82-spanish-restored.png` | Tab labels are hardcoded in `App.tsx` on both platforms |
| Alert location and threshold | Pick a map spot and an EPA band, and clear it again | The bell opened "Recordar cuando". Choosing Moderado (51–100) kept the local reminder and showed "Borrar recordatorio". After force-stop, Alerta reopened the same saved band. Tapping Borrar recordatorio removed that button and the saved highlight | PASS | `evidence/50-reminder-modal.png`, `evidence/53-reminder-persisted.png`, `evidence/68-reminder-cleared.png` | No `user_notification_settings` row was written. The local reminder was cleared at the end of testing |
| Notification permission | Android 13+ prompt or grant | `POST_NOTIFICATIONS` granted with `adb shell pm grant` before launch | PASS | command log | The system dialog itself was not shown |
| Remote Expo push | Token registered with Supabase | Saving Moderado failed with `Default FirebaseApp is not initialized`. No FCM credentials | BLOCKED | logcat during `16-reminder-saved.png` | Server delivery still needs Firebase |
| Local reminder without FCM | The on-device reminder stays when the Expo token cannot be created, and a local notification can appear | Log: `Remote push registration failed; local reminder kept`. After reinstall, the system showed "Air quality alert · now" for the saved spot | PASS | `evidence/16-reminder-saved.png`, `evidence/22-callout-cleared.png` | Remote Expo delivery is still blocked without Firebase |
| Persistence across restart | Session, language, and the saved reminder survive a process kill | After force-stop, log shows `existing session` for the same user. The map reopened in Spanish, and the saved Moderado reminder was still there | PASS | `evidence/11-relaunch.png`, `evidence/53-reminder-persisted.png` | Reinstall would clear app storage. This check was a process restart |
| Background / foreground | Map recovers | Home, then the existing task returned to the map with the panel still open | PASS | `evidence/17-foreground.png` | |
| Hardware back | Back closes the projection overlay and leaves the app open | One back press from the open projection returned to the map. The activity stayed in the foreground | PASS | `evidence/42-one-back.png` | Back from the root map is the normal Android leave-app behavior |
| Low-pin callout | A selection near the timeline stays off the timeline | The panel sat above the pin. The timeline hint and hour labels stayed visible. Value was 25.5, Moderado | PASS | `evidence/47-low-callout.png` | |
| Network loss | The app stays up when wifi and mobile data are disabled | A cold start with wifi and mobile data disabled opened the cached map and the saved reminder pin, with no sensor dots and no crash. Restoring the network and relaunching brought the yellow sensors and heatmap back. The initial splash has no separate offline message | PASS | `evidence/54-offline-launch.png`, `evidence/55-online-restored.png` | A failed first fetch does not show its own error screen |
| Second screen size | Layout holds on a smaller phone | At a 720x1280 override, Alerta, Hoy, AHORA, and the tabs stayed inside the screen and the map had painted | PASS | `evidence/39-small-screen.png` | This was a display override on the same emulator, then restored to 1080x2400 |
| Location permission | The sideload APK does not request device location | `aapt dump permissions` on the rebuilt APK has no fine or coarse location entry. After install, the same session opened the live map with yellow sensors and the heatmap | PASS | `evidence/71-no-location.png` | Play data-safety can say location is not collected. Other Expo permissions remain |

## Static checks

| Check | Result |
|---|---|
| `npm test` (Supabase key resolver) | PASS, 5 tests, re-run after the callout title wrap |
| `tsc --noEmit` | PASS after the callout title wrap. Node tests use a `.ts` import suffix, so `**/*.test.ts` stays excluded from `tsc` |
| Launch smoke script | PASS after the title-wrap APK. Tabs Map, Graph, and Education were present |
| `android-migration/scripts/android-smoke.ps1` | PASS on `emulator-5554`. It found the map, graph, and education tabs |
| iOS runtime | NOT TESTED. No Apple toolchain on this PC |

## Mapbox native warnings

Logcat reported `ReactNoCrashSoftException` for `RNMBXCamera`, `RNMBXCircleLayer`, `RNMBXShapeSource`, `RNMBXFillLayer`, and `RNMBXLineLayer` (`getDelegate` not overridden). The map, sensors, and projection surface still rendered.
