# Rise AQI

Rise AQI (Rise South City) is a bilingual iOS and Android app for neighborhood-scale PM2.5 and AQI in South San Francisco and nearby communities. It shows live and historical sensor maps, trend graphs, health education, optional map-pin alerts, and an experimental short-horizon projection.

Supported platforms: iOS and Android. The UI is English and Spanish.

## Technology

- Expo SDK 54, React Native, TypeScript
- Mapbox via `@rnmapbox/maps`
- Supabase (anonymous auth, public sensor tables, alert settings)
- Expo Notifications; Android push also needs Firebase Cloud Messaging

Backend ingestion, daily aggregation, wind-grid updates, and server-side alert evaluation live in the Supabase project. This repository contains the mobile client only.

Data sources: PurpleAir, Clarity, Open-Meteo.

## Repository layout

```
App.tsx                 Root tabs, splash, language switch, projection overlay
components/             Map, graph, education, and shell UI
hooks/                  Live data, reminders, notification opens
lib/                    Fetching, AQI math, kriging, graphs, copy
contexts/               Language persistence
plugins/                Android permission, Firebase, and Mapbox ornament config
assets/                 App icon, splash, notification icon, education art
```

Generated `ios/` and `android/` folders are local prebuild output and are gitignored.

## Prerequisites

- Node.js 20+
- npm
- Xcode for iOS
- Android Studio / SDK for Android
- A development build (`expo-dev-client`). Expo Go cannot load Mapbox.

## Setup

```bash
npm install
cp .env.example .env
```

Fill `.env` with the public client values listed in `.env.example`. Do not commit `.env`.

For Android push, place `google-services.json` for package `com.rscapp.metric` at the project root. The file is gitignored.

## Run

```bash
npx expo prebuild
npx expo run:ios
npx expo run:android
```

`npm start` launches Metro for an already installed development build.

## Checks

```bash
npm test
npm run typecheck
```

## Production builds

Use EAS. `eas.json` selects the `production` environment and sets `RSC_PRODUCTION_BUILD=1`, which keeps `expo-dev-client` out of store builds.

```bash
npx eas build --platform ios --profile production
npx eas build --platform android --profile production
```

Do not change the bundle identifier, Android package, or store versions without an explicit release decision. EAS is configured with `appVersionSource: remote`.

## Architecture and science

- Live PurpleAir and Clarity rows are polled about every 30 seconds.
- The map interpolates PM2.5 on device with ordinary kriging, then pins, blends, and clamps values near sensors. Heatmaps use a 40×40 grid.
- Displayed AQI is converted from PM2.5 with the EPA breakpoint table in `lib/shell/airQualityBreakpoints.ts`. PM2.5 is truncated to 0.1 µg/m³ before conversion; AQI is rounded to an integer.
- Civil dates, daily aggregation windows, and “Today” follow America/Los_Angeles, including daylight saving transitions.
- Daily and multi-sensor AQI averages valid PM2.5 first, then converts the mean with the EPA table.
- Alerts store a user-picked map coordinate, threshold, cooldown, and push token. They do not use device GPS.
- The +0h to +5h projection is an experimental research preview, not an official forecast.

## Third-party services

Mapbox attribution and the info control must remain visible. Educational videos load from YouTube. Privacy details are in `PRIVACY.md`.
