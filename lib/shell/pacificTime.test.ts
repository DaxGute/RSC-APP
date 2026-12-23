import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  addPacificDays,
  alignPacificMsDownToHour,
  dateKeyFromIsoPacific,
  dateKeyPacific,
  generatePacificCalendarDayHourlySlotIsos,
  pacificDayBoundsIso,
  pacificHour,
  pacificWallTimeToUtcMs,
} from './pacificTime.ts';

test('UTC daily stamps map to the Pacific civil date', () => {
  assert.equal(dateKeyFromIsoPacific('2026-12-21T00:07:00.000Z'), '2026-12-20');
  assert.equal(dateKeyFromIsoPacific('2026-07-21T00:07:00.000Z'), '2026-07-20');
  assert.equal(dateKeyFromIsoPacific('2026-12-21'), '2026-12-21');
  assert.equal(dateKeyFromIsoPacific('not-a-date'), null);
});

test('Pacific day bounds cover the 00:07 UTC stamp on the previous Pacific evening', () => {
  const bounds = pacificDayBoundsIso('2026-12-20');
  assert.ok(bounds);
  const stamp = Date.parse('2026-12-21T00:07:00.000Z');
  assert.ok(stamp >= Date.parse(bounds.startIso));
  assert.ok(stamp <= Date.parse(bounds.endIso));
  const nextDay = pacificDayBoundsIso('2026-12-21');
  assert.ok(nextDay);
  assert.ok(stamp < Date.parse(nextDay.startIso));
});

test('spring-forward Pacific day has 23 hourly slots', () => {
  const slots = generatePacificCalendarDayHourlySlotIsos('2026-03-08');
  assert.equal(slots.length, 23);
  assert.equal(pacificHour(new Date(slots[0]!)), 0);
  assert.equal(pacificHour(new Date(slots[1]!)), 1);
  assert.equal(pacificHour(new Date(slots[2]!)), 3);
  assert.equal(dateKeyPacific(new Date(slots[0]!)), '2026-03-08');
  assert.equal(addPacificDays('2026-03-08', 1), '2026-03-09');
});

test('fall-back Pacific day has 25 hourly slots', () => {
  const slots = generatePacificCalendarDayHourlySlotIsos('2026-11-01');
  assert.equal(slots.length, 25);
  const hours = slots.map((iso) => pacificHour(new Date(iso)));
  assert.equal(hours.filter((hour) => hour === 1).length, 2);
  assert.equal(dateKeyPacific(new Date(slots[0]!)), '2026-11-01');
  assert.equal(dateKeyPacific(new Date(slots[slots.length - 1]!)), '2026-11-01');
});

test('hour alignment stays on Pacific hour boundaries across DST', () => {
  const beforeSpring = pacificWallTimeToUtcMs(2026, 3, 8, 1, 30, 0, 0);
  assert.equal(pacificHour(new Date(alignPacificMsDownToHour(beforeSpring))), 1);
  const afterSpring = pacificWallTimeToUtcMs(2026, 3, 8, 3, 15, 0, 0);
  assert.equal(pacificHour(new Date(alignPacificMsDownToHour(afterSpring))), 3);
});
