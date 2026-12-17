import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  buildHourlyTimelineChart,
  generateRolling24hHourlySlotIsos,
  rollingTodayQueryFromMs,
  rollingTodayWindowStartMs,
} from './mapTimelineHourly.ts';

test('Today fetch window includes the hourly stamp at the first scrubber hour', () => {
  // 4:52 PM local. The first Today hour is 4:00 PM yesterday, and the pipeline stamps ~:00:04.
  const nowMs = new Date(2026, 11, 16, 16, 52, 35, 830).getTime();
  const windowStart = rollingTodayWindowStartMs(nowMs);
  const queryFrom = rollingTodayQueryFromMs(nowMs);
  const hourStamp = new Date(windowStart + 4_000).toISOString();
  const previousHourStamp = new Date(windowStart - 60 * 60 * 1000 + 4_000).toISOString();

  assert.equal(new Date(windowStart).getHours(), 16);
  assert.equal(new Date(windowStart).getDate(), 15);
  assert.ok(queryFrom < Date.parse(hourStamp));
  assert.ok(Date.parse(hourStamp) >= windowStart);
  assert.ok(Date.parse(previousHourStamp) < queryFrom);

  const slots = generateRolling24hHourlySlotIsos([{ time: hourStamp, avgAqi: 42 }], nowMs);
  const chart = buildHourlyTimelineChart(slots, [{ time: hourStamp, avgAqi: 42 }], hourStamp);
  assert.equal(chart.points[0]?.time, new Date(windowStart).toISOString());
  assert.equal(chart.points[0]?.selectableTime, hourStamp);
  assert.equal(chart.points[0]?.avgAqi, 42);
});
