/**
 * Opens the map on the saved reminder when the user taps an air-quality alert.
 * Works for a notification delivered while the app is open and for a cold start.
 * iOS and Android share this path. The notification payload carries lat/lon;
 * older notifications fall back to the on-device reminder.
 */
import * as Notifications from 'expo-notifications';
import { useCallback, useEffect, useRef, useState } from 'react';

import { readStoredReminderCoordinate } from './useAirQualityReminder';
import { REMINDER_NOTIFICATION_KIND } from '../lib/shell/reminderDelivery';

export type AqiNotificationOpen = {
  lat: number;
  lon: number;
  /** Changes on every open so a second tap of the same pin still focuses the map. */
  nonce: number;
};

function coordinateFromData(data: Record<string, unknown> | undefined): { lat: number; lon: number } | null {
  if (data == null) return null;
  if (data.kind != null && data.kind !== REMINDER_NOTIFICATION_KIND) return null;
  const lat = Number(data.lat);
  const lon = Number(data.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return { lat, lon };
}

async function coordinateFromResponse(
  response: Notifications.NotificationResponse,
): Promise<{ lat: number; lon: number } | null> {
  const fromData = coordinateFromData(
    response.notification.request.content.data as Record<string, unknown> | undefined,
  );
  if (fromData) return fromData;
  return readStoredReminderCoordinate();
}

/** Latest reminder notification the user opened, or null before the first tap. */
export function useAqiNotificationOpen(): AqiNotificationOpen | null {
  const [target, setTarget] = useState<AqiNotificationOpen | null>(null);
  const seenId = useRef<string | null>(null);

  const open = useCallback(async (response: Notifications.NotificationResponse | null) => {
    if (response == null) return;
    const id = response.notification.request.identifier;
    if (id && seenId.current === id) return;
    const coordinate = await coordinateFromResponse(response);
    if (coordinate == null) return;
    if (id) seenId.current = id;
    setTarget({ lat: coordinate.lat, lon: coordinate.lon, nonce: Date.now() });
  }, []);

  useEffect(() => {
    void Notifications.getLastNotificationResponseAsync()
      .then(open)
      .catch((err) => {
        console.error('[useAqiNotificationOpen] last response', err);
      });
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      void open(response);
    });
    return () => subscription.remove();
  }, [open]);

  return target;
}
