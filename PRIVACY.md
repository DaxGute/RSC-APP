# Privacy Policy for Rise South City

**Last Updated:** December 2026

## Introduction

Rise South City ("we," "our," or "us") is an air quality monitoring and educational application designed to provide residents of South San Francisco with localized air quality information, historical trends, forecasts, and air quality alerts.

This Privacy Policy explains what information we collect, how we use it, how we protect it, how long we keep it, and the choices available to users.

By using Rise South City, you agree to the practices described in this Privacy Policy.

## Information We Collect

Rise South City does not offer user-facing accounts, usernames, passwords, or email sign-in. The app creates a silent anonymous identifier so alert settings can be stored for that installation.

### Information stored when you use alerts

When you save an air quality reminder, we collect and store:

- An anonymous user identifier
- Notification on/off preference
- The map coordinates you selected for the alert
- The air quality threshold you selected
- The cooldown interval you selected
- A device-generated push notification token

These values are used to deliver the alerts you requested.

### Other user content and preferences

The app stores your language choice on the device. If you send feedback, your email app sends that message to us.

### Identifiers

The app and its service providers use identifiers needed to operate alerts and maps, including:

- The anonymous Supabase user ID
- An Expo installation identifier used to register for push notifications
- A Firebase Cloud Messaging installation ID and device push token on Android
- An Expo push token
- Mapbox request identifiers associated with map loads

We do not use advertising identifiers.

### App interactions

When you open an educational video, the in-app YouTube player loads. YouTube/Google receives information about that player load and playback, including the video requested and network information such as IP address.

Educational video thumbnails are loaded from YouTube when the Education screen is mounted.

Mapbox receives map-load requests needed to display the South San Francisco map. The Mapbox attribution control includes a telemetry opt-out.

### Location

Rise South City does not request device location permission and does not read GPS location. Android strips location permissions from the manifest. iOS still includes a Mapbox location usage string because the mapping SDK contains location APIs.

Alert coordinates are map locations you choose. They are not your device's physical location.

YouTube/Google states that it may use an IP address to identify a general location when a YouTube embed loads. We do not use that inference in the app.

Mapbox receives IP addresses when maps load. Mapbox states that those IP addresses are used for service delivery, billing, and security, and that IP addresses are not associated with Mapbox geolocation telemetry.

### Diagnostics

The production Android app does not include a first-party crash reporter, Firebase Analytics, Firebase Crashlytics, or Google ML Kit.

Mapbox provides an in-app telemetry opt-out through the map attribution control.

### Environmental Data

Rise South City collects environmental measurements from publicly available and licensed air quality data providers, including community sensor networks and weather services.

Environmental measurements are not personal information.

## How We Use Information

We use collected information to:

- Deliver the air quality alerts you configure
- Store and restore your alert settings
- Display air quality information for South San Francisco
- Provide historical air quality trends
- Generate air quality forecasts and visualizations
- Show educational videos
- Respond to user support and deletion requests

## Push Notifications

If you enable notifications, Rise South City stores a device-generated push notification token with your alert settings.

This token is used to deliver the air quality alerts you requested.

You may disable notifications at any time through your device settings. Clearing a reminder in the app deletes the stored alert row, including the saved coordinates and push token.

## Data Storage

Alert settings are stored in Supabase. The anonymous session is stored on the device.

We implement reasonable technical and organizational safeguards designed to protect information from unauthorized access, disclosure, alteration, or destruction. Network traffic from the app uses HTTPS.

## Third-Party Services

The app uses these providers:

- **Supabase** — anonymous authentication and alert settings storage
- **Expo** — push notification registration and delivery
- **Google Firebase Cloud Messaging** — Android push delivery
- **Mapbox** — map display, attribution, and optional telemetry
- **YouTube / Google** — educational video thumbnails and embedded playback
- **PurpleAir** — public air quality measurements
- **Clarity** — public air quality measurements
- **Open-Meteo** — weather and forecast inputs

These providers operate under their own privacy policies. YouTube/Google and Mapbox may process data under their own terms when their SDKs or embeds load.

Local development builds may include Expo developer tools that are not part of the production Android app.

## Data Sharing

We do not sell personal information.

We do not rent personal information.

We do not share personal information with advertisers or data brokers.

Supabase, Expo, and Firebase process alert and delivery data as service providers on our behalf.

YouTube/Google receives player-load and playback data when educational videos are shown. Mapbox receives map requests and may receive telemetry unless you opt out through the Mapbox attribution control.

Information may also be disclosed when required by law or legal process, or to protect the rights, safety, and security of users and the public.

## Tracking and Advertising

Rise South City is not designed for advertising purposes.

We do not use collected information for:

- Cross-app tracking
- Behavioral advertising
- Advertising profiles
- Sale of user information

## Children's Privacy

Rise South City is not directed toward children under the age of 13.

We do not knowingly collect personal information from children under 13.

## Data Retention

We retain information only for as long as needed to:

- Provide app functionality
- Keep alert settings while a reminder is saved
- Comply with legal obligations
- Resolve disputes and enforce agreements

Clearing a reminder deletes the Supabase alert row for that anonymous user, including saved coordinates, threshold, cooldown, and push token.

Clearing a reminder does not delete the anonymous Supabase authentication record. That record remains until it is deleted on request. Uninstalling the app removes on-device session and preference data, but it does not by itself delete server-side records.

Expo, Firebase, Mapbox, and YouTube/Google retain data according to their own policies.

## Your Rights and Deletion

Depending on your jurisdiction, you may have rights to:

- Access information associated with your installation
- Request correction of inaccurate information
- Request deletion of information
- Withdraw consent where applicable

To delete alert settings yourself, open the saved reminder and clear it. That removes the stored notification preferences, coordinates, and push token from Supabase.

To delete the remaining anonymous authentication record and any leftover server-side data, email **daxton@stanford.edu** with the subject "Rise South City data deletion" and, if you can, the approximate date and platform you used the app. We will delete the associated server-side records we control.

YouTube/Google, Mapbox, Expo, and Firebase copies must be handled under those providers' own deletion processes where they apply.

## California Privacy Rights

California residents may have additional rights under applicable California privacy laws.

Rise South City does not sell personal information.

## Changes to This Privacy Policy

We may update this Privacy Policy periodically.

Updated versions will be posted at the Privacy Policy URL associated with the application.

## Contact Information

For questions, support requests, privacy inquiries, or data deletion requests, please contact:

**Rise South City**  
**daxton@stanford.edu**
