/**
 * Map tab orchestrator (rendered from App.tsx).
 *
 * Owns UI state that useSsfAirQuality does not: map selection, Day/Month time filter,
 * bottom scrub chart data, alert-location picking, and insufficient-data overlay.
 * Live vs historical map snapshots still come from the parent hook via timelineIndex /
 * selectRecordedTime.
 */
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  BackHandler,
  Linking,
  Platform,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { ClarityRow, CurrentKrigingRow, DailySensorAqiRow, PurpleAirRow } from '../../lib/shell/supabase';
import type { FetchError } from '../../lib/shell/fetchAirQuality';
import {
  fetchDailySensorAqiBetweenRecordedTimes,
  fetchDailySensorAqiCalendarRows,
  fetchSensorReadingsBetweenRecordedTimes,
} from '../../lib/shell/fetchAirQuality';
import { sourcesInOrder, type MapLoadSource } from '../../lib/shell/mapLoadActivity';
import { meanPm25ToAqi } from '../../lib/shell/airQualityBreakpoints';
import {
  addPacificDays,
  dateKeyPacific,
  PACIFIC_TIME_ZONE,
  pacificDateFromYmd,
  pacificDayBoundsIso,
  pacificDayKeyFromOffset,
  pacificDaysInMonth,
  pacificMonthStartDate,
  pacificParts,
} from '../../lib/shell/pacificTime';
import { useAirQualityReminder } from '../../hooks/useAirQualityReminder';
import type { AqiNotificationOpen } from '../../hooks/useAqiNotificationOpen';
import {
  ReminderLocalOnlyError,
  ReminderPermissionDeniedError,
  ReminderServerDeleteError,
} from '../../lib/shell/reminderDelivery';
import { regionFromSensorData } from '../../lib/map/mapRegionFromData';
import {
  buildDaySensorCatalog,
  buildMapSensorsFromCatalog,
  type DaySensorCatalogEntry,
} from '../../lib/map/daySensorCatalog';
import type { MapSensorMarker, SensorPoint } from '../../lib/map/sensorTypes';
import {
  GLOBAL_LANGUAGE_SWITCH_PILL_HEIGHT,
  GLOBAL_LANGUAGE_SWITCH_TOP_GAP,
} from '../shell/GlobalLanguageSwitch';
import { AlertLocationSelectionBanner } from './panel/AlertLocationSelectionBanner';
import { AqiPanel } from './panel/AqiPanel';
import { MAP_DATE_FILTER_BAR_HEIGHT, MapTimeFilterBar } from './MapTimeFilterBar';
import { MapScaleActions, SsfMap, type SsfMapHandle } from './SsfMap';
import { logoLeftAfterAlert, MAP_CHROME_SIDE_INSET } from '../../lib/map/mapboxOrnaments';
import { TIME_RANGE_GRAPH_BOTTOM_INSET, TimeRangeModule } from './TimeRangeModule';
import { useAppLanguage } from '../../contexts/LanguageProvider';
import {
  formatMapScrubMonthDate,
  hourTickLabel,
  mapScreenContent,
  monthAbbrForChart,
} from '../../lib/map/mapScreenContent';
import {
  buildHourlyTimelineChart,
  generateLocalCalendarDayHourlySlotIsos,
  generateRolling24hHourlySlotIsos,
} from '../../lib/map/mapTimelineHourly';

/** Earliest month listed in the month strip (Jan 2019). */
const FILTER_MIN_YEAR = 2019;
/** The scrub chart sits directly on the date bar. */
const DATE_FILTER_BAR_GAP = 0;
/** How far the date bar's fill continues under the tab bar's rounded top corners. */
const DATE_BAR_CORNER_EXTENSION = 16;
/** Equal side inset so the scrub chart sits centered on the bottom of the map. */
const TIME_SLIDER_SIDE_INSET = 20;
/** AqiPanel callout sizing for above/below placement and horizontal shift clamping. */
const CALLOUT_WIDTH = 300;
/** Compact callout height used to keep the card clear of map controls. */
const CALLOUT_HEIGHT_ESTIMATE = 620;
const CALLOUT_SCREEN_GUTTER = 12;
/**
 * Left map controls measured from `MapScaleActions`:
 * language-toggle top gap, a matching alert pill, a 6px gap, and a zoom pill
 * as tall as the alert pill is wide. Callouts above a pin must clear this stack.
 */
const MAP_CONTROL_STACK_HEIGHT =
  GLOBAL_LANGUAGE_SWITCH_TOP_GAP + GLOBAL_LANGUAGE_SWITCH_PILL_HEIGHT + 6 + 100 + 12;
/** Tab bar (62) plus the timeline chart, tick labels, hint, and the date bar. */
const MAP_BOTTOM_CHROME_HEIGHT =
  62 + 72 + 48 + MAP_DATE_FILTER_BAR_HEIGHT + DATE_FILTER_BAR_GAP - TIME_RANGE_GRAPH_BOTTOM_INSET;
/** Ignore map taps shortly after AqiPanel / callout touch (shared with SsfMap). */
const PANEL_TOUCH_LOCK_MS = 300;
/** Fixed pane inset in App.tsx. The real tab bar grows with the home indicator. */
const ROOT_TAB_BAR_RESERVED_HEIGHT = 62;
/**
 * Extra lift so the date bar clears the tab bar when the home indicator makes
 * that bar taller than the reserved pane inset.
 */
function tabBarOverlap(bottomInset: number): number {
  const tabBarHeight = 8 + 6 + 22 + 6 + Math.max(bottomInset, 10);
  return Math.max(0, tabBarHeight - ROOT_TAB_BAR_RESERVED_HEIGHT);
}

/** Daily AQI from mean valid PM2.5, falling back to stored AQI when PM2.5 is missing. */
function dailyBucketAqi(pm25Values: number[], aqiFallback: number[]): number | null {
  const fromPm = meanPm25ToAqi(pm25Values);
  if (fromPm != null && Number.isFinite(fromPm)) return fromPm;
  if (aqiFallback.length === 0) return null;
  const meanAqi = aqiFallback.reduce((sum, value) => sum + value, 0) / aqiFallback.length;
  return Number.isFinite(meanAqi) ? meanAqi : null;
}

/** Pacific calendar date key `YYYY-MM-DD` for bucket grouping and Today checks. */
function dateKeyLocal(date: Date): string {
  return dateKeyPacific(date);
}

/** Pacific calendar month key `YYYY-MM` for month-filter chart buckets. */
function monthKeyLocal(date: Date): string {
  const parts = pacificParts(date);
  return `${parts.year}-${`${parts.month}`.padStart(2, '0')}`;
}

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Parses submenu labels like "Mar '24" into the first day of that month. */
function monthLabelToStartDate(label: string): Date {
  const now = new Date();
  if (label === 'This Month') return pacificMonthStartDate(now);
  const m = label.match(/^([A-Za-z]{3}) '(\d{2})$/);
  if (!m) return pacificMonthStartDate(now);
  const monthIdx = MONTH_LABELS.findIndex((mm) => mm === m[1]);
  const y = 2000 + Number.parseInt(m[2], 10);
  return pacificDateFromYmd(y, Math.max(0, monthIdx) + 1, 1);
}

/** Maps "Today", "Yesterday", "N Days Ago" to days-back offset from local midnight. */
function dayOffsetFromRelativeLabel(label: string): number | null {
  if (label === 'Today') return 0;
  if (label === 'Yesterday') return 1;
  const m = label.match(/^(\d+) Days Ago$/i);
  if (!m) return null;
  const n = Number.parseInt(m[1], 10);
  return Number.isFinite(n) ? n : null;
}

/** Latest `selectableTime` across chart buckets (skips null slots with no readings). */
function latestSelectableTimeFromChartPoints(
  points: Array<{ selectableTime: string | null }>,
): string | null {
  let latest: string | null = null;
  let latestMs = -Infinity;
  for (const p of points) {
    const t = p.selectableTime;
    if (!t) continue;
    const ms = new Date(t).getTime();
    if (!Number.isFinite(ms) || ms <= latestMs) continue;
    latestMs = ms;
    latest = t;
  }
  return latest;
}

/** Latest recorded timestamp in a past-day average-AQI series. */
function latestRecordedTimeFromTimeseries(series: Array<{ time: string }>): string | null {
  let latest: string | null = null;
  let latestMs = -Infinity;
  for (const p of series) {
    const ms = new Date(p.time).getTime();
    if (!Number.isFinite(ms) || ms <= latestMs) continue;
    latestMs = ms;
    latest = p.time;
  }
  return latest;
}

/** Pacific day bounds for a day N days before today (used when loading past-day scrub data). */
function localDayBoundsForOffset(daysAgo: number): { startIso: string; endIso: string; dayKey: string } {
  const dayKey = pacificDayKeyFromOffset(daysAgo);
  const bounds = pacificDayBoundsIso(dayKey);
  return {
    startIso: bounds?.startIso ?? new Date().toISOString(),
    endIso: bounds?.endIso ?? new Date().toISOString(),
    dayKey,
  };
}

/** Window the "This Month" chart draws: 30 Pacific days ending yesterday. */
function rollingMonthChartBounds(): { startIso: string; endIso: string } {
  const yesterday = pacificDayKeyFromOffset(1);
  const startKey = addPacificDays(yesterday, -29) ?? yesterday;
  const startBounds = pacificDayBoundsIso(startKey);
  const endBounds = pacificDayBoundsIso(yesterday);
  return {
    startIso: startBounds?.startIso ?? new Date().toISOString(),
    endIso: endBounds?.endIso ?? new Date().toISOString(),
  };
}

/** Past-day scrub: AQI from mean valid PM2.5 across PurpleAir + Clarity at each timestamp. */
function buildAverageAqiTimeseriesFromFeeds(
  purpleAir: PurpleAirRow[] | null | undefined,
  clarity: ClarityRow[] | null | undefined,
): Array<{ time: string; avgAqi: number }> {
  const samples = new Map<string, number[]>();
  const addRow = (time: string | null | undefined, pm25: number | null | undefined) => {
    if (!time || pm25 == null || !Number.isFinite(pm25) || pm25 < 0) return;
    const curr = samples.get(time) ?? [];
    curr.push(pm25);
    samples.set(time, curr);
  };
  for (const row of purpleAir ?? []) addRow(row.time, row.pm25);
  for (const row of clarity ?? []) addRow(row.time, row.pm25);
  return Array.from(samples.entries())
    .map(([time, values]) => ({ time, avgAqi: meanPm25ToAqi(values) ?? 0 }))
    .filter((r) => Number.isFinite(new Date(r.time).getTime()) && Number.isFinite(r.avgAqi))
    .sort((a, b) => new Date(a.time).getTime() - new Date(b.time).getTime());
}

/** Props wired from App.tsx / useSsfAirQuality — timeline and fetch state live in the parent. */
export type SsfAirQualityScreenProps = {
  sensors: SensorPoint[];
  kriging: CurrentKrigingRow[];
  purpleAir: PurpleAirRow[];
  clarity: ClarityRow[];
  loading: boolean;
  error: FetchError | null;
  timelineTimesAsc: string[];
  timelineIndex: number;
  onTimelineIndexChange: (index: number) => void;
  onSelectRecordedTime: (recordedTime: string) => void;
  viewingLive: boolean;
  timelineLoading: boolean;
  insufficientData: boolean;
  averageAqiTimeseries: Array<{ time: string; avgAqi: number }>;
  modelProjectionOpen: boolean;
  /** Opens the experimental forecast once the map is on live Today. */
  onModelProjectionOpenChange: (open: boolean) => void;
  /** True once the load splash is fully opaque and visual commits are allowed. */
  loadCoverOpaque: boolean;
  /** Names the in-flight day/month fetch on the load splash. Empty clears it. */
  onLocalLoadSources: (sources: MapLoadSource[]) => void;
  /** Cache every PurpleAir/Clarity stamp from a day or month fetch for local scrubbing. */
  onIngestSensorReadings: (purpleAir: PurpleAirRow[], clarity: ClarityRow[]) => void;
  /** Cache every daily_sensor_aqi stamp from a month fetch for local scrubbing. */
  onIngestDailySnapshots: (rows: DailySensorAqiRow[]) => void;
  /** Set when the user taps an air-quality notification, including a cold start. */
  notificationOpen?: AqiNotificationOpen | null;
};

type ReadyDayLoad = {
  gen: number;
  label: string;
  purpleAir: PurpleAirRow[];
  clarity: ClarityRow[];
  series: Array<{ time: string; avgAqi: number }>;
};

type ReadyMonthLoad = {
  gen: number;
  label: string;
  rows: DailySensorAqiRow[];
};

/** Composes map, Day/Month filter menus, bottom scrub chart, and alert-location picking. */
export function SsfAirQualityScreen({
  sensors,
  kriging,
  purpleAir,
  clarity,
  loading,
  error,
  timelineTimesAsc,
  timelineIndex,
  onTimelineIndexChange,
  onSelectRecordedTime,
  viewingLive,
  timelineLoading,
  insufficientData,
  averageAqiTimeseries,
  modelProjectionOpen,
  onModelProjectionOpenChange,
  loadCoverOpaque,
  onLocalLoadSources,
  onIngestSensorReadings,
  onIngestDailySnapshots,
  notificationOpen = null,
}: SsfAirQualityScreenProps) {
  const { language } = useAppLanguage();
  const content = mapScreenContent[language];
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const alertSelectionTopDimHeight = windowHeight * 0.05;

  const [selected, setSelected] = useState<{
    lat: number;
    lon: number;
    label: string | null;
    screenPointX: number | null;
    screenPointY: number | null;
    sensorIndex?: number | string;
    sensorSource?: string;
    staleSensorReading?: { time: string; pm25: number } | null;
  } | null>(null);
  const [timeFilterMode, setTimeFilterMode] = useState<'Day' | 'Month'>('Day');
  const [selectedDayLabel, setSelectedDayLabel] = useState('Today');
  const [selectedMonthLabel, setSelectedMonthLabel] = useState('This Month');
  const [calendarRows, setCalendarRows] = useState<DailySensorAqiRow[]>([]);
  const [monthRowsLoading, setMonthRowsLoading] = useState(false);
  const [dayPastRowsLoading, setDayPastRowsLoading] = useState(false);
  const [pastDayAverageAqiTimeseries, setPastDayAverageAqiTimeseries] = useState<Array<{ time: string; avgAqi: number }>>(
    [],
  );
  const [pastDayPurpleAir, setPastDayPurpleAir] = useState<PurpleAirRow[]>([]);
  const [pastDayClarity, setPastDayClarity] = useState<ClarityRow[]>([]);
  // Tracks a scrub landing on a chart bucket with no underlying readings (its
  // `selectableTime` is null). We keep the marker visible at that position and
  // render a blank map + overlay without touching the live timeline state.
  const [pendingNoDataBucketTime, setPendingNoDataBucketTime] = useState<string | null>(null);
  const dayLoadGenRef = useRef(0);
  const monthLoadGenRef = useRef(0);
  /** Full day payloads already fetched, keyed by local YYYY-MM-DD. */
  const dayBundleRef = useRef(
    new Map<string, { purpleAir: PurpleAirRow[]; clarity: ClarityRow[]; series: Array<{ time: string; avgAqi: number }> }>(),
  );
  /** Full month payloads already fetched, keyed by the month menu label. */
  const monthBundleRef = useRef(new Map<string, DailySensorAqiRow[]>());
  const [readyDayLoad, setReadyDayLoad] = useState<ReadyDayLoad | null>(null);
  const [readyMonthLoad, setReadyMonthLoad] = useState<ReadyMonthLoad | null>(null);
  /** Set when a deferred day/month commit has landed; cleared once the splash can dismiss. */
  const awaitingCoverReleaseRef = useRef(false);
  const mapRef = useRef<SsfMapHandle>(null);
  const lastPanelTouchMsRef = useRef(0);
  const [mapZoomState, setMapZoomState] = useState({ canZoomIn: true, canZoomOut: true });
  const [openReminderModalSignal, setOpenReminderModalSignal] = useState(0);
  /** Alert button with no saved pin: user must tap map; next tap sets coords and opens reminder modal. */
  const [isSelectingAlertLocation, setIsSelectingAlertLocation] = useState(false);
  const [alertButtonWidth, setAlertButtonWidth] = useState(0);
  const pendingOpenReminderRef = useRef(false);
  const isSelectingAlertLocationRef = useRef(false);

  const mapRegion = useMemo(() => regionFromSensorData(sensors, kriging), [sensors, kriging]);
  const selectedTimeIsoForUi = useMemo(
    () => timelineTimesAsc[timelineIndex] ?? (timelineTimesAsc.length === 0 ? new Date().toISOString() : null),
    [timelineIndex, timelineTimesAsc],
  );
  const isSelectedDateToday = useMemo(() => {
    if (!selectedTimeIsoForUi) return true;
    const selectedDate = new Date(selectedTimeIsoForUi);
    if (!Number.isFinite(selectedDate.getTime())) return true;
    return dateKeyLocal(selectedDate) === dateKeyLocal(new Date());
  }, [selectedTimeIsoForUi]);
  const todayTimelineTimesAsc = useMemo(() => {
    const todayKey = dateKeyLocal(new Date());
    return timelineTimesAsc
      .filter((iso) => {
        const d = new Date(iso);
        if (!Number.isFinite(d.getTime())) return false;
        return dateKeyLocal(d) === todayKey;
      })
      .sort((a, b) => new Date(a).getTime() - new Date(b).getTime());
  }, [timelineTimesAsc]);
  const prevIsSelectedDateTodayRef = useRef(isSelectedDateToday);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const res = await fetchDailySensorAqiCalendarRows();
      if (cancelled || res.error || !res.data) return;
      setCalendarRows(res.data);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const wasToday = prevIsSelectedDateTodayRef.current;
    if (!wasToday && isSelectedDateToday && timelineTimesAsc.length > 0) {
      const latestTodayIso = todayTimelineTimesAsc[todayTimelineTimesAsc.length - 1];
      if (latestTodayIso) {
        const latestTodaySourceIndex = timelineTimesAsc.findIndex((iso) => iso === latestTodayIso);
        if (latestTodaySourceIndex >= 0 && latestTodaySourceIndex !== timelineIndex) {
          onTimelineIndexChange(latestTodaySourceIndex);
        }
      }
    }
    prevIsSelectedDateTodayRef.current = isSelectedDateToday;
  }, [isSelectedDateToday, onTimelineIndexChange, timelineIndex, timelineTimesAsc, todayTimelineTimesAsc]);

  const { reminder, setReminder, clearReminder, isReminderForCoordinate } = useAirQualityReminder(
    sensors,
    kriging,
    viewingLive,
  );

  useEffect(() => {
    isSelectingAlertLocationRef.current = isSelectingAlertLocation;
  }, [isSelectingAlertLocation]);

  const isDayHourlyMode = timeFilterMode === 'Day';

  const daySensorCatalog = useMemo((): DaySensorCatalogEntry[] => {
    if (!isDayHourlyMode) return [];
    if (selectedDayLabel === 'Today') {
      return buildDaySensorCatalog(purpleAir, clarity);
    }
    const offset = dayOffsetFromRelativeLabel(selectedDayLabel);
    if (offset == null) return [];
    const { dayKey } = localDayBoundsForOffset(offset);
    return buildDaySensorCatalog(pastDayPurpleAir, pastDayClarity, dayKey);
  }, [clarity, isDayHourlyMode, pastDayClarity, pastDayPurpleAir, purpleAir, selectedDayLabel]);

  const activeSensorsAtScrubTime = useMemo(
    () => (pendingNoDataBucketTime != null ? [] : sensors),
    [pendingNoDataBucketTime, sensors],
  );

  const mapDisplaySensors = useMemo((): MapSensorMarker[] => {
    if (!isDayHourlyMode || daySensorCatalog.length === 0) {
      return sensors.map((s) => ({ ...s, hasReadingAtTime: true }));
    }
    return buildMapSensorsFromCatalog(daySensorCatalog, activeSensorsAtScrubTime);
  }, [activeSensorsAtScrubTime, daySensorCatalog, isDayHourlyMode, sensors]);

  const findCatalogEntry = useCallback(
    (sensorIndex: number | string, sensorSource?: string) =>
      daySensorCatalog.find(
        (entry) =>
          entry.sensorIndex === sensorIndex &&
          (sensorSource == null || entry.source === sensorSource),
      ) ??
      daySensorCatalog.find((entry) => entry.sensorIndex === sensorIndex),
    [daySensorCatalog],
  );

  /** Updates selected pin + sensor metadata from a map tap. */
  const applyMapSelection = useCallback(
    (
      lat: number,
      lon: number,
      detail: {
        screenPointX?: number | null;
        screenPointY?: number | null;
        sensorIndex?: number | string;
        sensorSource?: string;
        sensorName?: string | null;
      },
    ) => {
      const isSensorTap = detail.sensorIndex != null;
      const matchedSensor = isSensorTap
        ? activeSensorsAtScrubTime.find(
            (s) =>
              s.sensorIndex === detail.sensorIndex &&
              (detail.sensorSource == null || s.source === detail.sensorSource),
          ) ?? activeSensorsAtScrubTime.find((s) => s.sensorIndex === detail.sensorIndex)
        : undefined;
      const catalogEntry = isSensorTap
        ? findCatalogEntry(detail.sensorIndex!, detail.sensorSource)
        : undefined;
      const sensorName = isSensorTap
        ? detail.sensorName ?? matchedSensor?.name ?? catalogEntry?.name ?? null
        : null;
      setSelected({
        lat,
        lon,
        label: sensorName,
        screenPointX: detail.screenPointX ?? null,
        screenPointY: detail.screenPointY ?? null,
        ...(isSensorTap
          ? {
              sensorIndex: matchedSensor?.sensorIndex ?? catalogEntry?.sensorIndex ?? detail.sensorIndex,
              sensorSource: matchedSensor?.source ?? catalogEntry?.source ?? detail.sensorSource,
              staleSensorReading:
                matchedSensor == null && catalogEntry != null ? catalogEntry.lastReading : null,
            }
          : {}),
      });
    },
    [activeSensorsAtScrubTime, findCatalogEntry],
  );

  /** Map tap entry: respects panel touch lock and alert-location pick mode. */
  const onSelectCoordinate = useCallback(
    (
      lat: number,
      lon: number,
      detail: {
        screenPointX?: number | null;
        screenPointY?: number | null;
        sensorIndex?: number | string;
        sensorSource?: string;
        sensorName?: string | null;
      },
    ) => {
      if (Date.now() - lastPanelTouchMsRef.current < PANEL_TOUCH_LOCK_MS) return;
      if (isSelectingAlertLocationRef.current) {
        applyMapSelection(lat, lon, detail);
        setIsSelectingAlertLocation(false);
        mapRef.current?.focusCoordinate(lat, lon);
        pendingOpenReminderRef.current = true;
        return;
      }
      applyMapSelection(lat, lon, detail);
    },
    [applyMapSelection],
  );

  const markPanelTouch = useCallback(() => {
    lastPanelTouchMsRef.current = Date.now();
  }, []);

  const isPanelTouchLocked = useCallback(
    () => Date.now() - lastPanelTouchMsRef.current < PANEL_TOUCH_LOCK_MS,
    [],
  );

  const clearSelection = useCallback(() => {
    setSelected(null);
  }, []);

  const openNotificationSettings = useCallback(() => {
    setOpenReminderModalSignal((n) => n + 1);
  }, []);

  const requestOpenNotificationSettings = useCallback(() => {
    pendingOpenReminderRef.current = true;
    if (selected != null) {
      openNotificationSettings();
      pendingOpenReminderRef.current = false;
    }
  }, [openNotificationSettings, selected]);

  const selectNotificationCoordinate = useCallback(
    (lat: number, lon: number) => {
      onSelectCoordinate(lat, lon, {
        screenPointX: null,
        screenPointY: null,
      });
    },
    [onSelectCoordinate],
  );

  const cancelAlertLocationSelection = useCallback(() => {
    setIsSelectingAlertLocation(false);
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (isSelectingAlertLocation) {
        cancelAlertLocationSelection();
        return true;
      }
      if (selected != null) {
        setSelected(null);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [cancelAlertLocationSelection, isSelectingAlertLocation, selected]);

  const reportReminderError = useCallback(
    (error: unknown) => {
      if (error instanceof ReminderPermissionDeniedError) {
        Alert.alert(content.reminderPermissionTitle, content.reminderPermissionBody, [
          {
            text: content.reminderPermissionSettings,
            onPress: () => {
              void Linking.openSettings();
            },
          },
          { text: content.panelDismissA11y, style: 'cancel' },
        ]);
        return;
      }
      if (error instanceof ReminderLocalOnlyError) {
        Alert.alert(content.reminderLocalOnlyTitle, content.reminderLocalOnlyBody);
        return;
      }
      if (error instanceof ReminderServerDeleteError) {
        Alert.alert(content.reminderServerDeleteTitle, content.reminderServerDeleteBody);
        return;
      }
      Alert.alert(content.connectionAlertTitle, content.connectionAlertReminderBody);
    },
    [content],
  );

  /** Alert: focus saved pin, current selection, or enter map-pick mode for a new pin. */
  const focusNotificationLocation = useCallback(() => {
    if (reminder != null) {
      mapRef.current?.focusCoordinate(reminder.lat, reminder.lon);
      selectNotificationCoordinate(reminder.lat, reminder.lon);
      requestOpenNotificationSettings();
      return;
    }

    if (selected != null) {
      mapRef.current?.focusCoordinate(selected.lat, selected.lon);
      selectNotificationCoordinate(selected.lat, selected.lon);
      requestOpenNotificationSettings();
      return;
    }

    setIsSelectingAlertLocation(true);
  }, [reminder, requestOpenNotificationSettings, selectNotificationCoordinate, selected]);

  useEffect(() => {
    if (!pendingOpenReminderRef.current || selected == null) return;
    pendingOpenReminderRef.current = false;
    openNotificationSettings();
  }, [openNotificationSettings, selected]);

  useEffect(() => {
    if (notificationOpen == null) return;
    const { lat, lon } = notificationOpen;
    const focus = () => {
      mapRef.current?.focusCoordinate(lat, lon);
      selectNotificationCoordinate(lat, lon);
    };
    focus();
    const retry = setTimeout(focus, 700);
    return () => clearTimeout(retry);
  }, [notificationOpen, selectNotificationCoordinate]);

  /** Keep the callout off the map controls and off the timeline. */
  const selectedCalloutPlacement = useMemo<'above' | 'below'>(() => {
    if (!selected?.screenPointY) return 'above';
    const needed = CALLOUT_HEIGHT_ESTIMATE + 24;
    const topLimit = insets.top + MAP_CONTROL_STACK_HEIGHT;
    const bottomLimit =
      windowHeight - insets.bottom - MAP_BOTTOM_CHROME_HEIGHT - tabBarOverlap(insets.bottom);
    const aboveFits = selected.screenPointY - needed >= topLimit;
    const belowFits = selected.screenPointY + needed <= bottomLimit;
    if (aboveFits && belowFits) return 'above';
    if (aboveFits) return 'above';
    if (belowFits) return 'below';
    const spaceAbove = selected.screenPointY - topLimit;
    const spaceBelow = bottomLimit - selected.screenPointY;
    return spaceAbove >= spaceBelow ? 'above' : 'below';
  }, [insets.bottom, insets.top, selected?.screenPointY, windowHeight]);

  /** Horizontal shift so the 300px callout card stays within screen gutters. */
  const selectedCalloutShiftX = useMemo(() => {
    const x = selected?.screenPointX;
    if (x == null) return 0;
    const halfW = CALLOUT_WIDTH / 2;
    const minLeft = CALLOUT_SCREEN_GUTTER;
    const maxRight = windowWidth - CALLOUT_SCREEN_GUTTER;
    const left = x - halfW;
    const right = x + halfW;
    if (left < minLeft) return minLeft - left;
    if (right > maxRight) return maxRight - right;
    return 0;
  }, [selected?.screenPointX, windowWidth]);

  /** Month submenu labels from "This Month" back to FILTER_MIN_YEAR. */
  const monthOptions = useMemo(() => {
    const nowParts = pacificParts(new Date());
    const out: string[] = ['This Month'];
    // From last month backwards to Jan 2019.
    let year = nowParts.year;
    let monthIndex = nowParts.month - 2;
    if (monthIndex < 0) {
      monthIndex = 11;
      year -= 1;
    }
    while (year >= FILTER_MIN_YEAR) {
      const yy = `${year}`.slice(-2);
      out.push(`${MONTH_LABELS[monthIndex]} '${yy}`);
      monthIndex -= 1;
      if (monthIndex < 0) {
        monthIndex = 11;
        year -= 1;
      }
    }
    return out;
  }, []);

  /** Day strip: Today through 7 Days Ago. */
  const dayOptions = useMemo(() => {
    const out: string[] = ['Today', 'Yesterday'];
    for (let i = 2; i <= 7; i += 1) out.push(`${i} Days Ago`);
    return out;
  }, []);

  const [coverReleaseTick, setCoverReleaseTick] = useState(0);
  /** True while a day/month fetch is holding the load splash. */
  const localFetchOpenRef = useRef(false);
  const reportLoadSources = useCallback(
    (sources: MapLoadSource[]) => {
      localFetchOpenRef.current = sources.length > 0;
      onLocalLoadSources(sources);
    },
    [onLocalLoadSources],
  );

  /** Keep each local day's readings so a later day pick does not download them again. */
  const storeDayBundles = useCallback((purpleAirRows: PurpleAirRow[], clarityRows: ClarityRow[]) => {
    const days = new Map<string, { purpleAir: PurpleAirRow[]; clarity: ClarityRow[] }>();
    const bucketFor = (time: string | null | undefined) => {
      if (!time) return null;
      const date = new Date(time);
      if (!Number.isFinite(date.getTime())) return null;
      const key = dateKeyLocal(date);
      let bucket = days.get(key);
      if (!bucket) {
        bucket = { purpleAir: [], clarity: [] };
        days.set(key, bucket);
      }
      return bucket;
    };
    for (const row of purpleAirRows) bucketFor(row.time)?.purpleAir.push(row);
    for (const row of clarityRows) bucketFor(row.time)?.clarity.push(row);
    for (const [key, bucket] of days) {
      const series = buildAverageAqiTimeseriesFromFeeds(bucket.purpleAir, bucket.clarity).filter(
        (point) => dateKeyLocal(new Date(point.time)) === key,
      );
      dayBundleRef.current.set(key, {
        purpleAir: bucket.purpleAir,
        clarity: bucket.clarity,
        series,
      });
    }
  }, []);

  const applyCachedDay = useCallback((label: string, dayKey: string) => {
    const bundle = dayBundleRef.current.get(dayKey);
    if (!bundle) return false;
    dayLoadGenRef.current += 1;
    monthLoadGenRef.current += 1;
    setReadyDayLoad(null);
    setReadyMonthLoad(null);
    reportLoadSources([]);
    setTimeFilterMode('Day');
    setSelectedDayLabel(label);
    setPastDayPurpleAir(bundle.purpleAir);
    setPastDayClarity(bundle.clarity);
    setPastDayAverageAqiTimeseries(bundle.series);
    setDayPastRowsLoading(false);
    return true;
  }, [reportLoadSources]);

  const applyTodayImmediately = useCallback(() => {
    reportLoadSources([]);
    setTimeFilterMode('Day');
    setSelectedDayLabel('Today');
    setPastDayAverageAqiTimeseries([]);
    setPastDayPurpleAir([]);
    setPastDayClarity([]);
    setDayPastRowsLoading(false);
    setMonthRowsLoading(false);
    if (timelineTimesAsc.length === 0) return;
    const latestTimelineIso = [...timelineTimesAsc]
      .filter((iso) => Number.isFinite(new Date(iso).getTime()))
      .sort((a, b) => new Date(a).getTime() - new Date(b).getTime())
      .at(-1);
    if (!latestTimelineIso) return;
    const latestSourceIndex = timelineTimesAsc.findIndex((iso) => iso === latestTimelineIso);
    if (latestSourceIndex >= 0) onTimelineIndexChange(latestSourceIndex);
  }, [onTimelineIndexChange, reportLoadSources, timelineTimesAsc]);

  /** Loads one calendar day. Today uses the live timeline; older days fetch that local day. */
  const selectDayLabel = useCallback((picked: string) => {
    if (timeFilterMode === 'Day' && picked === selectedDayLabel && readyDayLoad == null) return;
    if (picked === 'Today') {
      dayLoadGenRef.current += 1;
      monthLoadGenRef.current += 1;
      setReadyDayLoad(null);
      setReadyMonthLoad(null);
      // Splash is still coming up: hold Today's chart until it is opaque.
      if (localFetchOpenRef.current && !loadCoverOpaque) {
        setReadyDayLoad({
          gen: dayLoadGenRef.current,
          label: 'Today',
          purpleAir: [],
          clarity: [],
          series: [],
        });
        return;
      }
      applyTodayImmediately();
      return;
    }
    const offset = dayOffsetFromRelativeLabel(picked);
    if (offset == null) return;
    const { startIso, endIso, dayKey } = localDayBoundsForOffset(offset);
    if (applyCachedDay(picked, dayKey)) return;
    const gen = (dayLoadGenRef.current += 1);
    monthLoadGenRef.current += 1;
    setReadyDayLoad(null);
    setReadyMonthLoad(null);
    const pending = new Set<MapLoadSource>(['purple-air', 'clarity']);
    reportLoadSources(sourcesInOrder(pending));
    void (async () => {
      const res = await fetchSensorReadingsBetweenRecordedTimes(startIso, endIso, {
        onFinish: (source) => {
          if (gen !== dayLoadGenRef.current) return;
          pending.delete(source);
          const next = sourcesInOrder(pending);
          // Keep the splash up after the last response; the commit effect releases it.
          if (next.length > 0) reportLoadSources(next);
        },
      });
      if (gen !== dayLoadGenRef.current) return;
      const purpleAirRows = res.purpleAir ?? [];
      const clarityRows = res.clarity ?? [];
      if (res.error && purpleAirRows.length === 0 && clarityRows.length === 0) {
        reportLoadSources([]);
        Alert.alert(content.historyLoadErrorTitle, content.historyLoadErrorBody);
        return;
      }
      onIngestSensorReadings(purpleAirRows, clarityRows);
      storeDayBundles(purpleAirRows, clarityRows);
      const series = buildAverageAqiTimeseriesFromFeeds(purpleAirRows, clarityRows).filter(
        (point) => dateKeyLocal(new Date(point.time)) === dayKey,
      );
      setReadyDayLoad({
        gen,
        label: picked,
        purpleAir: purpleAirRows,
        clarity: clarityRows,
        series,
      });
    })();
  }, [
    applyCachedDay,
    applyTodayImmediately,
    content.historyLoadErrorBody,
    content.historyLoadErrorTitle,
    loadCoverOpaque,
    onIngestSensorReadings,
    readyDayLoad,
    reportLoadSources,
    selectedDayLabel,
    storeDayBundles,
    timeFilterMode,
  ]);

  const [modelProjectionPending, setModelProjectionPending] = useState(false);

  /** Forecast uses the live Today surface. Return there first when another day is showing. */
  const handleModelingPress = useCallback(() => {
    if (
      timeFilterMode === 'Day' &&
      selectedDayLabel === 'Today' &&
      viewingLive &&
      !timelineLoading &&
      !loading &&
      kriging.length > 0
    ) {
      onModelProjectionOpenChange(true);
      return;
    }
    setModelProjectionPending(true);
    selectDayLabel('Today');
  }, [
    kriging.length,
    loading,
    onModelProjectionOpenChange,
    selectDayLabel,
    selectedDayLabel,
    timeFilterMode,
    timelineLoading,
    viewingLive,
  ]);

  useEffect(() => {
    if (!modelProjectionPending) return;
    if (timeFilterMode !== 'Day' || selectedDayLabel !== 'Today') return;
    if (!viewingLive || timelineLoading || loading || kriging.length === 0) return;
    setModelProjectionPending(false);
    onModelProjectionOpenChange(true);
  }, [
    kriging.length,
    loading,
    modelProjectionPending,
    onModelProjectionOpenChange,
    selectedDayLabel,
    timeFilterMode,
    timelineLoading,
    viewingLive,
  ]);

  /** Loads one calendar month: daily rows and every sensor reading in that window. */
  const selectMonthLabel = useCallback((picked: string) => {
    if (timeFilterMode === 'Month' && picked === selectedMonthLabel && readyMonthLoad == null) return;
    const cachedRows = monthBundleRef.current.get(picked);
    if (cachedRows) {
      monthLoadGenRef.current += 1;
      dayLoadGenRef.current += 1;
      setReadyDayLoad(null);
      setReadyMonthLoad(null);
      reportLoadSources([]);
      setTimeFilterMode('Month');
      setSelectedMonthLabel(picked);
      setCalendarRows(cachedRows);
      setMonthRowsLoading(false);
      return;
    }
    const gen = (monthLoadGenRef.current += 1);
    dayLoadGenRef.current += 1;
    setReadyDayLoad(null);
    setReadyMonthLoad(null);
    const monthStart = monthLabelToStartDate(picked);
    const monthStartKey = dateKeyLocal(monthStart);
    const monthParts = pacificParts(monthStart);
    const daysInSelectedMonth = pacificDaysInMonth(monthParts.year, monthParts.month);
    const monthEndKey = addPacificDays(monthStartKey, daysInSelectedMonth - 1) ?? monthStartKey;
    const monthStartBounds = pacificDayBoundsIso(monthStartKey);
    const monthEndBounds = pacificDayBoundsIso(monthEndKey);
    const bounds = picked === 'This Month'
      ? rollingMonthChartBounds()
      : {
          startIso: monthStartBounds?.startIso ?? monthStart.toISOString(),
          endIso: monthEndBounds?.endIso ?? monthStart.toISOString(),
        };
    const pending = new Set<MapLoadSource>(['purple-air', 'clarity', 'daily-aqi']);
    reportLoadSources(sourcesInOrder(pending));
    void (async () => {
      const publish = () => {
        if (gen !== monthLoadGenRef.current) return;
        const next = sourcesInOrder(pending);
        if (next.length > 0) reportLoadSources(next);
      };
      const [dailyRes, sensorRes] = await Promise.all([
        fetchDailySensorAqiBetweenRecordedTimes(bounds.startIso, bounds.endIso).then((result) => {
          pending.delete('daily-aqi');
          publish();
          return result;
        }),
        fetchSensorReadingsBetweenRecordedTimes(bounds.startIso, bounds.endIso, {
          onFinish: (source) => {
            pending.delete(source);
            publish();
          },
        }),
      ]);
      if (gen !== monthLoadGenRef.current) return;
      if (dailyRes.error && sensorRes.error) {
        reportLoadSources([]);
        Alert.alert(content.historyLoadErrorTitle, content.historyLoadErrorBody);
        return;
      }
      const rows = dailyRes.data ?? [];
      const purpleAirRows = sensorRes.purpleAir ?? [];
      const clarityRows = sensorRes.clarity ?? [];
      if (!dailyRes.error) onIngestDailySnapshots(rows);
      if (!sensorRes.error) {
        onIngestSensorReadings(purpleAirRows, clarityRows);
        storeDayBundles(purpleAirRows, clarityRows);
      }
      monthBundleRef.current.set(picked, rows);
      setReadyMonthLoad({ gen, label: picked, rows });
    })();
  }, [
    content.historyLoadErrorBody,
    content.historyLoadErrorTitle,
    onIngestDailySnapshots,
    onIngestSensorReadings,
    readyMonthLoad,
    reportLoadSources,
    selectedMonthLabel,
    storeDayBundles,
    timeFilterMode,
  ]);

  /** Day resets to Today. Month keeps the month already selected. */
  const selectTimeFilterMode = useCallback(
    (mode: 'Day' | 'Month') => {
      if (mode === timeFilterMode) return;
      if (mode === 'Day') {
        selectDayLabel('Today');
        return;
      }
      selectMonthLabel(selectedMonthLabel);
    },
    [selectDayLabel, selectMonthLabel, selectedMonthLabel, timeFilterMode],
  );

  // Commit a finished day/month fetch only after the splash is fully opaque.
  useEffect(() => {
    if (!loadCoverOpaque || readyDayLoad == null) return;
    if (readyDayLoad.gen !== dayLoadGenRef.current) {
      setReadyDayLoad(null);
      return;
    }
    awaitingCoverReleaseRef.current = true;
    setCoverReleaseTick((tick) => tick + 1);
    setTimeFilterMode('Day');
    setSelectedDayLabel(readyDayLoad.label);
    if (readyDayLoad.label === 'Today') {
      setPastDayAverageAqiTimeseries([]);
      setPastDayPurpleAir([]);
      setPastDayClarity([]);
    } else {
      setPastDayPurpleAir(readyDayLoad.purpleAir);
      setPastDayClarity(readyDayLoad.clarity);
      setPastDayAverageAqiTimeseries(readyDayLoad.series);
    }
    setDayPastRowsLoading(false);
    setReadyDayLoad(null);
  }, [loadCoverOpaque, readyDayLoad]);

  useEffect(() => {
    if (!loadCoverOpaque || readyMonthLoad == null) return;
    if (readyMonthLoad.gen !== monthLoadGenRef.current) {
      setReadyMonthLoad(null);
      return;
    }
    awaitingCoverReleaseRef.current = true;
    setCoverReleaseTick((tick) => tick + 1);
    setTimeFilterMode('Month');
    setSelectedMonthLabel(readyMonthLoad.label);
    setCalendarRows(readyMonthLoad.rows);
    setMonthRowsLoading(false);
    setReadyMonthLoad(null);
  }, [loadCoverOpaque, readyMonthLoad]);

  /**
   * Scrub chart model for TimeRangeModule. Shape is always { points, ticks, selectedPosition }.
   * Day/Today: hourly slots + hook averageAqiTimeseries. Past day: fetched readings.
   * Month: daily buckets from calendarRows (30-day window or full calendar month).
   */
  const chartData = useMemo(() => {
    if (timeFilterMode === 'Day' && selectedDayLabel === 'Today') {
      const slots = generateRolling24hHourlySlotIsos(averageAqiTimeseries);
      return buildHourlyTimelineChart(slots, averageAqiTimeseries, selectedTimeIsoForUi, (hour) =>
        hourTickLabel(hour, language),
      );
    }

    if (timeFilterMode === 'Day' && selectedDayLabel !== 'Today') {
      const offset = dayOffsetFromRelativeLabel(selectedDayLabel);
      const slots =
        offset == null ? [] : generateLocalCalendarDayHourlySlotIsos(localDayBoundsForOffset(offset).dayKey);
      return buildHourlyTimelineChart(
        slots,
        pastDayAverageAqiTimeseries,
        selectedTimeIsoForUi,
        (hour) => hourTickLabel(hour, language),
      );
    }

    if (timeFilterMode === 'Month') {
      if (selectedMonthLabel === 'This Month') {
        const yesterday = pacificDayKeyFromOffset(1);
        const startKey = addPacificDays(yesterday, -29) ?? yesterday;
        const startBounds = pacificDayBoundsIso(startKey);
        const endBounds = pacificDayBoundsIso(yesterday);
        const startMs = startBounds ? Date.parse(startBounds.startIso) : Number.NEGATIVE_INFINITY;
        const endMs = endBounds ? Date.parse(endBounds.endIso) : Number.POSITIVE_INFINITY;
        const byDay = new Map<string, { pm25: number[]; aqi: number[]; latest: string | null }>();
        for (const r of calendarRows) {
          const d = new Date(r.time);
          const ts = d.getTime();
          if (!Number.isFinite(ts) || ts < startMs || ts > endMs) continue;
          const key = dateKeyLocal(d);
          const curr = byDay.get(key) ?? { pm25: [], aqi: [], latest: null };
          if (r.pm25 != null && Number.isFinite(r.pm25) && r.pm25 >= 0) curr.pm25.push(r.pm25);
          if (r.aqi != null && Number.isFinite(r.aqi)) curr.aqi.push(r.aqi);
          if (!curr.latest || ts > new Date(curr.latest).getTime()) curr.latest = r.time;
          byDay.set(key, curr);
        }

        const points = Array.from({ length: 30 }, (_, i) => {
          const key = addPacificDays(startKey, i) ?? startKey;
          const bucket = byDay.get(key);
          const dayAqi = bucket ? dailyBucketAqi(bucket.pm25, bucket.aqi) : null;
          const bounds = pacificDayBoundsIso(key);
          const normalized = i / 29;
          return {
            time: bounds?.startIso ?? new Date().toISOString(),
            avgAqi: dayAqi ?? 0,
            // "This Month" should advance forward in time as position increases.
            position: normalized,
            selectableTime: bucket?.latest ?? null,
          };
        });

        const findLatestDayIndex = (dayOfMonth: number): number => {
          for (let i = points.length - 1; i >= 0; i -= 1) {
            if (pacificParts(new Date(points[i].time)).day === dayOfMonth) return i;
          }
          return -1;
        };
        const firstIdx = findLatestDayIndex(1);
        const fifteenthIdx = findLatestDayIndex(15);
        const selectedDayKey = selectedTimeIsoForUi ? dateKeyLocal(new Date(selectedTimeIsoForUi)) : null;
        const selectedPosition =
          selectedDayKey == null
            ? null
            : points.find((p) => dateKeyLocal(new Date(p.time)) === selectedDayKey)?.position ?? null;
        const buildTickLabel = (index: number, kind: 'first' | 'fifteenth') => {
          const d = new Date(points[index].time);
          const abbr = monthAbbrForChart(pacificParts(d).month - 1, language);
          return kind === 'first' ? content.monthTickFirst(abbr) : content.monthTickFifteenth(abbr);
        };
        const ticks = [
          firstIdx >= 0 ? { position: points[firstIdx].position, label: buildTickLabel(firstIdx, 'first') } : null,
          fifteenthIdx >= 0
            ? { position: points[fifteenthIdx].position, label: buildTickLabel(fifteenthIdx, 'fifteenth') }
            : null,
        ].filter((tick): tick is { position: number; label: string } => tick != null);

        return {
          points,
          ticks,
          selectedPosition,
        };
      }

      const target = monthLabelToStartDate(selectedMonthLabel);
      const targetParts = pacificParts(target);
      const daysInMonth = pacificDaysInMonth(targetParts.year, targetParts.month);
      const rows = calendarRows.filter((r) => {
        const d = new Date(r.time);
        return Number.isFinite(d.getTime()) && monthKeyLocal(d) === monthKeyLocal(target);
      });
      const byDay = new Map<number, { pm25: number[]; aqi: number[]; latest: string | null }>();
      for (const r of rows) {
        const d = new Date(r.time);
        if (!Number.isFinite(d.getTime())) continue;
        const day = pacificParts(d).day;
        const curr = byDay.get(day) ?? { pm25: [], aqi: [], latest: null };
        if (r.pm25 != null && Number.isFinite(r.pm25) && r.pm25 >= 0) curr.pm25.push(r.pm25);
        if (r.aqi != null && Number.isFinite(r.aqi)) curr.aqi.push(r.aqi);
        if (!curr.latest || new Date(r.time).getTime() > new Date(curr.latest).getTime()) curr.latest = r.time;
        byDay.set(day, curr);
      }
      const points = Array.from({ length: daysInMonth }, (_, i) => {
        const day = i + 1;
        const bucket = byDay.get(day);
        const avgAqi = bucket ? (dailyBucketAqi(bucket.pm25, bucket.aqi) ?? 0) : 0;
        const iso = pacificDateFromYmd(targetParts.year, targetParts.month, day).toISOString();
        const normalized = daysInMonth <= 1 ? 0 : i / (daysInMonth - 1);
        return {
          time: iso,
          avgAqi,
          // Month view should advance forward in time as position increases.
          position: normalized,
          selectableTime: bucket?.latest ?? null,
        };
      });
      const selectedDayKey = selectedTimeIsoForUi ? dateKeyLocal(new Date(selectedTimeIsoForUi)) : null;
      return {
        points,
        ticks: [
          { position: 0, label: '1' },
          { position: 0.25, label: `${Math.max(1, Math.round(daysInMonth * 0.25))}` },
          { position: 0.5, label: `${Math.max(1, Math.round(daysInMonth * 0.5))}` },
          { position: 0.75, label: `${Math.max(1, Math.round(daysInMonth * 0.75))}` },
        ],
        selectedPosition:
          selectedDayKey == null
            ? null
            : points.find((p) => dateKeyLocal(new Date(p.time)) === selectedDayKey)?.position ?? null,
      };
    }

    return { points: [], ticks: [], selectedPosition: null };
  }, [
    calendarRows,
    pastDayAverageAqiTimeseries,
    averageAqiTimeseries,
    selectedDayLabel,
    selectedMonthLabel,
    selectedTimeIsoForUi,
    timelineIndex,
    timelineTimesAsc,
    timeFilterMode,
    content,
    language,
  ]);

  const scrubMarkerLabel = useMemo(() => {
    // Prefer the no-data bucket while one is pinned so the marker reflects
    // exactly where the user landed.
    const iso = pendingNoDataBucketTime ?? selectedTimeIsoForUi;
    if (!iso) return null;
    const selectedDate = new Date(iso);
    if (!Number.isFinite(selectedDate.getTime())) return null;
    if (timeFilterMode === 'Day') {
      return selectedDate.toLocaleTimeString(content.localeTag, { hour: 'numeric', timeZone: PACIFIC_TIME_ZONE });
    }
    return formatMapScrubMonthDate(selectedDate, language, content.localeTag);
  }, [content.localeTag, language, pendingNoDataBucketTime, selectedTimeIsoForUi, timeFilterMode]);

  /** Scrub marker position: pinned no-data bucket wins over chart selectedPosition. */
  const effectiveSelectedPosition = useMemo(() => {
    if (pendingNoDataBucketTime != null) {
      const match = chartData.points.find((p) => p.time === pendingNoDataBucketTime);
      if (match) return match.position;
    }
    return chartData.selectedPosition;
  }, [chartData.points, chartData.selectedPosition, pendingNoDataBucketTime]);

  // Blank map when user scrubbed a no-data bucket (month) OR historical snapshot has zero sensors.
  const showInsufficientOverlay =
    pendingNoDataBucketTime != null ||
    (!isDayHourlyMode && !viewingLive && insufficientData);
  const insufficientSubtitle =
    pendingNoDataBucketTime == null
      ? content.insufficientDataSubtitle
      : timeFilterMode === 'Month'
        ? content.noDailyReadingSubtitle
        : content.noHourlyReadingSubtitle;
  const mapSensors = showInsufficientOverlay
    ? []
    : isDayHourlyMode
      ? mapDisplaySensors
      : sensors;
  const heatmapSensors = showInsufficientOverlay ? [] : sensors;
  const mapKriging = showInsufficientOverlay ? [] : kriging;

  // Drop any open sensor callout when entering an empty-map state, since the
  // pin it referenced is no longer on screen.
  useEffect(() => {
    if (showInsufficientOverlay && mapSensors.length === 0 && selected != null) setSelected(null);
  }, [mapSensors.length, selected, showInsufficientOverlay]);

  const lastAppliedSwitchKeyRef = useRef<string | null>(null);
  const lastFilterSwitchKeyRef = useRef<string | null>(null);
  /** After filter change, jump timeline to latest valid time; refs avoid fighting user scrubs on re-render. */
  useEffect(() => {
    const switchKey = `${timeFilterMode}:${
      timeFilterMode === 'Month' ? selectedMonthLabel : timeFilterMode === 'Day' ? selectedDayLabel : ''
    }`;
    if (lastFilterSwitchKeyRef.current !== switchKey) {
      lastFilterSwitchKeyRef.current = switchKey;
      // Switching filters invalidates any bucket the user had landed on.
      setPendingNoDataBucketTime(null);
    }

    if (timeFilterMode === 'Day' && selectedDayLabel === 'Today') {
      if (timelineTimesAsc.length === 0) return;
      const latestTimelineIso = [...timelineTimesAsc]
        .filter((iso) => Number.isFinite(new Date(iso).getTime()))
        .sort((a, b) => new Date(a).getTime() - new Date(b).getTime())
        .at(-1);
      if (!latestTimelineIso) return;
      const appliedKey = `${switchKey}::${latestTimelineIso}`;
      if (lastAppliedSwitchKeyRef.current === appliedKey) return;
      lastAppliedSwitchKeyRef.current = appliedKey;
      const latestSourceIndex = timelineTimesAsc.findIndex((iso) => iso === latestTimelineIso);
      if (latestSourceIndex >= 0) onTimelineIndexChange(latestSourceIndex);
      return;
    }

    if (timeFilterMode === 'Day' && selectedDayLabel !== 'Today') {
      if (dayPastRowsLoading) return;
      const latest = latestRecordedTimeFromTimeseries(pastDayAverageAqiTimeseries);
      if (!latest) return;
      const appliedKey = `${switchKey}::${latest}`;
      if (lastAppliedSwitchKeyRef.current === appliedKey) return;
      lastAppliedSwitchKeyRef.current = appliedKey;
      onSelectRecordedTime(latest);
      return;
    }

    const latestSelectableTime = latestSelectableTimeFromChartPoints(chartData.points);
    if (!latestSelectableTime) return;
    const appliedKey = `${switchKey}::${latestSelectableTime}`;
    if (lastAppliedSwitchKeyRef.current === appliedKey) return;
    lastAppliedSwitchKeyRef.current = appliedKey;
    onSelectRecordedTime(latestSelectableTime);
  }, [
    chartData.points,
    dayPastRowsLoading,
    onSelectRecordedTime,
    onTimelineIndexChange,
    pastDayAverageAqiTimeseries,
    selectedDayLabel,
    selectedMonthLabel,
    timeFilterMode,
    timelineTimesAsc,
  ]);

  // Runs after the filter effect above so the timeline move and the splash release batch together.
  useEffect(() => {
    if (!awaitingCoverReleaseRef.current) return;
    awaitingCoverReleaseRef.current = false;
    reportLoadSources([]);
  }, [coverReleaseTick, reportLoadSources]);

  /**
   * Bridge TimeRangeModule scrub → useSsfAirQuality timeline.
   * Preview: only updates index when recordedTime is already in timelineTimesAsc.
   * Commit (or Month / past-day): calls onSelectRecordedTime. No-data buckets
   * set pendingNoDataBucketTime without moving global timeline.
   */
  const applyScrubRecordedTime = useCallback(
    (recordedTime: string, { isCommit }: { isCommit: boolean }) => {
      // Bucket with selectableTime == null: show empty map overlay, do not call onSelectRecordedTime.
      const noDataBucket = chartData.points.find(
        (p) => p.time === recordedTime && p.selectableTime == null,
      );
      if (noDataBucket) {
        if (pendingNoDataBucketTime !== recordedTime) {
          setPendingNoDataBucketTime(recordedTime);
        }
        return;
      }

      if (pendingNoDataBucketTime != null) setPendingNoDataBucketTime(null);

      const sourceIndex = timelineTimesAsc.findIndex((iso) => iso === recordedTime);
      if (sourceIndex >= 0) {
        if (sourceIndex !== timelineIndex) onTimelineIndexChange(sourceIndex);
        return;
      }
      const dayPastMode = timeFilterMode === 'Day' && selectedDayLabel !== 'Today';
      if (isCommit || timeFilterMode === 'Month' || dayPastMode) onSelectRecordedTime(recordedTime);
    },
    [
      chartData.points,
      onSelectRecordedTime,
      onTimelineIndexChange,
      pendingNoDataBucketTime,
      selectedDayLabel,
      timeFilterMode,
      timelineIndex,
      timelineTimesAsc,
    ],
  );

  return (
    // screenRoot: map + centered scrub chart + full-width date bar + alert-pick overlay
    <View style={styles.screenRoot}>
      <View style={styles.screenContent}>
        <View style={styles.main}>
          <View style={styles.mapCol}>
            {!modelProjectionOpen ? (
            <SsfMap
              ref={mapRef}
              sensors={mapSensors}
              heatmapSensors={heatmapSensors}
              kriging={mapKriging}
              mapRegion={mapRegion}
              onPanelTouch={markPanelTouch}
              isPanelTouchLocked={isPanelTouchLocked}
              onZoomStateChange={setMapZoomState}
              logoLeft={
                isSelectingAlertLocation
                  ? MAP_CHROME_SIDE_INSET
                  : logoLeftAfterAlert(alertButtonWidth > 0 ? alertButtonWidth : 84)
              }
              selected={selected ? { latitude: selected.lat, longitude: selected.lon } : null}
              selectedCalloutPlacement={selectedCalloutPlacement}
              selectedCalloutShiftX={selectedCalloutShiftX}
              selectedCallout={
                selected ? (
                  /* Panel: full `sensors` for closest-sensor lookup; `mapKriging` matches visible heatmap (may be []). */
                  <AqiPanel
                    selected={selected}
                    selectedLabel={selected.label}
                    selectedSensor={
                      selected.sensorIndex != null
                        ? {
                            sensorIndex: selected.sensorIndex,
                            source: selected.sensorSource,
                          }
                        : null
                    }
                    staleSensorReading={selected.staleSensorReading ?? null}
                    loading={loading}
                    error={error}
                    sensors={sensors}
                    kriging={mapKriging}
                    mapRegion={mapRegion}
                    onClose={clearSelection}
                    sheetMode
                    sheetDocked
                    reminderBellActive={isReminderForCoordinate(selected)}
                    onReminderPickThreshold={async (categoryIndex, cooldownMinutes) => {
                      if (selected == null) return;
                      try {
                        await setReminder(selected.lat, selected.lon, categoryIndex, cooldownMinutes);
                      } catch (error) {
                        reportReminderError(error);
                      }
                    }}
                    onReminderCooldownChange={async (cooldownMinutes) => {
                      if (reminder == null) return;
                      try {
                        await setReminder(
                          reminder.lat,
                          reminder.lon,
                          reminder.categoryIndex,
                          cooldownMinutes,
                        );
                      } catch (error) {
                        reportReminderError(error);
                      }
                    }}
                    onReminderClear={() => {
                      void clearReminder().catch((error) => {
                        reportReminderError(error);
                      });
                    }}
                    savedReminderCategoryIndex={reminder?.categoryIndex ?? null}
                    savedReminderCooldownMinutes={reminder?.cooldownMinutes ?? null}
                    openReminderModalSignal={openReminderModalSignal}
                    onPanelTouchStart={markPanelTouch}
                  />
                ) : null
              }
              reminderLocation={
                reminder ? { latitude: reminder.lat, longitude: reminder.lon } : null
              }
              onSelectCoordinate={onSelectCoordinate}
            />
            ) : (
              <View style={styles.mapColPlaceholder} />
            )}
            {!modelProjectionOpen && !isSelectingAlertLocation ? (
              <MapScaleActions
                onNotificationPress={focusNotificationLocation}
                onModelingPress={handleModelingPress}
                onZoomIn={() => mapRef.current?.zoomIn()}
                onZoomOut={() => mapRef.current?.zoomOut()}
                canZoomIn={mapZoomState.canZoomIn}
                canZoomOut={mapZoomState.canZoomOut}
                onAlertWidthChange={setAlertButtonWidth}
              />
            ) : null}
            {showInsufficientOverlay ? (
              <View style={styles.insufficientWrap} pointerEvents="none">
                <View style={styles.insufficientCard}>
                  <View style={styles.insufficientIconWrap}>
                    <Ionicons name="cloud-offline-outline" size={22} color="#475569" />
                  </View>
                  <Text style={styles.insufficientTitle}>{content.insufficientDataTitle}</Text>
                  <Text style={styles.insufficientSubtitle}>{insufficientSubtitle}</Text>
                </View>
              </View>
            ) : null}
          </View>

          <View
            style={[styles.dateFilterBarHost, { bottom: tabBarOverlap(insets.bottom) }]}
            pointerEvents={isSelectingAlertLocation ? 'none' : 'auto'}
          >
            <View
              pointerEvents="none"
              style={[
                styles.dateFilterBarBackdrop,
                { bottom: -Math.max(tabBarOverlap(insets.bottom), DATE_BAR_CORNER_EXTENSION) },
              ]}
            >
              <View style={styles.dateFilterBarToggleFill} />
              <View style={styles.dateFilterBarScrubFill} />
            </View>
            <MapTimeFilterBar
              mode={timeFilterMode}
              dayOptions={dayOptions}
              monthOptions={monthOptions}
              selectedDayLabel={selectedDayLabel}
              selectedMonthLabel={selectedMonthLabel}
              language={language}
              content={content}
              loading={timelineLoading || monthRowsLoading || dayPastRowsLoading}
              onSelectMode={selectTimeFilterMode}
              onSelectDay={selectDayLabel}
              onSelectMonth={selectMonthLabel}
            />
          </View>

          <View
            style={[
              styles.timeOfDayWrap,
              {
                left: TIME_SLIDER_SIDE_INSET,
                right: TIME_SLIDER_SIDE_INSET,
                bottom:
                  tabBarOverlap(insets.bottom) +
                  MAP_DATE_FILTER_BAR_HEIGHT +
                  DATE_FILTER_BAR_GAP -
                  TIME_RANGE_GRAPH_BOTTOM_INSET,
              },
            ]}
            pointerEvents={isSelectingAlertLocation ? 'none' : 'auto'}
          >
            <TimeRangeModule
              key={`${timeFilterMode}:${selectedMonthLabel}:${selectedDayLabel}`}
              points={chartData.points}
              active
              loading={timelineLoading || monthRowsLoading || dayPastRowsLoading}
              selectedPosition={effectiveSelectedPosition}
              ticks={chartData.ticks}
              markerLabel={scrubMarkerLabel}
              scrubHintLabel={content.timelineDragHint}
              topLabel={
                timeFilterMode === 'Month'
                  ? selectedMonthLabel === 'This Month'
                    ? content.timelineYesterday
                    : null
                  : timeFilterMode === 'Day' && selectedDayLabel === 'Today'
                    ? content.timelineNow
                    : null
              }
              graphOnly
              onPreviewTime={(recordedTime) => {
                applyScrubRecordedTime(recordedTime, { isCommit: false });
              }}
              onCommitTime={(recordedTime) => {
                applyScrubRecordedTime(recordedTime, { isCommit: true });
              }}
            />
          </View>
        </View>
        {isSelectingAlertLocation ? (
          <LinearGradient
            pointerEvents="none"
            colors={['rgba(15, 23, 42, 0.32)', 'rgba(15, 23, 42, 0.15)', 'rgba(15, 23, 42, 0)']}
            locations={[0, 0.72, 1]}
            style={[styles.alertSelectionTopDim, { height: alertSelectionTopDimHeight }]}
          />
        ) : null}
        <AlertLocationSelectionBanner
          visible={isSelectingAlertLocation}
          onCancel={cancelAlertLocationSelection}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screenRoot: { flex: 1, backgroundColor: '#e8f0fe', overflow: 'hidden' },
  screenContent: { flex: 1, position: 'relative' },
  main: { flex: 1, minHeight: 0 },
  mapCol: { flex: 1, minHeight: 0, zIndex: 0 },
  mapColPlaceholder: { flex: 1, minHeight: 0, backgroundColor: '#dbeafe' },
  alertSelectionTopDim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 55,
  },
  dateFilterBarHost: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 32,
    elevation: 32,
  },
  dateFilterBarBackdrop: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(148,163,184,0.55)',
  },
  dateFilterBarToggleFill: {
    width: '10%',
    backgroundColor: 'rgba(51, 65, 85, 0.72)',
  },
  dateFilterBarScrubFill: {
    width: '90%',
    backgroundColor: 'rgba(255,255,255,0.72)',
  },
  timeOfDayWrap: {
    position: 'absolute',
    zIndex: 30,
    elevation: 30,
    overflow: 'visible',
  },
  insufficientWrap: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 3,
  },
  insufficientCard: {
    minWidth: 220,
    maxWidth: 320,
    paddingHorizontal: 22,
    paddingTop: 18,
    paddingBottom: 16,
    alignItems: 'center',
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.94)',
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.45)',
    shadowColor: '#0f172a',
    shadowOpacity: 0.18,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  insufficientIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(226,232,240,0.85)',
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.5)',
    marginBottom: 8,
  },
  insufficientTitle: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.3,
    color: '#0f172a',
    textAlign: 'center',
  },
  insufficientSubtitle: {
    marginTop: 4,
    fontSize: 12,
    fontWeight: '600',
    color: '#64748b',
    textAlign: 'center',
    letterSpacing: 0.15,
  },
});
