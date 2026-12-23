/**
 * Shared air-quality data layer for the map and graph tabs (mounted once in App.tsx).
 *
 * Live mode: poll PurpleAir + Clarity every POLL_INTERVAL_MS, show latest timestamp.
 * Historical mode: day/month loads fill the snapshot cache; scrubbing kriges a stamp on first view.
 *
 * Consumers receive `sensors` / `kriging` already switched for live vs historical;
 * they should not branch on `viewingLive` for display data (only for UX like reminders).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { ClarityRow, CurrentKrigingRow, DailySensorAqiRow, PurpleAirRow } from '../lib/shell/supabase';
import { meanPm25ToAqi } from '../lib/shell/airQualityBreakpoints';
import {
  fetchDistinctPipelineTimes,
  fetchDailySensorAqiBetweenRecordedTimes,
  fetchSensorReadingsBetweenRecordedTimes,
  type FetchError,
} from '../lib/shell/fetchAirQuality';
import { rollingTodayQueryFromMs, rollingTodayWindowStartMs } from '../lib/map/mapTimelineHourly';
import { HEATMAP_GRID_STEPS, recomputeKrigingFromSensors } from '../lib/map/recomputeKriging';
import { normalizeSensorIndex, type SensorPoint } from '../lib/map/sensorTypes';
import { sourcesInOrder, type MapLoadSource } from '../lib/shell/mapLoadActivity';

export type { SensorPoint, SensorSource } from '../lib/map/sensorTypes';

/** Live sensor poll interval (PurpleAir + Clarity). */
const POLL_INTERVAL_MS = 30_000;
/** Forward skew so a pipeline `time` slightly ahead of the client clock is still fetched. */
const ROLLING_24H_TIME_WINDOW_BUFFER_MS = 15 * 60 * 1000;
/** Passed to distinct-time lookup; the Today start itself comes from the hour-aligned window. */
const TIMELINE_HOURS_BACK = 24;
/** Grid resolution for client-side kriging on historical slots (matches heatmap). */
const HISTORICAL_KRIGING_GRID_STEPS = HEATMAP_GRID_STEPS;

/**
 * Sensor query window for the Today scrubber.
 * Starts at the first Pacific hour (plus skew buffer) so that hour's `:00` stamp is included.
 */
function rollingRecordedTimeBounds(nowMs = Date.now()): { fromIso: string; toIso: string } {
  return {
    fromIso: new Date(rollingTodayQueryFromMs(nowMs)).toISOString(),
    toIso: new Date(nowMs + ROLLING_24H_TIME_WINDOW_BUFFER_MS).toISOString(),
  };
}

/** Public shape returned by `useSsfAirQuality` (minus `refresh`). */
export type SsfAirQualityState = {
  purpleAir: PurpleAirRow[];
  clarity: ClarityRow[];
  kriging: CurrentKrigingRow[];
  sensors: SensorPoint[];
  loading: boolean;
  error: FetchError | null;
  /** Oldest → newest pipeline `time` values for the timeline scrubber. */
  timelineTimesAsc: string[];
  timelineIndex: number;
  setTimelineIndex: (index: number) => void;
  selectRecordedTime: (recordedTime: string) => void;
  /** True when the scrubber is at the newest snapshot (uses live-polled data). */
  viewingLive: boolean;
  /**
   * True only while a selected past time has no cached snapshot yet.
   * Scrubbing does not fetch; day and month loads fill the cache.
   */
  timelineLoading: boolean;
  insufficientData: boolean;
  /** Sources currently being read for the map load splash. Empty when idle. */
  loadSources: MapLoadSource[];
  liveAverageAqi: number | null;
  averageAqiTimeseries: Array<{ time: string; avgAqi: number }>;
};

/** Normalize PurpleAir + Clarity rows into map-ready points; drops invalid coords/pm25. */
function toSensorPoints(
  purple: PurpleAirRow[] | null,
  clarity: ClarityRow[] | null,
): SensorPoint[] {
  const out: SensorPoint[] = [];
  for (const r of purple ?? []) {
    const sensorIndex = normalizeSensorIndex(r.sensor_index);
    if (
      r.pm25 == null ||
      !Number.isFinite(r.pm25) ||
      !Number.isFinite(r.latitude) ||
      !Number.isFinite(r.longitude) ||
      sensorIndex == null
    ) {
      continue;
    }
    out.push({
      sensorIndex,
      name: r.name ?? null,
      latitude: r.latitude,
      longitude: r.longitude,
      pm25: r.pm25,
      source: 'purple_air',
      time: r.time,
    });
  }
  for (const r of clarity ?? []) {
    const sensorIndex = normalizeSensorIndex(r.sensor_index);
    if (
      r.pm25 == null ||
      !Number.isFinite(r.pm25) ||
      !Number.isFinite(r.latitude) ||
      !Number.isFinite(r.longitude) ||
      sensorIndex == null
    ) {
      continue;
    }
    out.push({
      sensorIndex,
      name: r.name ?? null,
      latitude: r.latitude,
      longitude: r.longitude,
      pm25: r.pm25,
      source: 'clarity',
      time: r.time,
    });
  }
  return out;
}

/** Same as `toSensorPoints`, but for pre-aggregated `daily_sensor_aqi` rows. */
function toDailySensorPoints(rows: DailySensorAqiRow[] | null): SensorPoint[] {
  const out: SensorPoint[] = [];
  for (const r of rows ?? []) {
    const sensorIndex = normalizeSensorIndex(r.sensor_index);
    if (
      r.pm25 == null ||
      !Number.isFinite(r.pm25) ||
      !Number.isFinite(r.latitude) ||
      !Number.isFinite(r.longitude) ||
      sensorIndex == null
    ) {
      continue;
    }
    out.push({
      sensorIndex,
      name: r.name ?? null,
      latitude: r.latitude,
      longitude: r.longitude,
      pm25: r.pm25,
      source: r.source ?? 'daily_sensor_aqi',
      time: r.time,
    });
  }
  return out;
}

/** Bucket daily AQI rows by pipeline `time` for timeline cache seeding. */
function groupDailyRowsByTime(rows: DailySensorAqiRow[]): Map<string, DailySensorAqiRow[]> {
  const grouped = new Map<string, DailySensorAqiRow[]>();
  for (const row of rows) {
    const t = row.time;
    if (!t) continue;
    const curr = grouped.get(t);
    if (curr) curr.push(row);
    else grouped.set(t, [row]);
  }
  return grouped;
}

/** Group live sensor readings by `time` so each scrubber slot has a full snapshot. */
function groupSensorsByRecordedTime(
  purple: PurpleAirRow[] | null,
  clarity: ClarityRow[] | null,
): Map<string, SensorPoint[]> {
  const grouped = new Map<string, SensorPoint[]>();
  const append = (rows: SensorPoint[]) => {
    for (const row of rows) {
      if (!row.time) continue;
      const existing = grouped.get(row.time);
      if (existing) existing.push(row);
      else grouped.set(row.time, [row]);
    }
  };
  append(toSensorPoints(purple, null));
  append(toSensorPoints(null, clarity));
  return grouped;
}

/** Union timeline ISO strings and sort oldest → newest. */
function mergeTimesAsc(prev: string[], additions: readonly string[]): string[] {
  const s = new Set(prev);
  for (const a of additions) {
    if (a) s.add(a);
  }
  return Array.from(s).sort((a, b) => new Date(a).getTime() - new Date(b).getTime());
}

/** Per-timestamp AQI from mean valid PM2.5 across all sensors (graph tab timeseries). */
function buildAverageAqiTimeseries(
  purple: PurpleAirRow[] | null,
  clarity: ClarityRow[] | null,
): Array<{ time: string; avgAqi: number }> {
  const samples = new Map<string, number[]>();
  const addRow = (time: string | null | undefined, pm25: number | null | undefined) => {
    if (!time || pm25 == null || !Number.isFinite(pm25) || pm25 < 0) return;
    const curr = samples.get(time) ?? [];
    curr.push(pm25);
    samples.set(time, curr);
  };
  for (const row of purple ?? []) addRow(row.time, row.pm25);
  for (const row of clarity ?? []) addRow(row.time, row.pm25);
  return Array.from(samples.entries())
    .map(([time, values]) => ({ time, avgAqi: meanPm25ToAqi(values) ?? 0 }))
    .filter((r) => Number.isFinite(new Date(r.time).getTime()) && Number.isFinite(r.avgAqi))
    .sort((a, b) => new Date(a.time).getTime() - new Date(b.time).getTime());
}

/**
 * Drop timeline slots outside the Today scrubber.
 * The floor is the first Pacific hour, so the hourly stamp a few seconds after that hour is kept.
 * `preserveIso` keeps a calendar-picked timestamp visible even when it falls outside the window.
 */
function trimTimesToRollingDay(timesAsc: string[], preserveIso?: string | null): string[] {
  const now = Date.now();
  const floor = rollingTodayWindowStartMs(now);
  const ceiling = now;
  const trimmed = timesAsc.filter((iso) => {
    const t = new Date(iso).getTime();
    return Number.isFinite(t) && t >= floor && t <= ceiling;
  });
  if (preserveIso && timesAsc.includes(preserveIso) && !trimmed.includes(preserveIso)) {
    return mergeTimesAsc(trimmed, [preserveIso]);
  }
  return trimmed;
}

/** Cached or fetched display payload for one timeline timestamp. */
type HistoricalSnapshot = {
  recordedTime: string;
  sensors: SensorPoint[];
  kriging: CurrentKrigingRow[];
  insufficientData: boolean;
};

/**
 * Single source of truth for SSF air quality: live polling, timeline scrubbing, and kriging.
 * Mount once in App.tsx; pass state into map and graph screens.
 */
export function useSsfAirQuality(): SsfAirQualityState & {
  refresh: () => Promise<void>;
  /** Cache every timestamp in a PurpleAir + Clarity range so scrubbing stays local. */
  ingestSensorReadings: (purpleAirRows: PurpleAirRow[], clarityRows: ClarityRow[]) => void;
  /** Cache every timestamp in a daily_sensor_aqi range so scrubbing stays local. */
  ingestDailySnapshots: (rows: DailySensorAqiRow[]) => void;
} {
  // Live-end state: updated every poll; drives map/graph when scrubber is at newest time.
  const [purpleAir, setPurpleAir] = useState<PurpleAirRow[]>([]);
  const [clarity, setClarity] = useState<ClarityRow[]>([]);
  const [kriging, setKriging] = useState<CurrentKrigingRow[]>([]);
  const [sensors, setSensors] = useState<SensorPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<FetchError | null>(null);

  // Timeline scrubber: index into `timelineTimesAsc`. Past stamps come from `historicalCacheRef`.
  const [timelineTimesAsc, setTimelineTimesAsc] = useState<string[]>([]);
  const [timelineIndex, setTimelineIndex] = useState(0);
  /** In-flight splash sources. Starts as the boot PurpleAir + Clarity read. */
  const [loadSources, setLoadSources] = useState<MapLoadSource[]>(['purple-air', 'clarity']);

  const historicalCacheRef = useRef<Map<string, HistoricalSnapshot>>(new Map());
  /** True once timeline index has been initialized to the live end at least once. */
  const timelineInitRef = useRef(false);
  /** Set by selectRecordedTime so trimTimesToRollingDay does not drop calendar picks outside 24h. */
  const pinnedHistoricalTimeRef = useRef<string | null>(null);
  /** Ignore async setState after unmount (poll + fetch effects). */
  const mounted = useRef(true);
  /** After the first successful map payload, background polls skip the loading overlay. */
  const hasDisplayedMapDataRef = useRef(false);
  /** Last applied live poll, so an unchanged 30s refresh does not rebuild the UI. */
  const lastLivePollSignatureRef = useRef<string | null>(null);
  /** Drops stale poll results when a newer loadSensors call has already started. */
  const loadSensorsGenRef = useRef(0);
  /** Named fetches currently contributing to `loadSources`, keyed by caller. */
  const inflightRef = useRef(new Map<string, MapLoadSource[]>());

  /** Client-side kriging for one timestamp (live latest slot and historical scrub). */
  const recomputeHistoricalKriging = useCallback((sensorRows: SensorPoint[], recordedTime: string) => {
    if (sensorRows.length === 0) return [];
    return recomputeKrigingFromSensors(sensorRows, recordedTime, {
      latSteps: HISTORICAL_KRIGING_GRID_STEPS,
      lonSteps: HISTORICAL_KRIGING_GRID_STEPS,
    });
  }, []);

  /** Store every timestamp from a day/month sensor read. Kriging is computed on first view. */
  const rememberSnapshots = useCallback((entries: Map<string, SensorPoint[]>) => {
    for (const [recordedTime, sensors] of entries) {
      if (!recordedTime) continue;
      historicalCacheRef.current.set(recordedTime, {
        recordedTime,
        sensors,
        kriging: [],
        insufficientData: sensors.length === 0,
      });
    }
  }, []);

  const ingestSensorReadings = useCallback(
    (purpleAirRows: PurpleAirRow[], clarityRows: ClarityRow[]) => {
      rememberSnapshots(groupSensorsByRecordedTime(purpleAirRows, clarityRows));
    },
    [rememberSnapshots],
  );

  const ingestDailySnapshots = useCallback(
    (rows: DailySensorAqiRow[]) => {
      const grouped = groupDailyRowsByTime(rows);
      const entries = new Map<string, SensorPoint[]>();
      for (const [recordedTime, bucket] of grouped) {
        entries.set(recordedTime, toDailySensorPoints(bucket));
      }
      rememberSnapshots(entries);
    },
    [rememberSnapshots],
  );

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Boot: seed timeline from pipeline distinct times and daily AQI rows (parallel effects below).
  // Either effect may set timelineInitRef; last successful fetch wins the initial live-end index.
  useEffect(() => {
    void (async () => {
      const { times, error: tErr } = await fetchDistinctPipelineTimes(
        TIMELINE_HOURS_BACK,
        rollingTodayQueryFromMs(),
      );
      if (!mounted.current || times.length === 0) return;
      setTimelineTimesAsc((prev) => {
        const merged = trimTimesToRollingDay(mergeTimesAsc(prev, times), pinnedHistoricalTimeRef.current);
        if (!timelineInitRef.current && merged.length > 0) {
          timelineInitRef.current = true;
          setTimelineIndex(merged.length - 1);
        }
        return merged;
      });
    })();
  }, []);

  // Boot: prefetch daily_sensor_aqi snapshots into historicalCacheRef. Kriging waits until first view.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const { fromIso, toIso } = rollingRecordedTimeBounds();
      const dayRes = await fetchDailySensorAqiBetweenRecordedTimes(fromIso, toIso);
      if (cancelled || !mounted.current || dayRes.error || !dayRes.data || dayRes.data.length === 0) return;

      const byTime = groupDailyRowsByTime(dayRes.data);
      const times = Array.from(byTime.keys()).sort((a, b) => new Date(a).getTime() - new Date(b).getTime());
      for (const t of times) {
        const rows = byTime.get(t) ?? [];
        const sensorRows = toDailySensorPoints(rows);
        if (sensorRows.length === 0) continue;
        const snapshot: HistoricalSnapshot = {
          recordedTime: t,
          sensors: sensorRows,
          kriging: [],
          insufficientData: false,
        };
        historicalCacheRef.current.set(t, snapshot);
      }

      setTimelineTimesAsc((prev) => {
        const merged = trimTimesToRollingDay(mergeTimesAsc(prev, times), pinnedHistoricalTimeRef.current);
        if (!timelineInitRef.current && merged.length > 0) {
          timelineInitRef.current = true;
          setTimelineIndex(merged.length - 1);
        }
        return merged;
      });
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  /** Merge every caller's in-flight sources into the splash list. */
  const publishInflight = useCallback((key: string, sources: MapLoadSource[] | null) => {
    if (sources == null || sources.length === 0) inflightRef.current.delete(key);
    else inflightRef.current.set(key, sources);
    if (!mounted.current) return;
    const merged = new Set<MapLoadSource>();
    for (const list of inflightRef.current.values()) {
      for (const source of list) merged.add(source);
    }
    setLoadSources(sourcesInOrder(merged));
  }, []);

  /** Poll PurpleAir + Clarity for the rolling window; refresh live state and cache sensor rows. */
  const loadSensors = useCallback(async () => {
    const gen = (loadSensorsGenRef.current += 1);
    const showLoadingOverlay = !hasDisplayedMapDataRef.current;
    const pending = new Set<MapLoadSource>(['purple-air', 'clarity']);
    if (showLoadingOverlay) {
      setLoading(true);
      publishInflight('sensors', sourcesInOrder(pending));
    }
    setError(null);
    try {
      const { fromIso, toIso } = rollingRecordedTimeBounds();
      const sensorsRes = await fetchSensorReadingsBetweenRecordedTimes(fromIso, toIso, {
        onFinish: (source) => {
          if (!showLoadingOverlay || gen !== loadSensorsGenRef.current) return;
          pending.delete(source);
          publishInflight('sensors', sourcesInOrder(pending));
        },
      });
      if (!mounted.current || gen !== loadSensorsGenRef.current) return;

      const pa = sensorsRes.purpleAir ?? [];
      const cl = sensorsRes.clarity ?? [];
      const sensorsErr = sensorsRes.error;
      let liveKriging: CurrentKrigingRow[] = [];

      // Preserve whichever feed succeeds so the map can still render partially.
      if (!sensorsErr || pa.length > 0 || cl.length > 0) {
        const groupedByTime = groupSensorsByRecordedTime(pa, cl);
        const times = Array.from(groupedByTime.keys()).sort((a, b) => new Date(a).getTime() - new Date(b).getTime());
        const latestTime = times[times.length - 1] ?? null;
        const sensorPoints = latestTime ? (groupedByTime.get(latestTime) ?? []) : [];
        const pollSignature = `${latestTime ?? ''}|${pa.length}|${cl.length}`;
        // Same latest stamp and row counts: skip kriging and the full-tree re-render.
        if (
          hasDisplayedMapDataRef.current &&
          lastLivePollSignatureRef.current === pollSignature
        ) {
          setError(sensorsErr ?? null);
          return;
        }
        // Keep live and historical snapshots on the same kriging pipeline.
        liveKriging = recomputeHistoricalKriging(sensorPoints, latestTime ?? new Date().toISOString());
        setError(sensorsErr ?? null);
        setPurpleAir(pa);
        setClarity(cl);
        setSensors(sensorPoints);
        setKriging(liveKriging);
        if (sensorPoints.length > 0 || liveKriging.length > 0) {
          hasDisplayedMapDataRef.current = true;
          lastLivePollSignatureRef.current = pollSignature;
        }
        // Cache sensor rows for every stamp. Only the live surface is kriged now;
        // older hours rebuild on first scrub, matching day/month ingest.
        for (const t of times) {
          const rows = groupedByTime.get(t) ?? [];
          if (rows.length === 0) continue;
          const snapshot: HistoricalSnapshot = {
            recordedTime: t,
            sensors: rows,
            kriging: t === latestTime ? liveKriging : [],
            insufficientData: false,
          };
          historicalCacheRef.current.set(t, snapshot);
        }
        setTimelineTimesAsc((prev) => {
          const merged = trimTimesToRollingDay(mergeTimesAsc(prev, times), pinnedHistoricalTimeRef.current);
          if (merged.length > 0) timelineInitRef.current = true;
          // During live poll: stay at live end if already there; else preserve scrub position clamped.
          setTimelineIndex((idx) => {
            if (merged.length === 0) return 0;
            if (prev.length === 0) return merged.length - 1;
            if (idx === prev.length - 1) return merged.length - 1;
            return Math.min(idx, merged.length - 1);
          });
          return merged;
        });
      } else {
        setError(sensorsErr ?? null);
        setPurpleAir([]);
        setClarity([]);
        setSensors([]);
        setKriging([]);
      }
    } finally {
      if (gen !== loadSensorsGenRef.current) return;
      if (showLoadingOverlay) publishInflight('sensors', null);
      if (mounted.current && showLoadingOverlay) setLoading(false);
    }
  }, [publishInflight]);

  const viewingLive = useMemo(
    () => timelineTimesAsc.length > 0 && timelineIndex === timelineTimesAsc.length - 1,
    [timelineIndex, timelineTimesAsc],
  );

  useEffect(() => {
    if (!viewingLive) return;
    pinnedHistoricalTimeRef.current = null;
  }, [viewingLive]);

  /** Jump scrubber to a calendar-picked ISO time (may lie outside the default 24h window). */
  const selectRecordedTime = useCallback((recordedTime: string) => {
    pinnedHistoricalTimeRef.current = recordedTime;
    setTimelineTimesAsc((prev) => {
      const merged = trimTimesToRollingDay(mergeTimesAsc(prev, [recordedTime]), recordedTime);
      const idx = merged.findIndex((t) => t === recordedTime);
      if (idx >= 0) setTimelineIndex(idx);
      return merged;
    });
  }, []);

  const targetTime = timelineTimesAsc[timelineIndex] ?? null;
  // Scrubbing never hits the network. A miss is an empty stamp until a day/month load fills it.
  let resolvedHistorical: HistoricalSnapshot | null = null;
  if (!viewingLive && targetTime != null) {
    const cached = historicalCacheRef.current.get(targetTime);
    if (cached && (cached.kriging.length > 0 || cached.sensors.length === 0)) {
      resolvedHistorical = cached;
    } else if (cached && cached.sensors.length > 0) {
      const withGrid: HistoricalSnapshot = {
        ...cached,
        kriging: recomputeHistoricalKriging(cached.sensors, targetTime),
      };
      historicalCacheRef.current.set(targetTime, withGrid);
      resolvedHistorical = withGrid;
    } else {
      const missing: HistoricalSnapshot = {
        recordedTime: targetTime,
        sensors: [],
        kriging: [],
        insufficientData: true,
      };
      historicalCacheRef.current.set(targetTime, missing);
      resolvedHistorical = missing;
    }
  }
  const timelineLoading = false;
  const insufficientData = resolvedHistorical?.insufficientData ?? false;

  // Public API: swap live poll state vs historical snapshot here so screens stay dumb.
  // Past times with no snapshot yet expose empty arrays; the shell keeps the previous
  // painted map until this snapshot exists and the load splash is fully up.
  const displaySensors = viewingLive ? sensors : (resolvedHistorical?.sensors ?? []);
  const displayKriging = viewingLive ? kriging : (resolvedHistorical?.kriging ?? []);
  /** Mean AQI at the live-end sensor set (panel headline when viewing live). */
  const liveAverageAqi = useMemo(() => {
    if (sensors.length === 0) return null;
    return meanPm25ToAqi(sensors.map((s) => s.pm25));
  }, [sensors]);
  const averageAqiTimeseries = useMemo(
    () => buildAverageAqiTimeseries(purpleAir, clarity),
    [clarity, purpleAir],
  );

  useEffect(() => {
    // Bootstrap the app with full latest sensor snapshots first.
    void loadSensors();
    const sensorTimer = setInterval(() => void loadSensors(), POLL_INTERVAL_MS);
    return () => {
      clearInterval(sensorTimer);
    };
  }, [loadSensors]);

  return {
    purpleAir,
    clarity,
    kriging: displayKriging,
    sensors: displaySensors,
    loading,
    error,
    timelineTimesAsc,
    timelineIndex,
    setTimelineIndex,
    selectRecordedTime,
    viewingLive,
    timelineLoading,
    insufficientData,
    loadSources,
    liveAverageAqi,
    averageAqiTimeseries,
    refresh: loadSensors,
    ingestSensorReadings,
    ingestDailySnapshots,
  };
}
