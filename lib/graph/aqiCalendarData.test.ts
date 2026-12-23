import assert from 'node:assert/strict';
import { test } from 'node:test';

import { dateKeyFromIso } from './aqiCalendarData.ts';

test('dateKeyFromIso uses the Pacific civil date for daily pipeline stamps', () => {
  assert.equal(dateKeyFromIso('2026-12-21T00:07:00.000Z'), '2026-12-20');
  assert.equal(dateKeyFromIso('2026-12-21'), '2026-12-21');
  assert.equal(dateKeyFromIso('not-a-date'), null);
});
