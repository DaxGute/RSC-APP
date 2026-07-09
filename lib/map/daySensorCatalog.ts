/**
 * Day-mode sensor catalog: union of sensors that reported within a 24h window.
 * Used to render inactive (empty) markers when a sensor has no reading at the scrubbed time.
 */
import type { ClarityRow, PurpleAirRow } from '../shell/supabase';
import { normalizeSensorIndex, type MapSensorMarker, type SensorPoint, type SensorSource } from './sensorTypes';

export type DaySensorCatalogEntry = {
  sensorIndex: number | string;
  source: SensorSource;
  name?: string | null;
  latitude: number;
  longitude: number;
  lastReading: { time: string; pm25: number };
};

/** Stable key for deduplicating sensors across PurpleAir and Clarity feeds. */
export function sensorIdentityKey(source: SensorSource, sensorIndex: number | string): string {
  return `${source}:${sensorIndex}`;
}

type CatalogAccumulator = DaySensorCatalogEntry & { lastMs: number };

function ingestFeedRow(
  map: Map<string, CatalogAccumulator>,
  source: SensorSource,
  row: {
    sensor_index: unknown;
    name?: string | null;
    latitude: number | null | undefined;
    longitude: number | null | undefined;
    pm25: number | null | undefined;
    time: string | null | undefined;
  },
  dayKey?: string,
) {
  const sensorIndex = normalizeSensorIndex(row.sensor_index);
  if (
    sensorIndex == null ||
    row.pm25 == null ||
    !Number.isFinite(row.pm25) ||
    row.latitude == null ||
    row.longitude == null ||
    !Number.isFinite(row.latitude) ||
    !Number.isFinite(row.longitude) ||
    !row.time
  ) {
    return;
  }
  if (dayKey) {
    const rowDay = dateKeyLocal(new Date(row.time));
    if (rowDay !== dayKey) return;
  }
  const ms = new Date(row.time).getTime();
  if (!Number.isFinite(ms)) return;
  const key = sensorIdentityKey(source, sensorIndex);
  const existing = map.get(key);
  if (existing && ms <= existing.lastMs) return;
  map.set(key, {
    sensorIndex,
    source,
    name: row.name ?? null,
    latitude: row.latitude,
    longitude: row.longitude,
    lastReading: { time: row.time, pm25: row.pm25 },
    lastMs: ms,
  });
}

function dateKeyLocal(date: Date): string {
  const y = date.getFullYear();
  const m = `${date.getMonth() + 1}`.padStart(2, '0');
  const d = `${date.getDate()}`.padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Union of sensors with at least one valid reading in the feed window (optionally filtered to one calendar day). */
export function buildDaySensorCatalog(
  purple: PurpleAirRow[] | null | undefined,
  clarity: ClarityRow[] | null | undefined,
  dayKey?: string,
): DaySensorCatalogEntry[] {
  const map = new Map<string, CatalogAccumulator>();
  for (const row of purple ?? []) ingestFeedRow(map, 'purple_air', row, dayKey);
  for (const row of clarity ?? []) ingestFeedRow(map, 'clarity', row, dayKey);
  return Array.from(map.values()).map(({ lastMs: _lastMs, ...entry }) => entry);
}

/** Merge catalog with the active snapshot at the scrubbed time for map marker rendering. */
export function buildMapSensorsFromCatalog(
  catalog: readonly DaySensorCatalogEntry[],
  activeSensors: readonly SensorPoint[],
): MapSensorMarker[] {
  const activeByKey = new Map<string, SensorPoint>();
  for (const s of activeSensors) {
    activeByKey.set(sensorIdentityKey(s.source, s.sensorIndex), s);
  }
  const catalogKeys = new Set<string>();
  const markers: MapSensorMarker[] = catalog.map((entry) => {
    const key = sensorIdentityKey(entry.source, entry.sensorIndex);
    catalogKeys.add(key);
    const active = activeByKey.get(key);
    if (active) {
      return { ...active, hasReadingAtTime: true };
    }
    return {
      sensorIndex: entry.sensorIndex,
      name: entry.name,
      latitude: entry.latitude,
      longitude: entry.longitude,
      pm25: entry.lastReading.pm25,
      source: entry.source,
      time: entry.lastReading.time,
      hasReadingAtTime: false,
    };
  });
  for (const s of activeSensors) {
    const key = sensorIdentityKey(s.source, s.sensorIndex);
    if (!catalogKeys.has(key)) {
      markers.push({ ...s, hasReadingAtTime: true });
    }
  }
  return markers;
}
