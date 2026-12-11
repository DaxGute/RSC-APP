# Remaining tasks

## Remote push delivery

- Priority: high for notification parity, not for the rest of the app
- Difficulty: medium
- Human effort: about 30–60 minutes in Firebase and Expo
- Blocks Google Play: no, unless the listing promises push alerts
- Credentials: Firebase Android app, `google-services.json`, FCM v1 service account, Expo access token for owner `dxgt`

Steps:

1. In Firebase, add an Android app with package `com.rscapp.metric`.
2. Download `google-services.json` and keep it out of Git. Point Expo at it with `android.googleServicesFile`.
3. Create an FCM v1 service-account JSON.
4. Create an Expo access token and set `EXPO_TOKEN` locally. Do not paste it into chat or commit it.
5. Upload the FCM key to the existing EAS project `6bfd8f88-d971-4664-95ba-12233aaf9471`.
6. Rebuild the release APK and confirm `getExpoPushTokenAsync` succeeds.

Until then, Android keeps a local reminder when token registration fails. Server delivery through Expo Push does not work. iOS push behavior was not changed.

## Play upload signing and submission

- Priority: required only for publication
- Difficulty: medium
- Human effort: about 1–2 hours plus Play Console account setup
- Blocks Google Play: yes
- Credentials: Play Console access and a signing keystore that is not the debug keystore

See `GOOGLE_PLAY_READINESS.md`. Nothing has been submitted.

## iOS runtime regression check

- Priority: medium
- Difficulty: low once a Mac is available
- Human effort: one iOS debug or release build
- Blocks Google Play: no
- This Windows machine cannot run the iOS simulator or Xcode.

## GitHub push

- Priority: high for recoverability
- Difficulty: low
- Human effort: a few minutes after signing in
- Blocks Google Play: no
- Credentials: a GitHub account that can push to `DaxGute/RSC-APP`

Sign in with GitHub Desktop, then from this repo run `git push -u origin android-port` with GitHub Desktop's git. Do not force-push. Non-interactive attempts stop with "could not read Username".

## Wind-arrow pulse

- Priority: low. The arrows are visible; only the within-hour pulse is missing
- Difficulty: high. Four on-device approaches failed
- Human effort: unknown until Mapbox on Android repaints updated symbol data
- Blocks Google Play: no

Changing the forecast hour paints a new arrow field. A pulse inside one hour does not. Feature-property updates, remounting the source, a style-expression band, and an Android `MarkerView` band were each reverted. Do not put those experiments back without a repaint path that changes arrow pixels on device.

## Production test user

- Priority: low
- The first Android launch called anonymous sign-in and created auth user `305a8bc5-bf5c-48c2-8ff4-e398283658cf`. No notification settings row was written. Delete that user from the Supabase dashboard if it should not remain.
