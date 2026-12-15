/**
 * Mapbox fill layers: PM2.5 kriging as d3 contour polygons colored by EPA breakpoints.
 * The grid is the same one `computeSsfSelection` samples, so a tap's category matches the fill.
 * Good is left transparent. Isolines stay on the kriging lattice and bleed by one cell.
 */
import { useMemo } from 'react';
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
import { resolveHeatmapGridRows } from '../../lib/map/recomputeKriging';
import type { MapRegion } from '../../lib/map/mapRegionFromData';
import type { SensorPoint } from '../../lib/map/sensorTypes';

/** How many kriging cells the isoline feather covers, on the ground. */
const EDGE_BLEED_CELLS = 1;
const METERS_PER_DEG = 111_320;
/** Web-mercator meters per pixel at zoom 0 on the equator. */
const MERCATOR_MPP_AT_ZOOM_0 = 156543.03392;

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
  /** Prefix for Mapbox source/layer ids when multiple maps are mounted. */
  layerIdPrefix?: string;
};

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

/** Pixel size of a ground distance at this latitude, across map zoom levels. */
function zoomScaledPixels(meters: number, lat: number): number[] {
  const expr: number[] = [];
  const cos = Math.cos((lat * Math.PI) / 180);
  for (let zoom = 6; zoom <= 20; zoom += 1) {
    const metersPerPixel = (MERCATOR_MPP_AT_ZOOM_0 * cos) / 2 ** zoom;
    expr.push(zoom, meters / metersPerPixel);
  }
  return expr;
}

function projectRing(ring: number[][], grid: Pm25Grid2D): Position[] {
  return ring.map(([x, y]) => {
    const { lon, lat } = gridXYToLonLat(x, y, grid);
    return [lon, lat];
  });
}

/** Renders EPA-colored PM2.5 contour fills and a feathered isoline on a Mapbox map. */
export function KrigingHeatmapLayer({
  kriging = [],
  mapRegion: _mapRegion,
  sensors = [],
  gridOverride,
  opacityScale = 1,
  layerIdPrefix = 'kriging',
}: KrigingHeatmapLayerProps) {
  // Contour the kriging lattice directly (no subdivision), then project rings to lon/lat.
  const binnedGeoJson = useMemo(() => {
    const gridRows =
      gridOverride != null && gridOverride.length > 0
        ? gridOverride
        : resolveHeatmapGridRows({ kriging, sensors });
    const validRows = gridRows.filter(
      (r) => Number.isFinite(r.latitude) && Number.isFinite(r.longitude) && Number.isFinite(r.pm25),
    );
    const grid = rowsToPm25Grid2D(validRows);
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
        .map((polygon) => projectRing(polygon.rings[0], grid));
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
  }, [gridOverride, kriging, layerIdPrefix, sensors]);

  const fillOpacity = 0.3 * opacityScale;
  const lineBleedOpacity = 0.4 * opacityScale;
  const bleedWidth = zoomScaledPixels(binnedGeoJson.bleedMeters, binnedGeoJson.bleedLat);
  const bleedBlur = zoomScaledPixels(binnedGeoJson.bleedMeters * 0.75, binnedGeoJson.bleedLat);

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
            fillOpacity,
            fillAntialias: true,
          }}
        />
      </Mapbox.ShapeSource>
      {binnedGeoJson.lines.features.length > 0 ? (
        <Mapbox.ShapeSource id={lineSourceId} shape={binnedGeoJson.lines}>
          <Mapbox.LineLayer
            id={lineBleedId}
            style={{
              lineSortKey: ['get', 'sortKey'],
              lineColor: ['get', 'color'],
              lineOpacity: lineBleedOpacity,
              lineWidth: ['interpolate', ['exponential', 2], ['zoom'], ...bleedWidth],
              lineBlur: ['interpolate', ['exponential', 2], ['zoom'], ...bleedBlur],
              lineJoin: 'round',
              lineCap: 'round',
            }}
          />
        </Mapbox.ShapeSource>
      ) : null}
    </>
  );
}
