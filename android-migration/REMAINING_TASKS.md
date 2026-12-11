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

## Notification save UI test on the rebuilt APK

- Priority: medium
- Difficulty: low
- Human effort: 10 minutes
- The rebuilt APK includes the fallback and relaunched successfully. Setting a threshold and confirming the local reminder is kept was not clicked through.

## YouTube stream start

- Priority: low
- Difficulty: low
- The education WebView loads the YouTube player chrome. Tapping the red play button to start the stream was not done.

## Callout title ellipsis

- Priority: low
- Difficulty: low
- The panel now drops below the pin when it would cover the map controls (`evidence/24-callout-below.png`). The Spanish title still uses one line inside the 300px card, so it ellipsizes. Values and the nearest-sensor cards are readable.

## Historical scrub, sensor callout, and restart

- Priority: medium
- Difficulty: low
- The live map, timeline, graph calendar, and language toggle were exercised. A full drag across historical hours, a sensor callout, background/foreground, and a force-stop restart were not captured as separate evidence files.

## Production test user

- Priority: low
- The first Android launch called anonymous sign-in and created auth user `305a8bc5-bf5c-48c2-8ff4-e398283658cf`. No notification settings row was written. Delete that user from the Supabase dashboard if it should not remain.
