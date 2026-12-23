import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  aqiCategory,
  aqiMeetsReminderThreshold,
  aqiToPm25,
  meanPm25ToAqi,
  meanValidPm25,
  pm25BreakpointCategory,
  pm25ToAqi,
  reminderBandToAqiThreshold,
} from './airQualityBreakpoints.ts';

test('pm25ToAqi truncates to 0.1 µg/m³ and maps EPA breakpoints', () => {
  assert.equal(pm25ToAqi(null), null);
  assert.equal(pm25ToAqi(-1), null);
  assert.equal(pm25ToAqi(Number.NaN), null);
  assert.equal(pm25ToAqi(0), 0);
  assert.equal(pm25ToAqi(9.0), 50);
  assert.equal(pm25ToAqi(9.09), 50);
  assert.equal(pm25ToAqi(9.1), 51);
  assert.equal(pm25ToAqi(35.4), 100);
  assert.equal(pm25ToAqi(35.5), 101);
  assert.equal(pm25ToAqi(55.4), 150);
  assert.equal(pm25ToAqi(55.5), 151);
  assert.equal(pm25ToAqi(125.4), 200);
  assert.equal(pm25ToAqi(125.5), 201);
  assert.equal(pm25ToAqi(500.4), 500);
  assert.equal(pm25ToAqi(500.5), 500);
});

test('meanPm25ToAqi averages valid PM2.5 before EPA conversion', () => {
  assert.equal(meanValidPm25([9.0, 9.2]), 9.1);
  assert.equal(meanPm25ToAqi([9.0, 9.2]), 51);
  assert.equal(pm25ToAqi(9.0), 50);
  assert.equal(pm25ToAqi(9.2), 51);
  assert.equal(meanPm25ToAqi([9.0, null, Number.NaN, -1, 9.2]), 51);
  assert.equal(meanPm25ToAqi([null, undefined]), null);
});

test('aqiToPm25 inverts rounded AQI within each EPA segment', () => {
  assert.equal(aqiToPm25(null), null);
  assert.equal(aqiToPm25(0), 0);
  assert.equal(aqiToPm25(50), 9);
  assert.equal(aqiToPm25(51), 9.1);
  assert.equal(aqiToPm25(500), 500.4);
});

test('category helpers use EPA index and concentration edges', () => {
  assert.equal(aqiCategory(50).label, 'Good');
  assert.equal(aqiCategory(51).label, 'Moderate');
  assert.equal(aqiCategory(101).label, 'Unhealthy for Sensitive Groups');
  assert.equal(pm25BreakpointCategory(9.0).label, 'Good');
  assert.equal(pm25BreakpointCategory(9.1).label, 'Moderate');
  assert.equal(pm25BreakpointCategory(9.09).label, 'Good');
});

test('reminder thresholds fire at the selected EPA band floor', () => {
  assert.equal(reminderBandToAqiThreshold(0), 51);
  assert.equal(reminderBandToAqiThreshold(1), 51);
  assert.equal(reminderBandToAqiThreshold(2), 101);
  assert.equal(aqiMeetsReminderThreshold(50, 1), false);
  assert.equal(aqiMeetsReminderThreshold(51, 1), true);
  assert.equal(aqiMeetsReminderThreshold(100, 2), false);
  assert.equal(aqiMeetsReminderThreshold(101, 2), true);
  assert.equal(aqiMeetsReminderThreshold(null, 1), false);
});
