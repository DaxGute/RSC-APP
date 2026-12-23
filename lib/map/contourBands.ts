/**
 * Turn d3-contour superlevel sets (≥ threshold) into non-overlapping category bands.
 * Isoline vertices stay on the marching-squares boundary so the fill matches the field.
 */

export type ContourRing = number[][];

type PolygonRings = ContourRing[];

export type ContourBandPolygon = {
  /** [exterior, ...holes] in d3-contour index space. */
  rings: PolygonRings;
  /** False for the domain rectangle of the lowest band; its border is not an isoline. */
  strokeExterior: boolean;
};

export type ContourBand = {
  value: number;
  polygons: ContourBandPolygon[];
};

type Superlevel = {
  value: number;
  polygons: PolygonRings[];
};

function openRing(ring: ContourRing): ContourRing {
  if (ring.length > 1) {
    const a = ring[0];
    const b = ring[ring.length - 1];
    if (a[0] === b[0] && a[1] === b[1]) return ring.slice(0, -1);
  }
  return ring;
}

function closeRing(ring: ContourRing): ContourRing {
  if (ring.length === 0) return ring;
  const a = ring[0];
  const b = ring[ring.length - 1];
  if (a[0] === b[0] && a[1] === b[1]) return ring;
  return [...ring, [a[0], a[1]]];
}

function reverseRing(ring: ContourRing): ContourRing {
  return closeRing([...openRing(ring)].reverse());
}

function pointInRing(ring: ContourRing, x: number, y: number): boolean {
  const pts = openRing(ring);
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0];
    const yi = pts[i][1];
    const xj = pts[j][0];
    const yj = pts[j][1];
    const intersects = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

function pointInPolygon(rings: PolygonRings, x: number, y: number): boolean {
  if (rings.length === 0 || !pointInRing(rings[0], x, y)) return false;
  for (let i = 1; i < rings.length; i += 1) {
    if (pointInRing(rings[i], x, y)) return false;
  }
  return true;
}

function ringArea(ring: ContourRing): number {
  const pts = openRing(ring);
  let area = 0;
  for (let i = 0; i < pts.length; i += 1) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];
    area += x0 * y1 - x1 * y0;
  }
  return area / 2;
}

function interiorPoint(ring: ContourRing): [number, number] {
  const pts = openRing(ring);
  if (pts.length === 0) return [0, 0];
  let twice = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < pts.length; i += 1) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];
    const cross = x0 * y1 - x1 * y0;
    twice += cross;
    cx += (x0 + x1) * cross;
    cy += (y0 + y1) * cross;
  }
  const centroid: [number, number] =
    Math.abs(twice) < 1e-9
      ? [
          pts.reduce((sum, p) => sum + p[0], 0) / pts.length,
          pts.reduce((sum, p) => sum + p[1], 0) / pts.length,
        ]
      : [cx / (3 * twice), cy / (3 * twice)];
  if (pointInRing(ring, centroid[0], centroid[1])) return centroid;
  for (let i = 0; i < pts.length; i += 1) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];
    const x = ((x0 + x1) / 2) * 0.85 + centroid[0] * 0.15;
    const y = ((y0 + y1) / 2) * 0.85 + centroid[1] * 0.15;
    if (pointInRing(ring, x, y)) return [x, y];
  }
  return centroid;
}

/** A point in the filled polygon, including when the outer-ring centroid falls in a hole. */
function polygonInteriorPoint(rings: PolygonRings): [number, number] {
  const outerCentroid = interiorPoint(rings[0]);
  if (pointInPolygon(rings, outerCentroid[0], outerCentroid[1])) return outerCentroid;
  const pts = openRing(rings[0]);
  const step = Math.max(1, Math.floor(pts.length / 16));
  for (let i = 0; i < pts.length; i += step) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];
    const mx = (x0 + x1) / 2;
    const my = (y0 + y1) / 2;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    for (const sign of [1, -1]) {
      for (const dist of [0.05, 0.25, 0.75]) {
        const x = mx + nx * sign * dist;
        const y = my + ny * sign * dist;
        if (pointInPolygon(rings, x, y)) return [x, y];
      }
    }
  }
  return outerCentroid;
}

function ringTouchesPolygon(ring: ContourRing, rings: PolygonRings): boolean {
  const pts = openRing(ring);
  const step = Math.max(1, Math.floor(pts.length / 8));
  for (let i = 0; i < pts.length; i += step) {
    if (pointInPolygon(rings, pts[i][0], pts[i][1])) return true;
  }
  const [x, y] = interiorPoint(ring);
  return pointInPolygon(rings, x, y);
}

function subtractPolygon(subject: ContourBandPolygon, clip: PolygonRings): ContourBandPolygon[] {
  if (clip.length === 0 || Math.abs(ringArea(clip[0])) < 1e-6) return [subject];
  const [cx, cy] = polygonInteriorPoint(clip);
  if (!pointInPolygon(subject.rings, cx, cy)) {
    const [sx, sy] = polygonInteriorPoint(subject.rings);
    if (pointInPolygon(clip, sx, sy)) return [];
    return [subject];
  }

  const subjectHoles = subject.rings.slice(1);
  const holesOutsideClip = subjectHoles.filter((hole) => {
    const [hx, hy] = interiorPoint(hole);
    return !pointInRing(clip[0], hx, hy);
  });
  const result: ContourBandPolygon[] = [
    {
      rings: [subject.rings[0], ...holesOutsideClip, reverseRing(clip[0])],
      strokeExterior: subject.strokeExterior,
    },
  ];

  for (const hole of clip.slice(1)) {
    if (!ringTouchesPolygon(hole, subject.rings)) continue;
    const islandHoles = subjectHoles.filter((subjectHole) => {
      const [hx, hy] = interiorPoint(subjectHole);
      return pointInRing(hole, hx, hy);
    });
    result.push({
      rings: [reverseRing(hole), ...islandHoles],
      strokeExterior: true,
    });
  }
  return result.filter((polygon) => Math.abs(ringArea(polygon.rings[0])) > 1e-4);
}

/**
 * Convert ascending d3-contour superlevel MultiPolygons into category bands.
 * Each band is the region at or above its threshold and below the next one.
 */
export function contourSuperlevelsToBands(
  levels: Array<{ value: number; coordinates: number[][][][] }>,
): ContourBand[] {
  const superlevels: Superlevel[] = levels
    .map((level) => ({
      value: level.value,
      polygons: level.coordinates.filter((polygon) => polygon.length > 0 && polygon[0].length >= 4),
    }))
    .filter((level) => level.polygons.length > 0)
    .sort((a, b) => a.value - b.value);

  return superlevels.map((level, index) => {
    let polygons: ContourBandPolygon[] = level.polygons.map((rings) => ({
      rings,
      // The Good (0) superlevel is the grid rectangle, not an isoline.
      strokeExterior: level.value > 0,
    }));
    const higher = superlevels.slice(index + 1).find((candidate) => candidate.polygons.length > 0);
    if (higher) {
      for (const clip of higher.polygons) {
        polygons = polygons.flatMap((polygon) => subtractPolygon(polygon, clip));
      }
    }
    return {
      value: level.value,
      polygons,
    };
  });
}
