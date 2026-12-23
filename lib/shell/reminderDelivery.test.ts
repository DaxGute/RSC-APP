import assert from 'node:assert/strict';
import { test } from 'node:test';

import { isAndroidFirebasePushUnavailable } from './reminderDelivery.ts';

test('Firebase init failure is the Android local-only case', () => {
  const error = new Error(
    'Failed to get Expo push token: Default FirebaseApp is not initialized. Make sure to complete the guide at https://docs.expo.dev/push-notifications/fcm-credentials/',
  );
  assert.equal(isAndroidFirebasePushUnavailable(error), true);
});

test('a missing google-services file is the Android local-only case', () => {
  assert.equal(
    isAndroidFirebasePushUnavailable('Default FirebaseApp failed because no default options were found'),
    true,
  );
});

test('Supabase and network failures still roll the reminder back', () => {
  assert.equal(isAndroidFirebasePushUnavailable(new Error('Failed to fetch')), false);
  assert.equal(
    isAndroidFirebasePushUnavailable(new Error('new row violates row-level security policy')),
    false,
  );
  assert.equal(isAndroidFirebasePushUnavailable(new Error('JWT expired')), false);
});
