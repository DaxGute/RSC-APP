import assert from 'node:assert/strict';
import { test } from 'node:test';

import { estimatePm25Shift, maxAbsFieldDiff, morphPm25Field } from './heatmapFieldMorph.ts';

const SIZE = 40;

function blob(centerY: number, centerX: number, peak: number): number[][] {
  const values: number[][] = [];
  for (let y = 0; y < SIZE; y += 1) {
    const row: number[] = [];
    for (let x = 0; x < SIZE; x += 1) {
      const dy = y - centerY;
      const dx = x - centerX;
      row.push(peak * Math.exp(-(dx * dx + dy * dy) / (2 * 4 * 4)));
    }
    values.push(row);
  }
  return values;
}

function peakAt(values: number[][]): { y: number; x: number } {
  let best = 0;
  let yAt = 0;
  let xAt = 0;
  for (let y = 0; y < values.length; y += 1) {
    for (let x = 0; x < values[y].length; x += 1) {
      const value = values[y][x];
      if (value > best) {
        best = value;
        yAt = y;
        xAt = x;
      }
    }
  }
  return { y: yAt, x: xAt };
}

test('morph endpoints match the source and target fields', () => {
  const source = blob(12, 10, 36);
  const target = blob(18, 16, 42);
  const shift = estimatePm25Shift(source, target);
  assert.ok(maxAbsFieldDiff(morphPm25Field(source, target, shift, 0), source) < 1e-4);
  assert.ok(maxAbsFieldDiff(morphPm25Field(source, target, shift, 1), target) < 1e-4);
});

test('a moving hotspot is halfway along its shift at mid-morph', () => {
  const source = blob(12, 10, 40);
  const target = blob(20, 16, 40);
  const shift = estimatePm25Shift(source, target);
  const mid = morphPm25Field(source, target, shift, 0.5);
  const peak = peakAt(mid);
  assert.ok(Math.abs(peak.y - 16) <= 1.5, `peak y ${peak.y}`);
  assert.ok(Math.abs(peak.x - 13) <= 1.5, `peak x ${peak.x}`);
});

test('an in-place intensity change does not invent a slide', () => {
  const source = blob(16, 16, 20);
  const target = blob(16, 16, 35);
  const shift = estimatePm25Shift(source, target);
  let motion = 0;
  for (let i = 0; i < shift.dy.length; i += 1) {
    motion = Math.max(motion, Math.abs(shift.dy[i]), Math.abs(shift.dx[i]));
  }
  assert.ok(motion < 0.75, `motion ${motion}`);
});
