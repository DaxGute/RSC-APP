/**
 * Mapbox fill layers: PM2.5 kriging as d3 contour polygons colored by EPA breakpoints.
 * The grid is the same one `computeSsfSelection` samples, so a tap's category matches the fill.
 * Good is left transparent. Isolines stay on the kriging lattice. Outside each fill, a
 * one-cell taper loses opacity in steps. The strips sit past the edge, so they do not
 * stack on the fill.
 * When `morphTransitions` is set, a time change slides the field along where the pattern
 * moved, then settles on the new hour. Paint transitions stay off so Mapbox does not
 * dissolve that motion into a fade.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import Mapbox from '@rnmapbox/maps';
import { contours } from 'd3-contour';
import type { Feature, FeatureCollection, MultiLineString, MultiPolygon, Position } from 'geojson';

import type { CurrentKrigingRow } from '../../lib/shell/supabase';
import {
  PM25_CONTOUR_THRESHOLDS as pm25ContourThresholds,
  pm25BreakpointCategory,
} from '../../lib/shell/airQualityBreakpoints';
import { contourSuperlevelsToBands } from '../../lib/map/contourBands';
import {
  gridXYToLonLat,
  pm25GridToContourFlat,
  rowsToPm25Grid2D,
  type Pm25Grid2D,
} from '../../lib/map/projection/modeling/gridMath';
import {
  estimatePm25Shift,
  maxAbsFieldDiff,
  morphPm25Field,
  resampleFieldValues,
} from '../../lib/map/heatmapFieldMorph';
import { resolveHeatmapGridRows } from '../../lib/map/recomputeKriging';
import type { MapRegion } from '../../lib/map/mapRegionFromData';
import type { SensorPoint } from '../../lib/map/sensorTypes';

/** How far color travels outside the isoline, in kriging cells. */
const EDGE_BLEED_CELLS = 1;
/**
 * Flat strips across that distance. Few enough that each one is still about a
 * pixel wide at city zoom, and many enough that the opacity steps read as a taper.
 */
const TAPER_STEPS = 8;
/** Outer strip first, so a more opaque inner strip paints over the shared edge. */
const TAPER_STEP_ORDER = Array.from({ length: TAPER_STEPS }, (_, step) => TAPER_STEPS - 1 - step);
const METERS_PER_DEG = 111_320;
/** Web-mercator meters per pixel at zoom 0 on the equator. */
const MERCATOR_MPP_AT_ZOOM_0 = 156543.03392;
/** Inclusive zoom stops. Mapbox clamps outside this range. */
const ZOOM_STOP_MIN = 6;
const ZOOM_STOP_MAX = 22;
/** How long a scrub step takes to slide into the next field. */
const MORPH_MS = 340;
/** Cap shape updates. Contours are cheap; the native bridge is not. */
const MORPH_FRAME_MS = 32;
/** Skip the slide when the new hour is already what is on screen. */
const MORPH_EPSILON = 0.35;
/** Mapbox paint transitions default to a fade. Geometry updates must not dissolve. */
const NO_PAINT_TRANSITION = { duration: 0, delay: 0 };

type BandProps = { sortKey: number; color: string; level: number };

const EMPTY_FILLS: FeatureCollection<MultiPolygon, BandProps> = {
  type: 'FeatureCollection',
  features: [],
};
const EMPTY_LINES: FeatureCollection<MultiLineString, BandProps> = {
  type: 'FeatureCollection',
  features: [],
};

/** Kriging grid input; optional gridOverride skips resolveHeatmapGridRows for projection maps. */
type KrigingHeatmapLayerProps = {
  kriging?: CurrentKrigingRow[];
  mapRegion?: MapRegion;
  sensors?: SensorPoint[];
  /** When set with rows, renders this grid directly (no recompute from props). */
  gridOverride?: CurrentKrigingRow[];
  /** Scales fill/line opacity for forecast uncertainty (default 1). */
  opacityScale?: number;
  /** Slide the field between scrub times instead of swapping it. */
  morphTransitions?: boolean;
  /** Prefix for Mapbox source/layer ids when multiple maps are mounted. */
  layerIdPrefix?: string;
};

function fieldSignature(grid: Pm25Grid2D | null): string {
  if (grid == null) return 'empty';
  let sum = 0;
  let mix = 0;
  const rows = grid.values.length;
  const columns = grid.values[0]?.length ?? 0;
  for (let y = 0; y < rows; y += 1) {
    const row = grid.values[y];
    for (let x = 0; x < columns; x += 1) {
      const value = row?.[x] ?? 0;
      sum += value;
      mix = (mix + Math.round(value * 10) * (x + 1 + y * columns)) % 1000003;
    }
  }
  return `${grid.time}|${rows}x${columns}|${sum.toFixed(2)}|${mix}`;
}

function easeOutCubic(t: number): number {
  return 1 - (1 - t) ** 3;
}

/**
 * Play the current field forward into `grid`. A new target interrupts from
 * whatever is on screen, so a fast scrub keeps sliding instead of restarting
 * from a stale hour.
 */
function useMorphedHeatmapGrid(grid: Pm25Grid2D | null, enabled: boolean): Pm25Grid2D | null {
  const gridRef = useRef(grid);
  gridRef.current = grid;
  const shownRef = useRef<Pm25Grid2D | null>(grid);
  const [shown, setShown] = useState<Pm25Grid2D | null>(grid);
  const signature = useMemo(() => fieldSignature(grid), [grid]);

  useEffect(() => {
    if (!enabled) return undefined;
    const next = gridRef.current;
    let raf = 0;
    let cancelled = false;

    const commit = (frame: Pm25Grid2D | null) => {
      shownRef.current = frame;
      setShown(frame);
    };

    const prev = shownRef.current;
    if (next == null || prev == null) {
      commit(next);
      return () => {
        cancelled = true;
      };
    }

    const fromValues = resampleFieldValues(prev, next.latAsc, next.lonAsc);
    if (maxAbsFieldDiff(fromValues, next.values) < MORPH_EPSILON) {
      commit(next);
      return () => {
        cancelled = true;
      };
    }

    const shift = estimatePm25Shift(fromValues, next.values);
    const started = performance.now();
    let lastPaint = 0;

    const tick = (now: number) => {
      if (cancelled) return;
      const raw = Math.min(1, (now - started) / MORPH_MS);
      if (raw < 1 && now - lastPaint < MORPH_FRAME_MS) {
        raf = requestAnimationFrame(tick);
        return;
      }
      lastPaint = now;
      if (raw >= 1) {
        commit(next);
        return;
      }
      commit({
        latAsc: next.latAsc,
        lonAsc: next.lonAsc,
        time: next.time,
        values: morphPm25Field(fromValues, next.values, shift, easeOutCubic(raw)),
      });
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [enabled, signature]);

  return enabled ? (shown ?? grid) : grid;
}

/** Mapbox fillSortKey: higher draws on top so worse PM2.5 bands stay visible. */
function sortKeyForThreshold(level: number): number {
  for (let i = pm25ContourThresholds.length - 1; i >= 0; i -= 1) {
    if (level >= pm25ContourThresholds[i]) return i + 2;
  }
  return 1;
}

function meanCellMeters(grid: Pm25Grid2D): { meters: number; lat: number } {
  const m = grid.latAsc.length;
  const n = grid.lonAsc.length;
  const lat = (grid.latAsc[0] + grid.latAsc[m - 1]) / 2;
  const latStep = Math.abs(grid.latAsc[m - 1] - grid.latAsc[0]) / Math.max(1, m - 1);
  const lonStep = Math.abs(grid.lonAsc[n - 1] - grid.lonAsc[0]) / Math.max(1, n - 1);
  const metersLat = latStep * METERS_PER_DEG;
  const metersLon = lonStep * METERS_PER_DEG * Math.cos((lat * Math.PI) / 180);
  return { meters: (metersLat + metersLon) / 2, lat };
}

/**
 * Pixel size of a ground distance at each zoom stop.
 * Spread into a top-level interpolate. Mapbox rejects `zoom` anywhere else,
 * including inside `*` or `^`.
 */
function zoomScaledPixels(meters: number, lat: number): number[] {
  const stops: number[] = [];
  const cos = Math.abs(Math.cos((lat * Math.PI) / 180));
  for (let zoom = ZOOM_STOP_MIN; zoom <= ZOOM_STOP_MAX; zoom += 1) {
    const metersPerPixel = (MERCATOR_MPP_AT_ZOOM_0 * cos) / 2 ** zoom;
    stops.push(zoom, meters / metersPerPixel);
  }
  return stops;
}

function projectRing(ring: number[][], grid: Pm25Grid2D): Position[] {
  return ring.map(([x, y]) => {
    const { lon, lat } = gridXYToLonLat(x, y, grid);
    return [lon, lat];
  });
}

/** Positive shoelace area means counterclockwise in lon/lat (filled region on the left). */
function ringSignedArea(ring: Position[]): number {
  const closed =
    ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1];
  const n = closed ? ring.length - 1 : ring.length;
  let area = 0;
  for (let i = 0; i < n; i += 1) {
    const [x0, y0] = ring[i];
    const [x1, y1] = ring[(i + 1) % n];
    area += x0 * y1 - x1 * y0;
  }
  return area / 2;
}

/** Counterclockwise in lon/lat. On this map a positive line offset falls outside that ring. */
function orientExteriorOutward(ring: Position[]): Position[] {
  if (ringSignedArea(ring) >= 0) return ring;
  const reversed = [...ring].reverse();
  return reversed;
}

/** Renders EPA-colored PM2.5 contour fills and a feathered isoline on a Mapbox map. */
export function KrigingHeatmapLayer({
  kriging = [],
  mapRegion: _mapRegion,
  sensors = [],
  gridOverride,
  opacityScale = 1,
  morphTransitions = false,
  layerIdPrefix = 'kriging',
}: KrigingHeatmapLayerProps) {
  const targetGrid = useMemo(() => {
    const gridRows =
      gridOverride != null && gridOverride.length > 0
        ? gridOverride
        : resolveHeatmapGridRows({ kriging, sensors });
    const validRows = gridRows.filter(
      (r) => Number.isFinite(r.latitude) && Number.isFinite(r.longitude) && Number.isFinite(r.pm25),
    );
    return rowsToPm25Grid2D(validRows);
  }, [gridOverride, kriging, sensors]);

  const displayGrid = useMorphedHeatmapGrid(targetGrid, morphTransitions);

  // Contour the kriging lattice directly (no subdivision), then project rings to lon/lat.
  const binnedGeoJson = useMemo(() => {
    const grid = displayGrid;
    if (grid == null) {
      return { fills: EMPTY_FILLS, lines: EMPTY_LINES, bleedMeters: 0, bleedLat: 0 };
    }

    const n = grid.lonAsc.length;
    const m = grid.latAsc.length;
    // Values below Good stay in that band. A negative sample would open a hole in the base polygon.
    const values = pm25GridToContourFlat(grid).map((value) => (value < 0 ? 0 : value));
    const contourFeatures = contours().size([n, m]).thresholds(pm25ContourThresholds)(values);
    const bands = contourSuperlevelsToBands(contourFeatures);
    const { meters, lat } = meanCellMeters(grid);

    const fills: Feature<MultiPolygon, BandProps>[] = [];
    const lines: Feature<MultiLineString, BandProps>[] = [];
    for (const band of bands) {
      if (band.polygons.length === 0) continue;
      const level = band.value;
      const category = pm25BreakpointCategory(level);
      if (category.label === 'Good') continue;
      const color = category.bg.toLowerCase();
      const sortKey = sortKeyForThreshold(level);
      const properties = { sortKey, color, level };
      fills.push({
        type: 'Feature',
        id: `${layerIdPrefix}-kband-${level}`,
        geometry: {
          type: 'MultiPolygon',
          coordinates: band.polygons.map((polygon) => polygon.rings.map((ring) => projectRing(ring, grid))),
        },
        properties,
      });
      const strokeRings = band.polygons
        .filter((polygon) => polygon.strokeExterior)
        .map((polygon) => orientExteriorOutward(projectRing(polygon.rings[0], grid)));
      if (strokeRings.length > 0) {
        lines.push({
          type: 'Feature',
          id: `${layerIdPrefix}-kline-${level}`,
          geometry: { type: 'MultiLineString', coordinates: strokeRings },
          properties,
        });
      }
    }

    return {
      fills: { type: 'FeatureCollection', features: fills } as FeatureCollection<MultiPolygon, BandProps>,
      lines: { type: 'FeatureCollection', features: lines } as FeatureCollection<MultiLineString, BandProps>,
      bleedMeters: meters * EDGE_BLEED_CELLS,
      bleedLat: lat,
    };
  }, [displayGrid, layerIdPrefix]);

  const fillOpacity = 0.3 * opacityScale;
  const bleedMeters = binnedGeoJson.bleedMeters;
  const bleedLat = binnedGeoJson.bleedLat;
  const stripWidthStops = zoomScaledPixels(bleedMeters / TAPER_STEPS, bleedLat);

  if (binnedGeoJson.fills.features.length === 0) return null;

  // Model projection map uses fixed ids so it does not clash with the main map tab.
  const sourceId =
    layerIdPrefix === 'model-projection' ? 'model-projection-source' : `${layerIdPrefix}-heat-source`;
  const fillId =
    layerIdPrefix === 'model-projection' ? 'model-projection-fill-layer' : `${layerIdPrefix}-binned-fill-layer`;
  const lineSourceId =
    layerIdPrefix === 'model-projection' ? 'model-projection-line-source' : `${layerIdPrefix}-heat-line-source`;
  const lineBleedId =
    layerIdPrefix === 'model-projection'
      ? 'model-projection-line-bleed-layer'
      : `${layerIdPrefix}-binned-line-bleed-layer`;

  return (
    <>
      <Mapbox.ShapeSource id={sourceId} shape={binnedGeoJson.fills}>
        <Mapbox.FillLayer
          id={fillId}
          style={{
            fillSortKey: ['get', 'sortKey'],
            fillColor: ['get', 'color'],
            fillColorTransition: NO_PAINT_TRANSITION,
            fillOpacity,
            fillOpacityTransition: NO_PAINT_TRANSITION,
            fillAntialias: true,
          }}
        />
      </Mapbox.ShapeSource>
      {binnedGeoJson.lines.features.length > 0 ? (
        <Mapbox.ShapeSource id={lineSourceId} shape={binnedGeoJson.lines}>
          {TAPER_STEP_ORDER.map((step) => {
            const along = (step + 0.5) / TAPER_STEPS;
            const offsetStops = zoomScaledPixels(bleedMeters * along, bleedLat);
            return (
              <Mapbox.LineLayer
                key={`${lineBleedId}-${step}`}
                id={`${lineBleedId}-${step}`}
                style={{
                  lineSortKey: ['get', 'sortKey'],
                  lineColor: ['get', 'color'],
                  lineColorTransition: NO_PAINT_TRANSITION,
                  lineOpacity: (1 - along) * fillOpacity,
                  lineOpacityTransition: NO_PAINT_TRANSITION,
                  lineWidth: ['interpolate', ['exponential', 2], ['zoom'], ...stripWidthStops],
                  lineOffset: ['interpolate', ['exponential', 2], ['zoom'], ...offsetStops],
                  lineBlur: 0,
                  lineJoin: 'round',
                  lineCap: 'butt',
                }}
              />
            );
          })}
        </Mapbox.ShapeSource>
      ) : null}
    </>
  );
}
