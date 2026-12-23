/**
 * Shared reminder delivery helpers for iOS and Android.
 *
 * iOS and Android both register an Expo push token and store the same
 * `user_notification_settings` row. Android cannot mint that token until
 * `google-services.json` is present and the app is rebuilt. Only that
 * Firebase failure keeps the on-device reminder. Every other failure rolls
 * the reminder back on both platforms.
 */
import type { AppLanguage } from '../../contexts/appLanguage';

/** Android notification channel. Must match the expo-notifications defaultChannel. */
export const AIR_QUALITY_CHANNEL_ID = 'air-quality';

/** AsyncStorage key for the on-device reminder. Do not rename; existing installs use it. */
export const REMINDER_STORAGE_KEY = '@rsc_air_quality_reminder_v1';

/** Payload key so a tapped notification can be told apart from any future type. */
export const REMINDER_NOTIFICATION_KIND = 'aqi-reminder';

export class ReminderPermissionDeniedError extends Error {
  constructor() {
    super('Notification permission was not granted');
    this.name = 'ReminderPermissionDeniedError';
  }
}

/** Android-only: the local reminder was kept because FCM is not configured yet. */
export class ReminderLocalOnlyError extends Error {
  constructor() {
    super('Remote push is unavailable; the on-device reminder was kept');
    this.name = 'ReminderLocalOnlyError';
  }
}

/** Local reminder was cleared, but the Supabase row could not be deleted. */
export class ReminderServerDeleteError extends Error {
  constructor() {
    super('The on-device reminder was cleared, but the server row could not be deleted');
    this.name = 'ReminderServerDeleteError';
  }
}

const FIREBASE_PUSH_MARKERS = [
  'firebaseapp',
  'firebase app',
  'google-services',
  'google services',
  'fcm-credentials',
  'fcm credentials',
  'no default options were found',
];

/**
 * True when Expo could not create a push token because this Android build
 * has no Firebase app. Network, auth, and Supabase errors must return false.
 */
export function isAndroidFirebasePushUnavailable(error: unknown): boolean {
  const message = (error instanceof Error ? error.message : String(error)).toLowerCase();
  return FIREBASE_PUSH_MARKERS.some((marker) => message.includes(marker));
}

export type ReminderNotificationCopy = {
  title: string;
  body: string;
  channelName: string;
};

/** System notification copy. The channel name is what Android shows in system settings. */
export const reminderNotificationCopy: Record<AppLanguage, ReminderNotificationCopy> = {
  en: {
    title: 'Air quality alert',
    body: 'The estimated AQI at your saved map spot reached your reminder threshold.',
    channelName: 'Air quality alerts',
  },
  es: {
    title: 'Alerta de calidad del aire',
    body: 'El ICA estimado en el punto guardado del mapa alcanzó tu umbral de recordatorio.',
    channelName: 'Alertas de calidad del aire',
  },
};
