/**
 * Motion between two PM2.5 fields for the map scrubber.
 * Block-matches where the pattern moved, then warps along that shift while the
 * values settle. A plain blend would dissolve one hotspot and fade another in.
 */

/** Displacement of the source field toward the target, in grid cells. */
export type CellShift = {
  /** Positive moves a feature toward increasing row index (north on lat-ascending grids). */
  dy: Float32Array;
  /** Positive moves a feature toward increasing column index (east). */
  dx: Float32Array;
  rows: number;
  columns: number;
};

const COARSE_FACTOR = 2;
const COARSE_BLOCK = 4;
/** Coarse-cell search. Times COARSE_FACTOR this is the farthest slide we will track. */
const COARSE_RADIUS = 6;
const FINE_BLOCK = 8;
const REFINE_RADIUS = 2;
/**
 * Correlation given up per cell of travel. High enough that a brighter cloud
 * stays put, low enough that a cloud which actually moved still wins.
 */
const SHIFT_COST = 0.05;

type LatticeField = {
  latAsc: number[];
  lonAsc: number[];
  values: number[][];
};

/** Copy or bilinear-resample `source` onto the target lattice. */
export function resampleFieldValues(source: LatticeField, latAsc: number[], lonAsc: number[]): number[][] {
  if (axesMatch(source.latAsc, latAsc) && axesMatch(source.lonAsc, lonAsc)) {
    return source.values.map((row) => row.slice());
  }
  const rows = latAsc.length;
  const columns = lonAsc.length;
  const out: number[][] = [];
  for (let y = 0; y < rows; y += 1) {
    const row: number[] = [];
    const latIndex = axisIndex(source.latAsc, latAsc[y]);
    for (let x = 0; x < columns; x += 1) {
      row.push(bilinear(source.values, latIndex, axisIndex(source.lonAsc, lonAsc[x])));
    }
    out.push(row);
  }
  return out;
}

/** Largest absolute cell difference. Infinity when the fields differ in shape. */
export function maxAbsFieldDiff(a: number[][], b: number[][]): number {
  const rows = a.length;
  const columns = a[0]?.length ?? 0;
  if (rows !== b.length || columns !== (b[0]?.length ?? 0)) return Number.POSITIVE_INFINITY;
  let max = 0;
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < columns; x += 1) {
      max = Math.max(max, Math.abs((a[y]?.[x] ?? 0) - (b[y]?.[x] ?? 0)));
    }
  }
  return max;
}

/**
 * Where features in `source` travel to land on `target`.
 * Both fields must share a shape. Small grids get a zero shift and blend in place.
 */
export function estimatePm25Shift(source: number[][], target: number[][]): CellShift {
  const rows = target.length;
  const columns = target[0]?.length ?? 0;
  if (rows < 8 || columns < 8 || source.length !== rows || (source[0]?.length ?? 0) !== columns) {
    return zeroShift(rows, columns);
  }

  const coarseSource = downsample(source, COARSE_FACTOR);
  const coarseTarget = downsample(target, COARSE_FACTOR);
  const coarse = matchBlocks(coarseSource, coarseTarget, COARSE_BLOCK, COARSE_RADIUS, null);
  const seeded = upsampleBlockShift(coarse, rows, columns, COARSE_FACTOR);
  const fine = matchBlocks(source, target, FINE_BLOCK, REFINE_RADIUS, seeded);
  const painted = paintBlockShift(fine, rows, columns, FINE_BLOCK);
  const blurred = blurShift(painted, 2);
  return blurred;
}

/**
 * Field at progress `t` in [0, 1]. `t = 0` is `source`, `t = 1` is `target`.
 * Samples follow the shift, so a hotspot slides instead of crossfading.
 */
export function morphPm25Field(
  source: number[][],
  target: number[][],
  shift: CellShift,
  t: number,
): number[][] {
  const rows = target.length;
  const columns = target[0]?.length ?? 0;
  const clamped = t <= 0 ? 0 : t >= 1 ? 1 : t;
  const out: number[][] = [];
  for (let y = 0; y < rows; y += 1) {
    const row: number[] = [];
    for (let x = 0; x < columns; x += 1) {
      const index = y * shift.columns + x;
      const dy = shift.dy[index] ?? 0;
      const dx = shift.dx[index] ?? 0;
      const from = sampleInside(source, y - clamped * dy, x - clamped * dx);
      const to = sampleInside(target, y + (1 - clamped) * dy, x + (1 - clamped) * dx);
      if (from == null && to == null) row.push(target[y]?.[x] ?? 0);
      else if (from == null) row.push(to as number);
      else if (to == null) row.push(from);
      else row.push(from * (1 - clamped) + to * clamped);
    }
    out.push(row);
  }
  return out;
}

function zeroShift(rows: number, columns: number): CellShift {
  return {
    dy: new Float32Array(rows * columns),
    dx: new Float32Array(rows * columns),
    rows,
    columns,
  };
}

function axesMatch(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (Math.abs(a[i] - b[i]) > 1e-6) return false;
  }
  return true;
}

/** Index along a uniform ascending or descending axis. */
function axisIndex(axis: number[], value: number): number {
  const last = axis.length - 1;
  if (last <= 0) return 0;
  const span = axis[last] - axis[0];
  if (!(Math.abs(span) > 0)) return 0;
  const t = (value - axis[0]) / span;
  if (t <= 0) return 0;
  if (t >= 1) return last;
  return t * last;
}

function bilinear(field: number[][], y: number, x: number): number {
  const rows = field.length;
  const columns = field[0]?.length ?? 0;
  if (rows === 0 || columns === 0) return 0;
  const yc = clamp(y, 0, rows - 1);
  const xc = clamp(x, 0, columns - 1);
  const y0 = Math.floor(yc);
  const x0 = Math.floor(xc);
  const y1 = Math.min(y0 + 1, rows - 1);
  const x1 = Math.min(x0 + 1, columns - 1);
  const fy = yc - y0;
  const fx = xc - x0;
  const v00 = field[y0]?.[x0] ?? 0;
  const v01 = field[y0]?.[x1] ?? 0;
  const v10 = field[y1]?.[x0] ?? 0;
  const v11 = field[y1]?.[x1] ?? 0;
  return (v00 * (1 - fx) + v01 * fx) * (1 - fy) + (v10 * (1 - fx) + v11 * fx) * fy;
}

/** Bilinear sample, or null when the point leaves the field (no edge smear). */
function sampleInside(field: number[][], y: number, x: number): number | null {
  const rows = field.length;
  const columns = field[0]?.length ?? 0;
  if (y < 0 || x < 0 || y > rows - 1 || x > columns - 1) return null;
  return bilinear(field, y, x);
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function downsample(field: number[][], factor: number): number[][] {
  const rows = Math.floor(field.length / factor);
  const columns = Math.floor((field[0]?.length ?? 0) / factor);
  const out: number[][] = [];
  for (let y = 0; y < rows; y += 1) {
    const row: number[] = [];
    for (let x = 0; x < columns; x += 1) {
      let sum = 0;
      for (let dy = 0; dy < factor; dy += 1) {
        for (let dx = 0; dx < factor; dx += 1) {
          sum += field[y * factor + dy]?.[x * factor + dx] ?? 0;
        }
      }
      row.push(sum / (factor * factor));
    }
    out.push(row);
  }
  return out;
}

type BlockShift = {
  dy: number[][];
  dx: number[][];
  block: number;
};

/**
 * One displacement per block. `seed` is a per-cell shift in this field's cells;
 * the search is centered on the seed at the block origin.
 */
function matchBlocks(
  source: number[][],
  target: number[][],
  block: number,
  radius: number,
  seed: CellShift | null,
): BlockShift {
  const rows = source.length;
  const columns = source[0]?.length ?? 0;
  const blockRows = Math.max(1, Math.floor(rows / block));
  const blockCols = Math.max(1, Math.floor(columns / block));
  const dy: number[][] = [];
  const dx: number[][] = [];
  for (let by = 0; by < blockRows; by += 1) {
    const rowDy: number[] = [];
    const rowDx: number[] = [];
    const y0 = by * block;
    for (let bx = 0; bx < blockCols; bx += 1) {
      const x0 = bx * block;
      let seedDy = 0;
      let seedDx = 0;
      if (seed) {
        const sy = Math.min(rows - 1, y0 + Math.floor(block / 2));
        const sx = Math.min(columns - 1, x0 + Math.floor(block / 2));
        const index = sy * seed.columns + sx;
        seedDy = seed.dy[index] ?? 0;
        seedDx = seed.dx[index] ?? 0;
      }
      const best = bestBlockShift(source, target, y0, x0, block, radius, seedDy, seedDx);
      rowDy.push(best.dy);
      rowDx.push(best.dx);
    }
    dy.push(rowDy);
    dx.push(rowDx);
  }
  return { dy, dx, block };
}

function bestBlockShift(
  source: number[][],
  target: number[][],
  y0: number,
  x0: number,
  block: number,
  radius: number,
  seedDy: number,
  seedDx: number,
): { dy: number; dx: number } {
  const rows = target.length;
  const columns = target[0]?.length ?? 0;
  const baseY = Math.round(seedDy);
  const baseX = Math.round(seedDx);
  let bestScore = Number.NEGATIVE_INFINITY;
  let bestDy = 0;
  let bestDx = 0;
  let found = false;
  for (let oy = -radius; oy <= radius; oy += 1) {
    const dy = baseY + oy;
    const ty = y0 + dy;
    if (ty < 0 || ty + block > rows) continue;
    for (let ox = -radius; ox <= radius; ox += 1) {
      const dx = baseX + ox;
      const tx = x0 + dx;
      if (tx < 0 || tx + block > columns) continue;
      const correlation = blockCorrelation(source, target, y0, x0, ty, tx, block);
      const score = correlation - SHIFT_COST * Math.hypot(dy, dx);
      found = true;
      if (score > bestScore) {
        bestScore = score;
        bestDy = dy;
        bestDx = dx;
      }
    }
  }
  if (!found) return { dy: 0, dx: 0 };
  return { dy: bestDy, dx: bestDx };
}

/** Shape match in [-1, 1]. Flat blocks score 0 so empty air does not drift. */
function blockCorrelation(
  source: number[][],
  target: number[][],
  sy: number,
  sx: number,
  ty: number,
  tx: number,
  block: number,
): number {
  let sumS = 0;
  let sumT = 0;
  let count = 0;
  for (let y = 0; y < block; y += 1) {
    for (let x = 0; x < block; x += 1) {
      sumS += source[sy + y]?.[sx + x] ?? 0;
      sumT += target[ty + y]?.[tx + x] ?? 0;
      count += 1;
    }
  }
  if (count === 0) return 0;
  const meanS = sumS / count;
  const meanT = sumT / count;
  let varS = 0;
  let varT = 0;
  let cov = 0;
  for (let y = 0; y < block; y += 1) {
    for (let x = 0; x < block; x += 1) {
      const ds = (source[sy + y]?.[sx + x] ?? 0) - meanS;
      const dt = (target[ty + y]?.[tx + x] ?? 0) - meanT;
      varS += ds * ds;
      varT += dt * dt;
      cov += ds * dt;
    }
  }
  if (varS < 1e-4 || varT < 1e-4) return 0;
  return cov / Math.sqrt(varS * varT);
}

/** Expand a coarse block shift onto the fine grid (coarse cells × factor). */
function upsampleBlockShift(coarse: BlockShift, rows: number, columns: number, factor: number): CellShift {
  const shift = zeroShift(rows, columns);
  const block = coarse.block * factor;
  for (let by = 0; by < coarse.dy.length; by += 1) {
    for (let bx = 0; bx < coarse.dy[by].length; bx += 1) {
      const dy = coarse.dy[by][bx] * factor;
      const dx = coarse.dx[by][bx] * factor;
      const y1 = Math.min(rows, (by + 1) * block);
      const x1 = Math.min(columns, (bx + 1) * block);
      for (let y = by * block; y < y1; y += 1) {
        for (let x = bx * block; x < x1; x += 1) {
          const index = y * columns + x;
          shift.dy[index] = dy;
          shift.dx[index] = dx;
        }
      }
    }
  }
  return shift;
}

function paintBlockShift(blocks: BlockShift, rows: number, columns: number, block: number): CellShift {
  const shift = zeroShift(rows, columns);
  for (let by = 0; by < blocks.dy.length; by += 1) {
    for (let bx = 0; bx < blocks.dy[by].length; bx += 1) {
      const dy = blocks.dy[by][bx];
      const dx = blocks.dx[by][bx];
      const y1 = Math.min(rows, (by + 1) * block);
      const x1 = Math.min(columns, (bx + 1) * block);
      for (let y = by * block; y < y1; y += 1) {
        for (let x = bx * block; x < x1; x += 1) {
          const index = y * columns + x;
          shift.dy[index] = dy;
          shift.dx[index] = dx;
        }
      }
    }
  }
  return shift;
}

/** Box-blur the shift so neighboring blocks do not tear the field. */
function blurShift(shift: CellShift, passes: number): CellShift {
  let current = shift;
  for (let pass = 0; pass < passes; pass += 1) {
    const next = zeroShift(current.rows, current.columns);
    const { rows, columns } = current;
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < columns; x += 1) {
        let sumDy = 0;
        let sumDx = 0;
        let count = 0;
        for (let oy = -1; oy <= 1; oy += 1) {
          const ny = y + oy;
          if (ny < 0 || ny >= rows) continue;
          for (let ox = -1; ox <= 1; ox += 1) {
            const nx = x + ox;
            if (nx < 0 || nx >= columns) continue;
            const index = ny * columns + nx;
            sumDy += current.dy[index];
            sumDx += current.dx[index];
            count += 1;
          }
        }
        const index = y * columns + x;
        next.dy[index] = sumDy / count;
        next.dx[index] = sumDx / count;
      }
    }
    current = next;
  }
  return current;
}
