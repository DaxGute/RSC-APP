/**
 * Supabase reads for PurpleAir, Clarity, and daily AQI tables.
 * Handles PostgREST row limits via paginated `.range()` where full snapshots are needed.
 */

import { supabase } from './supabase';

import type { ClarityRow, DailySensorAqiRow, PurpleAirRow } from './supabase';

/** Normalized PostgREST error surfaced to hooks and screens. */
export type FetchError = { message: string; details?: string };

/** Which sensor table a paired PurpleAir + Clarity read is touching. */
export type SensorFetchSource = 'purple-air' | 'clarity';

/** Optional progress for the load splash. Data results are unchanged. */
export type SensorFetchProgress = {
  onFinish?: (source: SensorFetchSource) => void;
};

/**
 * PostgREST `max-rows` default on Supabase is 1000. If you request a larger
 * `.range()`, the server still returns at most this many rows — so comparing
 * `batch.length` to a bigger "page size" stops pagination after the first batch.
 */
const POSTGREST_MAX_ROWS_PER_REQUEST = 1000;

/**
 * Paginated range reads load every row in `[from, to]` until a short page; this
 * ceiling only guards pathological tables (memory / request storms).
 */
const SENSOR_RANGE_HARD_MAX = 2_000_000;

/**
 * Must stay at or below PostgREST `max-rows` for the project (Supabase default 1000).
 */
const SENSOR_RANGE_PAGE_SIZE = POSTGREST_MAX_ROWS_PER_REQUEST;

/** Scanning `time` (+ tie-breaker) for distinct pipeline stamps. */
const PIPELINE_TIME_PAGE_SIZE = POSTGREST_MAX_ROWS_PER_REQUEST;
const PIPELINE_TIME_SCAN_HARD_MAX = 2_000_000;

const SENSOR_COLUMNS = 'sensor_index,name,latitude,longitude,pm25,time';
const DAILY_SENSOR_AQI_COLUMNS =
  'source,sensor_index,name,latitude,longitude,pm25,aqi,time,reading_count';

function mapError(err: { message: string; details?: string; hint?: string }): FetchError {
  return {
    message: err.message,
    details: [err.details, err.hint].filter(Boolean).join(' — ') || undefined,
  };
}

async function fetchPurpleAirReadingsBetweenPaginated(
  fromRecordedTime: string,
  toRecordedTime: string,
): Promise<{ data: PurpleAirRow[] | null; error: FetchError | null }> {
  const rows: PurpleAirRow[] = [];
  let offset = 0;
  while (rows.length < SENSOR_RANGE_HARD_MAX) {
    const end = offset + SENSOR_RANGE_PAGE_SIZE - 1;
    const { data, error } = await supabase
      .from('purple_air')
      .select(SENSOR_COLUMNS)
      .gte('time', fromRecordedTime)
      .lte('time', toRecordedTime)
      .order('time', { ascending: true })
      .order('sensor_index', { ascending: true })
      .range(offset, end);
    if (error) {
      return { data: null, error: mapError(error) };
    }
    const batch = (data ?? []) as PurpleAirRow[];
    if (batch.length === 0) break;
    for (const r of batch) {
      rows.push(r);
      if (rows.length >= SENSOR_RANGE_HARD_MAX) break;
    }
    if (rows.length >= SENSOR_RANGE_HARD_MAX) break;
    offset += batch.length;
    if (batch.length < SENSOR_RANGE_PAGE_SIZE) break;
  }
  return { data: rows, error: null };
}

async function fetchClarityReadingsBetweenPaginated(
  fromRecordedTime: string,
  toRecordedTime: string,
): Promise<{ data: ClarityRow[] | null; error: FetchError | null }> {
  const rows: ClarityRow[] = [];
  let offset = 0;
  while (rows.length < SENSOR_RANGE_HARD_MAX) {
    const end = offset + SENSOR_RANGE_PAGE_SIZE - 1;
    const { data, error } = await supabase
      .from('clarity')
      .select(SENSOR_COLUMNS)
      .gte('time', fromRecordedTime)
      .lte('time', toRecordedTime)
      .order('time', { ascending: true })
      .order('sensor_index', { ascending: true })
      .range(offset, end);
    if (error) {
      return { data: null, error: mapError(error) };
    }
    const batch = (data ?? []) as ClarityRow[];
    if (batch.length === 0) break;
    for (const r of batch) {
      rows.push(r);
      if (rows.length >= SENSOR_RANGE_HARD_MAX) break;
    }
    if (rows.length >= SENSOR_RANGE_HARD_MAX) break;
    offset += batch.length;
    if (batch.length < SENSOR_RANGE_PAGE_SIZE) break;
  }
  return { data: rows, error: null };
}

/**
 * All PurpleAir + Clarity rows in an inclusive recorded-time range.
 * Use for day-level summaries (e.g., calendar heat cells).
 */
export async function fetchSensorReadingsBetweenRecordedTimes(
  fromRecordedTime: string,
  toRecordedTime: string,
  progress?: SensorFetchProgress,
): Promise<{
  purpleAir: PurpleAirRow[] | null;
  clarity: ClarityRow[] | null;
  error: FetchError | null;
}> {
  const [purple, clarity] = await Promise.all([
    fetchPurpleAirReadingsBetweenPaginated(fromRecordedTime, toRecordedTime).then((result) => {
      progress?.onFinish?.('purple-air');
      return result;
    }),
    fetchClarityReadingsBetweenPaginated(fromRecordedTime, toRecordedTime).then((result) => {
      progress?.onFinish?.('clarity');
      return result;
    }),
  ]);
  const err = purple.error ?? clarity.error;
  return {
    purpleAir: purple.data,
    clarity: clarity.data,
    error: err,
  };
}

/** Paginated `daily_sensor_aqi` rows in an inclusive `time` range. */
export async function fetchDailySensorAqiBetweenRecordedTimes(
  fromRecordedTime: string,
  toRecordedTime: string,
): Promise<{
  data: DailySensorAqiRow[] | null;
  error: FetchError | null;
}> {
  const rows: DailySensorAqiRow[] = [];
  let offset = 0;
  while (rows.length < SENSOR_RANGE_HARD_MAX) {
    const end = offset + SENSOR_RANGE_PAGE_SIZE - 1;
    const { data, error } = await supabase
      .from('daily_sensor_aqi')
      .select(DAILY_SENSOR_AQI_COLUMNS)
      .gte('time', fromRecordedTime)
      .lte('time', toRecordedTime)
      .order('time', { ascending: true })
      .order('sensor_index', { ascending: true })
      .order('source', { ascending: true })
      .range(offset, end);
    if (error) {
      return { data: null, error: mapError(error) };
    }
    const batch = (data ?? []) as DailySensorAqiRow[];
    if (batch.length === 0) break;
    for (const r of batch) {
      rows.push(r);
      if (rows.length >= SENSOR_RANGE_HARD_MAX) break;
    }
    if (rows.length >= SENSOR_RANGE_HARD_MAX) break;
    offset += batch.length;
    if (batch.length < SENSOR_RANGE_PAGE_SIZE) break;
  }
  return { data: rows, error: null };
}

/** Minimal columns (`time`, `aqi`, `pm25`) for the full daily table — calendar year view. */
export async function fetchDailySensorAqiCalendarRows(): Promise<{
  data: DailySensorAqiRow[] | null;
  error: FetchError | null;
}> {
  const rows: DailySensorAqiRow[] = [];
  let offset = 0;
  while (rows.length < SENSOR_RANGE_HARD_MAX) {
    const end = offset + SENSOR_RANGE_PAGE_SIZE - 1;
    const { data, error } = await supabase
      .from('daily_sensor_aqi')
      .select('time,aqi,pm25')
      .order('time', { ascending: true })
      .order('sensor_index', { ascending: true })
      .order('source', { ascending: true })
      .range(offset, end);
    if (error) {
      return { data: null, error: mapError(error) };
    }
    const batch = (data ?? []) as DailySensorAqiRow[];
    if (batch.length === 0) break;
    rows.push(...batch);
    if (rows.length >= SENSOR_RANGE_HARD_MAX) break;
    offset += batch.length;
    if (batch.length < SENSOR_RANGE_PAGE_SIZE) break;
  }
  return { data: rows, error: null };
}

const HOUR_MS = 60 * 60 * 1000;

/** Extra window on each end of rolling pipeline time scans (clock / ingest skew). */
const ROLLING_24H_TIME_WINDOW_BUFFER_MS = 15 * 60 * 1000;

async function collectDistinctPipelineTimesFromTable(
  table: 'purple_air' | 'clarity',
  fromIso: string,
  toIso: string,
  into: Set<string>,
): Promise<FetchError | null> {
  let offset = 0;
  let scanned = 0;
  while (scanned < PIPELINE_TIME_SCAN_HARD_MAX) {
    const end = offset + PIPELINE_TIME_PAGE_SIZE - 1;
    const { data, error } = await supabase
      .from(table)
      .select('time,sensor_index')
      .gte('time', fromIso)
      .lte('time', toIso)
      .order('time', { ascending: true })
      .order('sensor_index', { ascending: true })
      .range(offset, end);
    if (error) {
      return mapError(error);
    }
    const batch = (data ?? []) as { time: string }[];
    if (batch.length === 0) break;
    for (const row of batch) {
      if (row?.time) into.add(row.time);
    }
    scanned += batch.length;
    if (batch.length < PIPELINE_TIME_PAGE_SIZE) break;
    offset += batch.length;
  }
  return null;
}

/**
 * Distinct pipeline `time` values from PurpleAir + Clarity, oldest first.
 * Default window is [now - hoursBack - skew buffer, now].
 * `fromMs` replaces that start so the map can include the hourly stamp at the first Today hour.
 */
export async function fetchDistinctPipelineTimes(
  hoursBack: number,
  fromMs?: number,
): Promise<{
  times: string[];
  error: FetchError | null;
}> {
  const nowMs = Date.now();
  const from = new Date(
    fromMs ?? nowMs - hoursBack * HOUR_MS - ROLLING_24H_TIME_WINDOW_BUFFER_MS,
  ).toISOString();
  const to = new Date(nowMs).toISOString();
  const set = new Set<string>();
  const [e1, e2] = await Promise.all([
    collectDistinctPipelineTimesFromTable('purple_air', from, to, set),
    collectDistinctPipelineTimesFromTable('clarity', from, to, set),
  ]);
  const times = Array.from(set).sort((a, b) => new Date(a).getTime() - new Date(b).getTime());
  if (times.length > 0) {
    return { times, error: e1 ?? e2 };
  }
  return { times: [], error: e1 ?? e2 };
}
