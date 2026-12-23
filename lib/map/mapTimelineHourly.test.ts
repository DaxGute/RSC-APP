import assert from 'node:assert/strict';
import { test } from 'node:test';

import { dateKeyPacific, pacificHour, pacificWallTimeToUtcMs } from '../shell/pacificTime.ts';
import {
  buildHourlyTimelineChart,
  generateRolling24hHourlySlotIsos,
  rollingTodayQueryFromMs,
  rollingTodayWindowStartMs,
} from './mapTimelineHourly.ts';

test('Today fetch window includes the hourly stamp at the first scrubber hour', () => {
  // 4:52 PM Pacific. The first Today hour is 4:00 PM yesterday, and the pipeline stamps ~:00:04.
  const nowMs = pacificWallTimeToUtcMs(2026, 12, 16, 16, 52, 35, 830);
  const windowStart = rollingTodayWindowStartMs(nowMs);
  const queryFrom = rollingTodayQueryFromMs(nowMs);
  const hourStamp = new Date(windowStart + 4_000).toISOString();
  const previousHourStamp = new Date(windowStart - 60 * 60 * 1000 + 4_000).toISOString();

  assert.equal(pacificHour(new Date(windowStart)), 16);
  assert.equal(dateKeyPacific(new Date(windowStart)), '2026-12-15');
  assert.ok(queryFrom < Date.parse(hourStamp));
  assert.ok(Date.parse(hourStamp) >= windowStart);
  assert.ok(Date.parse(previousHourStamp) < queryFrom);

  const slots = generateRolling24hHourlySlotIsos([{ time: hourStamp, avgAqi: 42 }], nowMs);
  const chart = buildHourlyTimelineChart(slots, [{ time: hourStamp, avgAqi: 42 }], hourStamp);
  assert.equal(chart.points[0]?.time, new Date(windowStart).toISOString());
  assert.equal(chart.points[0]?.selectableTime, hourStamp);
  assert.equal(chart.points[0]?.avgAqi, 42);
});
