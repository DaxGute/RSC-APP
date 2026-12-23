/**
 * Graph tab: one AQI line, colored in horizontal EPA bands like the map chart.
 * Day, month, year, and decade share the Y scale; only the X bins change.
 * Mounted from App.tsx.
 */
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  LayoutChangeEvent,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { ClipPath, Defs, G, Path, Rect } from 'react-native-svg';
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { dateKeyFromIso } from '../../lib/graph/aqiCalendarData';
import {
  buildAverageAqiTimeseries,
  computeRollingWeekHourlyAverages,
  enumerateDaysInMonth,
  monthKeyFromDate,
  ROLLING_WEEK_DAYS,
} from '../../lib/graph/aqiHourlyAggregation';
import type { ClarityRow, PurpleAirRow } from '../../lib/shell/supabase';
import { AQI_CATEGORY_BANDS, AQI_INDEX_MAX, aqiCategoryBinIndex, meanPm25ToAqi, pm25ToAqi } from '../../lib/shell/airQualityBreakpoints';
import { pacificParts, trailingPacificDayKeys } from '../../lib/shell/pacificTime';
import { fetchDailySensorAqiCalendarRows, fetchSensorReadingsBetweenRecordedTimes } from '../../lib/shell/fetchAirQuality';
import { PM25_MONTHLY_TREND } from '../../lib/graph/ssfTrendsData';
import { useAppLanguage } from '../../contexts/LanguageProvider';
import type { AppLanguage } from '../../contexts/appLanguage';
import { GLOBAL_LANGUAGE_SWITCH_CLEARANCE } from '../shell/GlobalLanguageSwitch';
import { aqiGraphCopy, type AqiGraphCopy } from '../../lib/graph/aqiGraphContent';
import { hourTickLabel } from '../../lib/map/mapScreenContent';
import { educationTheme } from '../../lib/education/educationContent';

type AqiGraphScreenProps = {
  purpleAir: PurpleAirRow[];
  clarity: ClarityRow[];
  timelineTimesAsc: string[];
  timelineIndex: number;
  liveAverageAqi: number | null;
  loading: boolean;
};

const RANGE_COUNT = 4;
/** Month is the default range. */
const INITIAL_RANGE = 1;
const PLOT_HEIGHT = 220;
const Y_AXIS_WIDTH = 36;
const PLOT_PAD_X = 2;
const PLOT_PAD_Y = 10;
const MORPH_MS = 680;
const MORPH_EASING = Easing.inOut(Easing.cubic);

type SeriesPoint = {
  key: string;
  aqi: number | null;
  pm25: number | null;
};

type DailyAqi = {
  dayKey: string;
  aqi: number;
  pm25: number | null;
};

type AxisLabel = {
  key: string;
  /** 0–1 along the plot, left to right. */
  position: number;
  text: string;
  /** Wider tick, for month/day labels like 12/15. */
  wide?: boolean;
};

function average(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function clampIndex(index: number): number {
  return Math.max(0, Math.min(RANGE_COUNT - 1, index));
}

/** Axis ceiling = top of the EPA category that contains the series peak. */
function aqiCategoryAxisMax(peak: number): number {
  const p = Math.max(0, peak);
  for (const band of AQI_CATEGORY_BANDS) {
    if (band.indexHi == null || p <= band.indexHi) {
      return band.indexHi ?? Math.max(p, band.indexLo + 100);
    }
  }
  return 500;
}

function formatHourLabel(hour: number, language: AppLanguage): string {
  return hourTickLabel(hour, language);
}

function formatHourSpoken(hour: number, language: AppLanguage): string {
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  if (language === 'es') return `${hour12} ${hour < 12 ? 'a. m.' : 'p. m.'}`;
  return `${hour12} ${hour < 12 ? 'am' : 'pm'}`;
}

/** 0 at the first point, 1 at the last, so the line spans the plot. */
function linePosition(index: number, count: number): number {
  if (count <= 1) return 0.5;
  return index / (count - 1);
}

/** Horizontal slice of a coarser chart, as fractions of the plot width. */
function slotFrame(count: number, index: number): { left: number; width: number } {
  if (count <= 1) return { left: 0, width: 1 };
  const width = 1 / (count - 1);
  const clamped = Math.max(0, Math.min(count - 1, index));
  if (clamped <= 0) return { left: 0, width };
  if (clamped >= count - 1) return { left: 1 - width, width };
  const center = clamped / (count - 1);
  return { left: Math.max(0, Math.min(1 - width, center - width / 2)), width };
}

/**
 * Where the finer range lives on the coarser one.
 * Day sits in the month's last day, the shown month sits on the year, and the year sits in the decade's last year.
 */
function nestSlot(
  from: number,
  to: number,
  counts: readonly number[],
  monthIndexOnYear: number,
): { left: number; width: number } {
  const lo = Math.min(from, to);
  const hi = Math.max(from, to);
  if (hi - lo !== 1) return { left: 0, width: 1 };
  const count = counts[hi] ?? 0;
  if (count <= 1) return { left: 0, width: 1 };
  const index = lo === 1 && hi === 2 ? monthIndexOnYear : count - 1;
  return slotFrame(count, index);
}

/** Month-view selection that plots the trailing 30 local days instead of a calendar month. */
const PAST_30_DAYS = 'past-30';
/** Year-view selection that plots the trailing 365 local days instead of the current calendar year. */
const PAST_YEAR = 'past-year';

function trailingDayKeys(dayCount: number, now = new Date()): string[] {
  return trailingPacificDayKeys(dayCount, now);
}

/** Monthly means for the trailing 365 local days. Partial months stay in the series so the span is a full year. */
function pastYearMonthSeries(days: DailyAqi[], now = new Date()): SeriesPoint[] {
  const byDay = new Map(days.map((day) => [day.dayKey, day]));
  const groups: { key: string; aqi: number[]; pm25: number[] }[] = [];
  const indexByMonth = new Map<string, number>();
  for (const dayKey of trailingDayKeys(365, now)) {
    const monthKey = dayKey.slice(0, 7);
    let index = indexByMonth.get(monthKey);
    if (index == null) {
      index = groups.length;
      indexByMonth.set(monthKey, index);
      groups.push({ key: monthKey, aqi: [], pm25: [] });
    }
    const group = groups[index];
    const day = byDay.get(dayKey);
    if (!group || !day) continue;
    group.aqi.push(day.aqi);
    if (day.pm25 != null) group.pm25.push(day.pm25);
  }
  return groups.map((group) => ({
    key: group.key,
    aqi: average(group.aqi),
    pm25: average(group.pm25),
  }));
}

function pastYearAxisLabels(points: SeriesPoint[], monthLabels: readonly string[]): AxisLabel[] {
  const last = points.length - 1;
  if (last < 0) return [];
  const chosen: number[] = [];
  for (let index = 0; index <= last; index += 3) chosen.push(index);
  if (chosen[chosen.length - 1] !== last) chosen.push(last);
  const counts = new Map<number, number>();
  for (const index of chosen) {
    const monthIndex = Number(points[index]?.key.slice(5, 7)) - 1;
    counts.set(monthIndex, (counts.get(monthIndex) ?? 0) + 1);
  }
  return chosen.flatMap((index) => {
    const point = points[index];
    if (!point) return [];
    const monthIndex = Number(point.key.slice(5, 7)) - 1;
    const name = monthLabels[monthIndex] ?? point.key;
    const duplicated = (counts.get(monthIndex) ?? 0) > 1;
    return [
      {
        key: point.key,
        position: linePosition(index, points.length),
        text: duplicated ? `${name} ’${point.key.slice(2, 4)}` : name,
        wide: duplicated,
      },
    ];
  });
}

function completeMonthKeys(keys: readonly string[], year: number, currentMonthKey: string): string[] {
  return keys.filter((key) => key.startsWith(`${year}-`) && key !== currentMonthKey);
}

/** Share of samples with AQI at or below `value` (same or cleaner). */
function sameOrBetterPercent(value: number, samples: number[]): number | null {
  if (samples.length < 2) return null;
  let sameOrBetter = 0;
  for (const sample of samples) {
    if (sample <= value) sameOrBetter += 1;
  }
  return Math.round((100 * sameOrBetter) / samples.length);
}

function buildDailyAqiList(
  rows: Array<{ aqi: number | null; pm25: number | null; time: string }>,
): DailyAqi[] {
  const byDay = new Map<string, { aqi: number[]; pm25: number[] }>();
  for (const row of rows) {
    const dayKey = dateKeyFromIso(row.time);
    if (!dayKey) continue;
    const bucket = byDay.get(dayKey) ?? { aqi: [], pm25: [] };
    if (row.pm25 != null && Number.isFinite(row.pm25) && row.pm25 >= 0) bucket.pm25.push(row.pm25);
    const storedAqi = Number.isFinite(Number(row.aqi)) ? Number(row.aqi) : pm25ToAqi(row.pm25);
    if (storedAqi != null && Number.isFinite(storedAqi)) bucket.aqi.push(storedAqi);
    if (bucket.pm25.length === 0 && bucket.aqi.length === 0) continue;
    byDay.set(dayKey, bucket);
  }
  return [...byDay.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .flatMap(([dayKey, bucket]) => {
      const pm25 = average(bucket.pm25);
      const aqi = meanPm25ToAqi(bucket.pm25) ?? average(bucket.aqi);
      if (aqi == null || !Number.isFinite(aqi)) return [];
      return [{ dayKey, aqi, pm25 }];
    });
}

function groupStats(days: DailyAqi[], keyOf: (dayKey: string) => string): { means: number[]; peaks: number[] } {
  const groups = new Map<string, number[]>();
  for (const day of days) {
    const key = keyOf(day.dayKey);
    const bucket = groups.get(key);
    if (bucket) bucket.push(day.aqi);
    else groups.set(key, [day.aqi]);
  }
  const means: number[] = [];
  const peaks: number[] = [];
  for (const values of groups.values()) {
    const mean = average(values);
    if (mean == null) continue;
    means.push(mean);
    peaks.push(Math.max(...values));
  }
  return { means, peaks };
}

type HourSlot = { hour: number; aqi: number };

function lowestHours(slots: HourSlot[]): HourSlot[] {
  if (slots.length === 0) return [];
  const min = Math.min(...slots.map((slot) => slot.aqi));
  return slots.filter((slot) => slot.aqi <= min + 1);
}

function contiguousHourRun(hours: number[]): { start: number; end: number } | null {
  if (hours.length === 0) return null;
  const set = new Set(hours);
  if (set.size >= 24) return { start: 0, end: 23 };
  let best: { start: number; end: number; length: number } | null = null;
  for (const hour of set) {
    if (set.has((hour + 23) % 24)) continue;
    let cursor = hour;
    let length = 1;
    while (set.has((cursor + 1) % 24) && length < 24) {
      cursor = (cursor + 1) % 24;
      length += 1;
    }
    if (best == null || length > best.length) best = { start: hour, end: cursor, length };
  }
  return best == null ? null : { start: best.start, end: best.end };
}

function dayTakeaway(slots: HourSlot[], copy: AqiGraphCopy, language: AppLanguage): string | null {
  const withData = slots.filter((slot) => Number.isFinite(slot.aqi));
  if (withData.length === 0) return null;
  const lowHours = lowestHours(withData).map((slot) => slot.hour);
  const low = contiguousHourRun(lowHours);
  if (!low || new Set(lowHours).size >= 24) return null;
  const start = formatHourSpoken(low.start, language);
  const end = formatHourSpoken(low.end, language);
  return copy.dayLowestAround(low.start === low.end ? start : `${start}–${end}`);
}

function parseMonthKey(monthKey: string): { year: number; monthIndex: number } | null {
  if (monthKey.length !== 7) return null;
  const year = Number(monthKey.slice(0, 4));
  const monthIndex = Number(monthKey.slice(5, 7)) - 1;
  if (!Number.isFinite(year) || monthIndex < 0 || monthIndex > 11) return null;
  return { year, monthIndex };
}

/** Other months need enough days for a stable mean. One pass over days already loaded. */
const SIMILAR_MONTH_MIN_DAYS = 10;
/** Summer has to clear winter by this much before the year insight calls it unusual. */
const SEASON_MARGIN = 3;
const WINTER_MONTHS = new Set([1, 2, 12]);
const SUMMER_MONTHS = new Set([6, 7, 8]);

function mostSimilarMonthKey(targetKey: string, targetMean: number, days: DailyAqi[]): string | null {
  const groups = new Map<string, number[]>();
  for (const day of days) {
    const key = day.dayKey.slice(0, 7);
    if (key === targetKey || key.length !== 7) continue;
    const bucket = groups.get(key);
    if (bucket) bucket.push(day.aqi);
    else groups.set(key, [day.aqi]);
  }
  let bestKey: string | null = null;
  let bestDist = Infinity;
  for (const [key, values] of groups) {
    if (values.length < SIMILAR_MONTH_MIN_DAYS) continue;
    const mean = average(values);
    if (mean == null) continue;
    const dist = Math.abs(mean - targetMean);
    const closer = dist < bestDist - 0.05;
    const tiedAndNewer = Math.abs(dist - bestDist) <= 0.05 && (bestKey == null || key > bestKey);
    if (bestKey == null || closer || tiedAndNewer) {
      bestKey = key;
      bestDist = dist;
    }
  }
  return bestKey;
}

function yearSeasonTakeaway(points: SeriesPoint[], year: number, copy: AqiGraphCopy, currentYear: number): string {
  const winter: number[] = [];
  const summer: number[] = [];
  for (const point of points) {
    if (point.aqi == null || !Number.isFinite(point.aqi)) continue;
    const month = Number(point.key.slice(5, 7));
    if (WINTER_MONTHS.has(month)) winter.push(point.aqi);
    else if (SUMMER_MONTHS.has(month)) summer.push(point.aqi);
  }
  const winterMean = average(winter);
  const summerMean = average(summer);
  if (winterMean != null && summerMean != null && summerMean > winterMean + SEASON_MARGIN) {
    return year === currentYear ? copy.yearSummerUnusual : copy.yearSummerUnusualIn(year);
  }
  return copy.yearWinterTypical;
}

type PlotPoint = { x: number; y: number };

function plotY(value: number, axisMax: number): number {
  const usable = PLOT_HEIGHT - PLOT_PAD_Y * 2;
  const clamped = Math.max(0, Math.min(axisMax, value));
  return PLOT_PAD_Y + usable * (1 - clamped / Math.max(1, axisMax));
}

function plotX(index: number, count: number, width: number): number {
  const usable = Math.max(1, width - PLOT_PAD_X * 2);
  if (count <= 1) return PLOT_PAD_X + usable / 2;
  return PLOT_PAD_X + (index / (count - 1)) * usable;
}

function lineSegments(values: Array<number | null>, width: number, axisMax: number): PlotPoint[][] {
  const segments: PlotPoint[][] = [];
  let current: PlotPoint[] = [];
  values.forEach((value, index) => {
    if (value == null || !Number.isFinite(value)) {
      if (current.length > 0) segments.push(current);
      current = [];
      return;
    }
    current.push({
      x: plotX(index, values.length, width),
      y: plotY(value, axisMax),
    });
  });
  if (current.length > 0) segments.push(current);
  return segments;
}

function pathFromPoints(points: PlotPoint[]): string {
  return points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`).join(' ');
}

function areaFromPoints(points: PlotPoint[]): string {
  if (points.length === 0) return '';
  const bottom = PLOT_HEIGHT - PLOT_PAD_Y;
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last) return '';
  return `${pathFromPoints(points)} L ${last.x.toFixed(2)} ${bottom} L ${first.x.toFixed(2)} ${bottom} Z`;
}

/** Map-style line: dark fill, then the stroke clipped into horizontal AQI color bands. */
function AqiBandLine({
  values,
  axisMax,
  width: widthProp,
}: {
  values: Array<number | null>;
  axisMax: number;
  width?: number;
}) {
  const clipPrefix = useId().replace(/:/g, '');
  const [measured, setMeasured] = useState(0);
  const width = widthProp && widthProp > 0 ? widthProp : measured;
  const onLayout = useCallback((event: LayoutChangeEvent) => {
    const next = event.nativeEvent.layout.width;
    if (next > 0) setMeasured((current) => (Math.abs(current - next) < 0.5 ? current : next));
  }, []);

  const segments = width > 0 ? lineSegments(values, width, axisMax) : [];
  const linePath = segments.map((segment) => pathFromPoints(segment)).join(' ');
  const bands = AQI_CATEGORY_BANDS.flatMap((band, index) => {
    if (band.indexLo >= axisMax) return [];
    const hi = Math.min(band.indexHi ?? AQI_INDEX_MAX, axisMax);
    if (hi <= band.indexLo) return [];
    const yTop = plotY(hi, axisMax);
    const yBottom = plotY(band.indexLo, axisMax);
    return [{ key: `${clipPrefix}-band-${index}`, color: band.bg, y: yTop, height: Math.max(0, yBottom - yTop) }];
  });

  return (
    <View style={styles.plot} onLayout={onLayout}>
      {width > 0 && linePath ? (
        <Svg width={width} height={PLOT_HEIGHT}>
          <Defs>
            {bands.map((band) => (
              <ClipPath key={band.key} id={band.key}>
                <Rect x={0} y={band.y} width={width} height={band.height} />
              </ClipPath>
            ))}
          </Defs>
          {segments.map((segment, index) => (
            <Path key={`area-${index}`} d={areaFromPoints(segment)} fill="rgba(15, 23, 42, 0.28)" />
          ))}
          <Path
            d={linePath}
            fill="none"
            stroke="rgba(2, 6, 23, 0.75)"
            strokeWidth={6}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {bands.map((band) => (
            <G key={`stroke-${band.key}`} clipPath={`url(#${band.key})`}>
              <Path
                d={linePath}
                fill="none"
                stroke={band.color}
                strokeWidth={3}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </G>
          ))}
        </Svg>
      ) : null}
    </View>
  );
}

function MorphPlot({
  values,
  axisMax,
  width,
  morphSv,
  slotLeftSv,
  slotWidthSv,
  zoomInSv,
  incoming,
}: {
  values: Array<number | null>;
  axisMax: number;
  width: number;
  morphSv: SharedValue<number>;
  slotLeftSv: SharedValue<number>;
  slotWidthSv: SharedValue<number>;
  zoomInSv: SharedValue<number>;
  incoming: boolean;
}) {
  const style = useAnimatedStyle(() => {
    if (incoming) {
      return {
        opacity: interpolate(morphSv.value, [0.42, 0.92], [0, 1], Extrapolation.CLAMP),
      };
    }
    const travel = morphSv.value;
    const slotW = Math.min(1, Math.max(0.02, slotWidthSv.value));
    const slotL = slotLeftSv.value;
    const zoomIn = zoomInSv.value > 0.5;
    const endScale = zoomIn ? 1 / slotW : slotW;
    const endLeft = zoomIn ? -slotL * width * endScale : slotL * width;
    return {
      opacity: interpolate(travel, [0, 0.58, 1], [1, 1, 0], Extrapolation.CLAMP),
      left: interpolate(travel, [0, 1], [0, endLeft]),
      transform: [{ scaleX: interpolate(travel, [0, 1], [1, endScale]) }],
    };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.plotLayer, { width, transformOrigin: 'left center' }, style]}
    >
      <AqiBandLine values={values} axisMax={axisMax} width={width} />
    </Animated.View>
  );
}

function Crossfade({
  progress,
  incoming,
  fadeOutEnd,
  fadeInStart,
  children,
}: {
  progress: SharedValue<number>;
  incoming: boolean;
  fadeOutEnd: number;
  fadeInStart: number;
  children: ReactNode;
}) {
  const style = useAnimatedStyle(() => ({
    opacity: incoming
      ? interpolate(progress.value, [fadeInStart, 0.92], [0, 1], Extrapolation.CLAMP)
      : interpolate(progress.value, [0, fadeOutEnd], [1, 0], Extrapolation.CLAMP),
  }));
  return (
    <Animated.View style={[styles.crossfade, style]} pointerEvents="none">
      {children}
    </Animated.View>
  );
}

function XLabels({ labels }: { labels: AxisLabel[] }) {
  return (
    <>
      {labels.map((label) => (
        <Text
          key={label.key}
          style={[
            styles.xLabel,
            label.wide ? styles.xLabelWide : null,
            label.position <= 0.04
              ? styles.xLabelStart
              : label.position >= 0.96
                ? [styles.xLabelEnd, label.wide ? styles.xLabelEndWide : null]
                : { left: `${label.position * 100}%` as `${number}%` },
          ]}
          numberOfLines={1}
        >
          {label.text}
        </Text>
      ))}
    </>
  );
}

function CategoryTag({ aqi, labels }: { aqi: number; labels: readonly string[] }) {
  const index = aqiCategoryBinIndex(Math.round(aqi));
  const band = AQI_CATEGORY_BANDS[index];
  const label = labels[index];
  if (!band || !label) return null;
  return (
    <View style={[styles.categoryTag, { backgroundColor: band.bg }]}>
      <Text style={[styles.categoryTagText, { color: band.fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

function StatBlock({
  label,
  aqi,
  percentileLine,
  categoryLabels,
}: {
  label: string;
  aqi: number;
  percentileLine: string | null;
  categoryLabels: readonly string[];
}) {
  return (
    <View style={styles.statBlock}>
      <View style={styles.statLine}>
        <Text style={styles.stat}>{label}</Text>
        <CategoryTag aqi={aqi} labels={categoryLabels} />
      </View>
      {percentileLine ? <Text style={styles.percentileHint}>{percentileLine}</Text> : null}
    </View>
  );
}

type InsightModel = {
  mean: number | null;
  peak: number | null;
  meanPercentile: number | null;
  peakPercentile: number | null;
  percentileLabel: ((percentile: number) => string) | null;
  takeaway: string | null;
};

function InsightsBody({ copy, insight }: { copy: AqiGraphCopy; insight: InsightModel }) {
  const { mean, peak, meanPercentile, peakPercentile, percentileLabel, takeaway } = insight;
  return (
    <View style={styles.insightsCopy}>
      {mean != null && peak != null ? (
        <View style={styles.statStack}>
          <StatBlock
            label={copy.statMean(Math.round(mean))}
            aqi={mean}
            percentileLine={meanPercentile == null || percentileLabel == null ? null : percentileLabel(meanPercentile)}
            categoryLabels={copy.categoryTagLabels}
          />
          <StatBlock
            label={copy.statPeak(Math.round(peak))}
            aqi={peak}
            percentileLine={peakPercentile == null || percentileLabel == null ? null : percentileLabel(peakPercentile)}
            categoryLabels={copy.categoryTagLabels}
          />
        </View>
      ) : null}
      {takeaway ? <Text style={styles.takeaway}>{takeaway}</Text> : null}
    </View>
  );
}

type SelectOption = { value: string; label: string };

type AnchorFrame = { x: number; y: number; width: number; height: number };

function DropdownSelect({
  label,
  accessibilityLabel,
  open,
  options,
  selected,
  onOpen,
  onClose,
  onSelect,
}: {
  label: string;
  accessibilityLabel: string;
  open: boolean;
  options: SelectOption[];
  selected: string;
  onOpen: () => void;
  onClose: () => void;
  onSelect: (value: string) => void;
}) {
  const anchorRef = useRef<View>(null);
  const [frame, setFrame] = useState<AnchorFrame | null>(null);
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();

  const toggle = () => {
    if (open) {
      onClose();
      return;
    }
    anchorRef.current?.measureInWindow((x, y, width, height) => {
      setFrame({ x, y, width, height });
      onOpen();
    });
  };

  const menuWidth = Math.max(176, frame?.width ?? 0);
  const left = frame
    ? Math.min(windowWidth - menuWidth - 12, Math.max(12, frame.x + frame.width - menuWidth))
    : 12;
  const belowTop = frame ? frame.y + frame.height + 4 : 0;
  const spaceBelow = frame ? windowHeight - belowTop - 12 : 0;
  const spaceAbove = frame ? frame.y - 12 : 0;
  const openUp = spaceBelow < 160 && spaceAbove > spaceBelow;
  const maxHeight = Math.max(96, Math.min(280, (openUp ? spaceAbove : spaceBelow) - 4));
  const top = frame ? (openUp ? Math.max(12, frame.y - maxHeight - 4) : belowTop) : 0;

  return (
    <>
      <View ref={anchorRef} collapsable={false}>
        <Pressable
          style={[styles.selectChip, open && styles.selectChipOpen]}
          onPress={toggle}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          accessibilityState={{ expanded: open }}
        >
          <Text style={styles.selectChipText} numberOfLines={1}>
            {label}
          </Text>
          <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={14} color={educationTheme.mutedColor} />
        </Pressable>
      </View>
      <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
        <View style={styles.dropdownRoot}>
          <Pressable style={styles.dropdownBackdrop} onPress={onClose} />
          {frame ? (
            <View style={[styles.dropdown, { top, left, width: menuWidth, maxHeight }]}>
              <ScrollView bounces={false} style={{ maxHeight }}>
                {options.map((option) => {
                  const isSelected = option.value === selected;
                  return (
                    <Pressable
                      key={option.value}
                      style={[styles.dropdownItem, isSelected && styles.dropdownItemSelected]}
                      onPress={() => {
                        onSelect(option.value);
                        onClose();
                      }}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isSelected }}
                    >
                      <Text style={[styles.dropdownItemText, isSelected && styles.dropdownItemTextSelected]}>
                        {option.label}
                      </Text>
                      {isSelected ? (
                        <Ionicons name="checkmark" size={16} color={educationTheme.titleColor} />
                      ) : (
                        <View style={styles.dropdownCheckSpacer} />
                      )}
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}
        </View>
      </Modal>
    </>
  );
}

function SlidingTitle({
  index,
  label,
  rangeProgress,
}: {
  index: number;
  label: string;
  rangeProgress: SharedValue<number>;
}) {
  const anim = useAnimatedStyle(() => {
    const delta = rangeProgress.value - index;
    return {
      opacity: interpolate(delta, [-0.65, 0, 0.65], [0, 1, 0], Extrapolation.CLAMP),
      transform: [{ translateY: interpolate(delta, [-1, 0, 1], [12, 0, -12], Extrapolation.CLAMP) }],
    };
  });
  return (
    <Animated.Text style={[styles.rangeTitle, anim]} numberOfLines={1} accessible={false}>
      {label}
    </Animated.Text>
  );
}

function RailLabel({
  index,
  label,
  selected,
  rangeProgress,
  onPress,
}: {
  index: number;
  label: string;
  selected: boolean;
  rangeProgress: SharedValue<number>;
  onPress: () => void;
}) {
  const anim = useAnimatedStyle(() => ({
    opacity: interpolate(Math.abs(rangeProgress.value - index), [0, 1], [1, 0.34], Extrapolation.CLAMP),
  }));
  return (
    <Pressable
      style={styles.railItem}
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
    >
      <Animated.Text style={[styles.railLabel, anim]} numberOfLines={1}>
        {label}
      </Animated.Text>
    </Pressable>
  );
}

export function AqiGraphScreen({
  purpleAir,
  clarity,
  loading,
}: AqiGraphScreenProps) {
  const { language } = useAppLanguage();
  const copy = aqiGraphCopy[language];
  const pageRef = useRef(INITIAL_RANGE);
  const morphingRef = useRef(false);
  const rangeProgress = useSharedValue(INITIAL_RANGE);
  const morphSv = useSharedValue(1);
  const slotLeftSv = useSharedValue(0);
  const slotWidthSv = useSharedValue(1);
  const zoomInSv = useSharedValue(0);
  const segmentWidthSv = useSharedValue(0);
  const [page, setPage] = useState(INITIAL_RANGE);
  const [morph, setMorph] = useState<{ from: number; to: number } | null>(null);
  const [monthKey, setMonthKey] = useState(PAST_30_DAYS);
  const [monthViewYear, setMonthViewYear] = useState(() => pacificParts(new Date()).year);
  const [yearView, setYearView] = useState<number | typeof PAST_YEAR>(PAST_YEAR);
  const [openSelect, setOpenSelect] = useState<null | 'month' | 'monthYear' | 'chartYear'>(null);
  const [segmentWidth, setSegmentWidth] = useState(0);
  const [plotWidth, setPlotWidth] = useState(0);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyPurpleAir, setHistoryPurpleAir] = useState<PurpleAirRow[]>([]);
  const [historyClarity, setHistoryClarity] = useState<ClarityRow[]>([]);
  const [seriesLoading, setSeriesLoading] = useState(true);
  const [dailyHistory, setDailyHistory] = useState<DailyAqi[]>([]);

  useEffect(() => {
    let cancelled = false;
    setHistoryLoading(true);
    const toIso = new Date().toISOString();
    const fromIso = new Date(Date.now() - ROLLING_WEEK_DAYS * 24 * 60 * 60 * 1000).toISOString();
    void (async () => {
      const res = await fetchSensorReadingsBetweenRecordedTimes(fromIso, toIso);
      if (cancelled) return;
      const purpleAirRows = res.purpleAir ?? [];
      const clarityRows = res.clarity ?? [];
      if (!res.error || purpleAirRows.length > 0 || clarityRows.length > 0) {
        setHistoryPurpleAir(purpleAirRows);
        setHistoryClarity(clarityRows);
      }
      setHistoryLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setSeriesLoading(true);
    void (async () => {
      const res = await fetchDailySensorAqiCalendarRows();
      if (cancelled) return;
      const rows = (res.data ?? []).map((row) => ({ aqi: row.aqi, pm25: row.pm25, time: row.time }));
      setDailyHistory(buildDailyAqiList(rows));
      setSeriesLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const daySeries = useMemo<SeriesPoint[]>(() => {
    const points = buildAverageAqiTimeseries(
      [...historyPurpleAir, ...purpleAir],
      [...historyClarity, ...clarity],
    );
    return computeRollingWeekHourlyAverages(points).map((slot) => ({
      key: `h-${slot.hour}`,
      aqi: slot.sampleCount > 0 ? slot.avgAqi : null,
      pm25: null,
    }));
  }, [clarity, historyClarity, historyPurpleAir, purpleAir]);

  const availableMonthKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const day of dailyHistory) {
      const key = day.dayKey.slice(0, 7);
      if (key.length === 7) keys.add(key);
    }
    return [...keys].sort();
  }, [dailyHistory]);

  const availableYears = useMemo(() => {
    const years = new Set<number>();
    for (const key of availableMonthKeys) years.add(Number(key.slice(0, 4)));
    return [...years].filter((year) => Number.isFinite(year)).sort((a, b) => a - b);
  }, [availableMonthKeys]);

  useEffect(() => {
    if (monthKey === PAST_30_DAYS || availableMonthKeys.length === 0) return;
    const currentKey = monthKeyFromDate(new Date());
    if (availableMonthKeys.includes(monthKey) && monthKey !== currentKey) return;
    setMonthKey(PAST_30_DAYS);
  }, [availableMonthKeys, monthKey]);

  useEffect(() => {
    if (availableYears.length === 0) return;
    if (typeof yearView === 'number' && !availableYears.includes(yearView)) {
      const currentYear = pacificParts(new Date()).year;
      const completeYears = availableYears.filter((year) => year !== currentYear);
      setYearView(completeYears[completeYears.length - 1] ?? PAST_YEAR);
    }
    if (!availableYears.includes(monthViewYear)) {
      setMonthViewYear(availableYears[availableYears.length - 1] ?? monthViewYear);
    }
  }, [availableYears, monthViewYear, yearView]);

  const monthSeries = useMemo<SeriesPoint[]>(() => {
    const byDay = new Map(dailyHistory.map((day) => [day.dayKey, day]));
    const dayKeys = monthKey === PAST_30_DAYS ? trailingDayKeys(30) : enumerateDaysInMonth(monthKey);
    return dayKeys.map((dayKey) => {
      const day = byDay.get(dayKey);
      return {
        key: dayKey,
        aqi: day?.aqi ?? null,
        pm25: day?.pm25 ?? null,
      };
    });
  }, [dailyHistory, monthKey]);

  const yearSeries = useMemo<SeriesPoint[]>(() => {
    if (yearView === PAST_YEAR) return pastYearMonthSeries(dailyHistory);
    const nowParts = pacificParts(new Date());
    const lastMonth = yearView === nowParts.year ? nowParts.month - 1 : 11;
    const points: SeriesPoint[] = [];
    for (let monthIndex = 0; monthIndex <= lastMonth; monthIndex += 1) {
      const key = `${yearView}-${`${monthIndex + 1}`.padStart(2, '0')}`;
      const days = dailyHistory.filter((day) => day.dayKey.startsWith(`${key}-`));
      points.push({
        key,
        aqi: average(days.map((day) => day.aqi)),
        pm25: average(days.map((day) => day.pm25).filter((value): value is number => value != null)),
      });
    }
    return points;
  }, [dailyHistory, yearView]);

  const decadeSeries = useMemo<SeriesPoint[]>(() => {
    const byYear = new Map<number, { aqi: number[]; pm25: number[] }>();
    for (const point of PM25_MONTHLY_TREND) {
      const bucket = byYear.get(point.year) ?? { aqi: [], pm25: [] };
      bucket.aqi.push(point.avgAqi);
      bucket.pm25.push(point.avgPm25);
      byYear.set(point.year, bucket);
    }
    return [...byYear.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([year, bucket]) => ({
        key: String(year),
        aqi: average(bucket.aqi),
        pm25: average(bucket.pm25),
      }));
  }, []);

  const series = [daySeries, monthSeries, yearSeries, decadeSeries];
  const axisMax = useMemo(() => {
    const peak = Math.max(
      0,
      ...series.flatMap((bars) => bars.map((bar) => bar.aqi ?? 0)),
    );
    return aqiCategoryAxisMax(Math.max(50, peak));
  }, [series]);

  const gridValues = useMemo(
    () =>
      [
        0,
        ...AQI_CATEGORY_BANDS.map((band) => band.indexHi).filter(
          (hi): hi is number => hi != null && hi > 0 && hi <= axisMax,
        ),
      ],
    [axisMax],
  );

  const selectedMonth = parseMonthKey(monthKey);
  const rangeTitles = [copy.rangeDay, copy.rangeMonth, copy.rangeYear, copy.rangeDecade];
  const rangeNotes = [
    copy.rollingSectionSub,
    monthKey === PAST_30_DAYS
      ? copy.past30Blurb
      : copy.previousMonthBlurb(
          selectedMonth ? (copy.monthLabels[selectedMonth.monthIndex] ?? '') : '',
          selectedMonth?.year ?? monthViewYear,
        ),
    yearView === PAST_YEAR ? copy.pastYearBlurb : copy.yearlySectionSub(yearView),
    copy.pm25TrendSectionSub,
  ];

  const peerStats = useMemo(() => {
    const currentMonthKey = monthKeyFromDate(new Date());
    const completeDays = dailyHistory.filter((day) => !day.dayKey.startsWith(currentMonthKey));
    const months = groupStats(completeDays, (dayKey) => dayKey.slice(0, 7));
    const years = groupStats(dailyHistory, (dayKey) => dayKey.slice(0, 4));
    return {
      days: dailyHistory.map((day) => day.aqi),
      monthMeans: months.means,
      monthPeaks: months.peaks,
      yearMeans: years.means,
      yearPeaks: years.peaks,
    };
  }, [dailyHistory]);

  const xLabels = useMemo<AxisLabel[][]>(() => {
    const day: AxisLabel[] = [0, 6, 12, 18].map((hour) => ({
      key: `h-${hour}`,
      position: linePosition(hour, 24),
      text: formatHourLabel(hour, language),
    }));
    const monthLast = monthSeries.length - 1;
    const rolling = monthKey === PAST_30_DAYS;
    const month: AxisLabel[] = monthSeries.flatMap((point, index) => {
      const dayNumber = index + 1;
      const isLast = index === monthLast;
      const onStep = rolling ? index % 5 === 0 : dayNumber === 1 || dayNumber % 5 === 0;
      const crowdedByLast = !isLast && monthLast >= 4 && monthLast - index <= 2 && (monthLast + 1) % 5 !== 0;
      if (crowdedByLast) return [];
      if (!onStep && !isLast) return [];
      const text = rolling
        ? `${Number(point.key.slice(5, 7))}/${Number(point.key.slice(8, 10))}`
        : String(dayNumber);
      return [{ key: point.key, position: linePosition(index, monthSeries.length), text, wide: rolling }];
    });
    const yearLast = yearSeries.length - 1;
    const year: AxisLabel[] =
      yearView === PAST_YEAR
        ? pastYearAxisLabels(yearSeries, copy.monthLabels)
        : yearSeries.flatMap((point, index) => {
            const crowdedByLast = index !== yearLast && yearLast >= 3 && yearLast % 2 !== 0 && index === yearLast - 1;
            if (crowdedByLast) return [];
            if (index % 2 !== 0 && index !== yearLast) return [];
            return [
              {
                key: point.key,
                position: linePosition(index, yearSeries.length),
                text: copy.monthLabels[Number(point.key.slice(5, 7)) - 1] ?? point.key,
              },
            ];
          });
    const decade: AxisLabel[] = decadeSeries.map((point, index) => ({
      key: point.key,
      position: linePosition(index, decadeSeries.length),
      text: point.key.slice(2),
    }));
    return [day, month, year, decade];
  }, [copy.monthLabels, decadeSeries, language, monthKey, monthSeries, yearSeries, yearView]);

  const foundMonth = yearSeries.findIndex((point) => point.key === monthKey);
  const monthIndexOnYear = foundMonth >= 0 ? foundMonth : Math.max(0, yearSeries.length - 1);
  const seriesCountsRef = useRef([daySeries.length, monthSeries.length, yearSeries.length, decadeSeries.length]);
  seriesCountsRef.current = [daySeries.length, monthSeries.length, yearSeries.length, decadeSeries.length];
  const monthIndexRef = useRef(monthIndexOnYear);
  monthIndexRef.current = monthIndexOnYear;

  const insights = useMemo(() => {
    const ranges = [daySeries, monthSeries, yearSeries, decadeSeries];
    const daySlots = daySeries
      .map((point) => ({ hour: Number(point.key.slice(2)), aqi: point.aqi ?? Number.NaN }))
      .filter((slot) => Number.isFinite(slot.hour) && Number.isFinite(slot.aqi));
    const samples = [
      { means: peerStats.days, peaks: peerStats.days },
      { means: peerStats.monthMeans, peaks: peerStats.monthPeaks },
      { means: peerStats.yearMeans, peaks: peerStats.yearPeaks },
      { means: [] as number[], peaks: [] as number[] },
    ];
    const percentileLabels = [
      copy.percentileCleanestDay,
      copy.percentileCleanestMonth,
      copy.percentileCleanestYear,
      null,
    ];
    const currentYear = pacificParts(new Date()).year;
    return ranges.map((points, index) => {
      const values = points.map((point) => point.aqi).filter((value): value is number => value != null);
      const mean = average(values);
      const peak = values.length === 0 ? null : Math.max(...values);
      const sample = samples[index] ?? { means: [], peaks: [] };
      let takeaway: string | null = null;
      if (index === 0) {
        takeaway = dayTakeaway(daySlots, copy, language);
      } else if (index === 1 && mean != null) {
        const similarTarget = monthKey === PAST_30_DAYS ? monthKeyFromDate(new Date()) : monthKey;
        const similarKey = mostSimilarMonthKey(similarTarget, mean, dailyHistory);
        const similar = similarKey ? parseMonthKey(similarKey) : null;
        const similarName = similar ? copy.monthNames[similar.monthIndex] : null;
        if (similar && similarName) {
          takeaway =
            monthKey === PAST_30_DAYS
              ? copy.past30MostSimilar(similarName, similar.year)
              : copy.monthMostSimilar(similarName, similar.year);
        }
      } else if (index === 2 && values.length > 0) {
        const insightYear = yearView === PAST_YEAR ? currentYear : yearView;
        takeaway = yearSeasonTakeaway(points, insightYear, copy, currentYear);
      } else if (index === 3 && values.length > 0) {
        takeaway = copy.decadeLevel;
      }
      return {
        mean,
        peak,
        meanPercentile: mean == null ? null : sameOrBetterPercent(mean, sample.means),
        peakPercentile: peak == null ? null : sameOrBetterPercent(peak, sample.peaks),
        percentileLabel: percentileLabels[index] ?? null,
        takeaway,
      };
    });
  }, [copy, dailyHistory, daySeries, decadeSeries, language, monthKey, monthSeries, peerStats, yearSeries, yearView]);

  const activeInsight = insights[page];
  const activeValues = (series[page] ?? []).map((point) => point.aqi);
  const activeHasData = activeValues.some((value) => value != null);

  const rangeLoading = page === 0 ? historyLoading || loading : page === 1 || page === 2 ? seriesLoading : false;

  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: rangeProgress.value * segmentWidthSv.value }],
  }));

  const clearMorph = useCallback(() => {
    setMorph(null);
    morphingRef.current = false;
  }, []);

  const goTo = useCallback(
    (index: number) => {
      const next = clampIndex(index);
      const from = pageRef.current;
      if (next === from || morphingRef.current) return;
      const slot = nestSlot(from, next, seriesCountsRef.current, monthIndexRef.current);
      slotLeftSv.value = slot.left;
      slotWidthSv.value = slot.width;
      zoomInSv.value = next < from ? 1 : 0;
      morphSv.value = 0;
      morphingRef.current = true;
      pageRef.current = next;
      setPage(next);
      setMorph({ from, to: next });
    },
    [morphSv, slotLeftSv, slotWidthSv, zoomInSv],
  );

  useEffect(() => {
    if (!morph) return;
    let cancelled = false;
    const to = morph.to;
    morphSv.value = withTiming(1, { duration: MORPH_MS, easing: MORPH_EASING }, (finished) => {
      if (finished && !cancelled) runOnJS(clearMorph)();
    });
    rangeProgress.value = withTiming(to, { duration: MORPH_MS, easing: MORPH_EASING });
    return () => {
      cancelled = true;
    };
  }, [clearMorph, morph, morphSv, rangeProgress]);

  const stepRange = useCallback(
    (direction: number) => {
      goTo(pageRef.current + direction);
    },
    [goTo],
  );

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-14, 14])
        .failOffsetY([-18, 18])
        .onEnd((event) => {
          const goNext = event.translationX <= -36 || event.velocityX <= -650;
          const goBack = event.translationX >= 36 || event.velocityX >= 650;
          if (!goNext && !goBack) return;
          runOnJS(stepRange)(goNext ? 1 : -1);
        }),
    [stepRange],
  );

  const onPlotLayout = useCallback((event: LayoutChangeEvent) => {
    const next = event.nativeEvent.layout.width;
    if (next > 0) setPlotWidth((current) => (Math.abs(current - next) < 0.5 ? current : next));
  }, []);

  const onRailLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const next = event.nativeEvent.layout.width / RANGE_COUNT;
      if (!(next > 0)) return;
      segmentWidthSv.value = next;
      setSegmentWidth((current) => (Math.abs(current - next) < 0.5 ? current : next));
    },
    [segmentWidthSv],
  );

  const chooseMonthYear = useCallback(
    (year: number) => {
      setMonthViewYear(year);
      setMonthKey((current) => {
        const now = new Date();
        const currentKey = monthKeyFromDate(now);
        if (current === PAST_30_DAYS && year === pacificParts(now).year) return PAST_30_DAYS;
        const months = completeMonthKeys(availableMonthKeys, year, currentKey);
        if (months.length === 0) return year === pacificParts(now).year ? PAST_30_DAYS : current;
        const parsed = parseMonthKey(current);
        const sameMonth = parsed ? `${year}-${String(parsed.monthIndex + 1).padStart(2, '0')}` : null;
        if (sameMonth && months.includes(sameMonth)) return sameMonth;
        return months[months.length - 1] ?? current;
      });
    },
    [availableMonthKeys],
  );

  const currentMonthKey = monthKeyFromDate(new Date());
  const monthMenuOptions: SelectOption[] = [
    { value: PAST_30_DAYS, label: copy.past30Days },
    ...completeMonthKeys(availableMonthKeys, monthViewYear, currentMonthKey)
      .reverse()
      .map((key) => {
      const parsed = parseMonthKey(key);
      return { value: key, label: parsed ? (copy.monthNames[parsed.monthIndex] ?? key) : key };
    }),
  ];
  const yearMenuOptions: SelectOption[] = [...availableYears]
    .reverse()
    .map((year) => ({ value: String(year), label: String(year) }));
  const currentYear = pacificParts(new Date()).year;
  const chartYearOptions: SelectOption[] = [
    { value: PAST_YEAR, label: copy.pastYear },
    ...availableYears
      .filter((year) => year !== currentYear)
      .reverse()
      .map((year) => ({ value: String(year), label: String(year) })),
  ];
  const yearChipLabel = yearView === PAST_YEAR ? copy.pastYear : String(yearView);
  const monthChipLabel =
    monthKey === PAST_30_DAYS
      ? copy.past30Days
      : selectedMonth
        ? (copy.monthLabels[selectedMonth.monthIndex] ?? monthKey)
        : monthKey;
  const selectMonthOption = (value: string) => {
    setMonthKey(value);
    if (value === PAST_30_DAYS) {
      setMonthViewYear(pacificParts(new Date()).year);
      return;
    }
    const parsed = parseMonthKey(value);
    if (parsed) setMonthViewYear(parsed.year);
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Pressable
            onPress={() => goTo(pageRef.current - 1)}
            hitSlop={10}
            style={styles.chevronBtn}
            accessibilityRole="button"
            accessibilityLabel={copy.previousRange}
          >
            <Ionicons name="chevron-back" size={20} color={page === 0 ? '#cbd5e1' : educationTheme.titleColor} />
          </Pressable>
          <View
            style={styles.titleViewport}
            accessibilityRole="header"
            accessibilityLabel={`${rangeTitles[page]}. ${rangeNotes[page]}`}
          >
            {rangeTitles.map((label, index) => (
              <SlidingTitle key={label} index={index} label={label} rangeProgress={rangeProgress} />
            ))}
          </View>
          <Pressable
            onPress={() => goTo(pageRef.current + 1)}
            hitSlop={10}
            style={styles.chevronBtn}
            accessibilityRole="button"
            accessibilityLabel={copy.nextRange}
          >
            <Ionicons
              name="chevron-forward"
              size={20}
              color={page === RANGE_COUNT - 1 ? '#cbd5e1' : educationTheme.titleColor}
            />
          </Pressable>
        </View>
        <View style={styles.railBlock}>
          <View style={styles.rail} onLayout={onRailLayout} accessibilityRole="tablist">
            {rangeTitles.map((label, index) => (
              <RailLabel
                key={label}
                index={index}
                label={label}
                selected={page === index}
                rangeProgress={rangeProgress}
                onPress={() => goTo(index)}
              />
            ))}
          </View>
          <View style={styles.railTrack} pointerEvents="none">
            {segmentWidth > 0 ? (
              <Animated.View style={[styles.railIndicator, { width: segmentWidth }, indicatorStyle]} />
            ) : null}
          </View>
        </View>
      </View>

      <View style={styles.blurbSlot}>
        {morph ? (
          <>
            <Crossfade progress={morphSv} incoming={false} fadeOutEnd={0.4} fadeInStart={0.45}>
              <Text style={styles.blurb} numberOfLines={2}>
                {rangeNotes[morph.from]}
              </Text>
            </Crossfade>
            <Crossfade progress={morphSv} incoming fadeOutEnd={0.4} fadeInStart={0.45}>
              <Text style={styles.blurb} numberOfLines={2}>
                {rangeNotes[page]}
              </Text>
            </Crossfade>
          </>
        ) : (
          <Text style={styles.blurb} numberOfLines={2}>
            {rangeNotes[page]}
          </Text>
        )}
      </View>

      <GestureDetector gesture={pan}>
        <View>
          <View style={styles.chartBox}>
            {rangeLoading ? (
              <View style={styles.loadingRow}>
                <ActivityIndicator size="small" color={educationTheme.mutedColor} />
                <Text style={styles.loadingText}>
                  {page === 0 ? copy.loadingSensorHistory : copy.loadingDailyPm25}
                </Text>
              </View>
            ) : !activeHasData ? (
              <Text style={styles.emptyText}>
                {page === 0
                  ? copy.noRollingAverages
                  : page === 2
                    ? copy.noDailyPm25
                    : page === 3
                      ? copy.noDecadeAverages
                      : copy.noDailyAveragesMonth}
              </Text>
            ) : (
              <View style={styles.chartBlock}>
                <View style={styles.plotRow}>
                  <View style={styles.yAxis}>
                    {gridValues.map((value) => (
                      <Text key={value} style={[styles.yLabel, { top: plotY(value, axisMax) - 7 }]}>
                        {value}
                      </Text>
                    ))}
                  </View>
                  <View style={styles.plotClip} onLayout={onPlotLayout}>
                    {morph && plotWidth > 0 ? (
                      <>
                        <MorphPlot
                          values={(series[morph.from] ?? []).map((point) => point.aqi)}
                          axisMax={axisMax}
                          width={plotWidth}
                          morphSv={morphSv}
                          slotLeftSv={slotLeftSv}
                          slotWidthSv={slotWidthSv}
                          zoomInSv={zoomInSv}
                          incoming={false}
                        />
                        <MorphPlot
                          values={activeValues}
                          axisMax={axisMax}
                          width={plotWidth}
                          morphSv={morphSv}
                          slotLeftSv={slotLeftSv}
                          slotWidthSv={slotWidthSv}
                          zoomInSv={zoomInSv}
                          incoming
                        />
                      </>
                    ) : (
                      <AqiBandLine values={activeValues} axisMax={axisMax} width={plotWidth || undefined} />
                    )}
                  </View>
                </View>
                <View style={styles.xLabels}>
                  {morph ? (
                    <>
                      <Crossfade progress={morphSv} incoming={false} fadeOutEnd={0.32} fadeInStart={0.4}>
                        <XLabels labels={xLabels[morph.from] ?? []} />
                      </Crossfade>
                      <Crossfade progress={morphSv} incoming fadeOutEnd={0.32} fadeInStart={0.4}>
                        <XLabels labels={xLabels[page] ?? []} />
                      </Crossfade>
                    </>
                  ) : (
                    <XLabels labels={xLabels[page] ?? []} />
                  )}
                </View>
              </View>
            )}
          </View>

          <View style={styles.insights}>
            <View style={styles.insightsHeader}>
              <Text style={styles.insightsLabel}>{copy.insightsTitle}</Text>
              {page === 1 ? (
                <View style={styles.insightsSelects}>
                  <DropdownSelect
                    label={monthChipLabel}
                    accessibilityLabel={`${copy.selectMonth}, ${monthChipLabel}`}
                    open={openSelect === 'month'}
                    options={monthMenuOptions}
                    selected={monthKey}
                    onOpen={() => setOpenSelect('month')}
                    onClose={() => setOpenSelect(null)}
                    onSelect={selectMonthOption}
                  />
                  {yearMenuOptions.length > 0 ? (
                    <DropdownSelect
                      label={String(monthViewYear)}
                      accessibilityLabel={`${copy.selectYear}, ${monthViewYear}`}
                      open={openSelect === 'monthYear'}
                      options={yearMenuOptions}
                      selected={String(monthViewYear)}
                      onOpen={() => setOpenSelect('monthYear')}
                      onClose={() => setOpenSelect(null)}
                      onSelect={(value) => chooseMonthYear(Number(value))}
                    />
                  ) : null}
                </View>
              ) : page === 2 ? (
                <DropdownSelect
                  label={yearChipLabel}
                  accessibilityLabel={`${copy.selectYear}, ${yearChipLabel}`}
                  open={openSelect === 'chartYear'}
                  options={chartYearOptions}
                  selected={yearView === PAST_YEAR ? PAST_YEAR : String(yearView)}
                  onOpen={() => setOpenSelect('chartYear')}
                  onClose={() => setOpenSelect(null)}
                  onSelect={(value) => setYearView(value === PAST_YEAR ? PAST_YEAR : Number(value))}
                />
              ) : null}
            </View>
            <View style={styles.insightsBody}>
              {morph && insights[morph.from] && activeInsight ? (
                <>
                  <Crossfade progress={morphSv} incoming={false} fadeOutEnd={0.38} fadeInStart={0.42}>
                    <InsightsBody copy={copy} insight={insights[morph.from]} />
                  </Crossfade>
                  <Crossfade progress={morphSv} incoming fadeOutEnd={0.38} fadeInStart={0.42}>
                    <InsightsBody copy={copy} insight={activeInsight} />
                  </Crossfade>
                </>
              ) : activeInsight ? (
                <InsightsBody copy={copy} insight={activeInsight} />
              ) : null}
            </View>
          </View>
        </View>
      </GestureDetector>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: educationTheme.screenBackground,
  },
  header: {
    paddingTop: GLOBAL_LANGUAGE_SWITCH_CLEARANCE,
    paddingHorizontal: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
  },
  chevronBtn: {
    width: 40,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleViewport: {
    flex: 1,
    height: 48,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  rangeTitle: {
    position: 'absolute',
    left: 0,
    right: 0,
    textAlign: 'center',
    fontSize: 34,
    lineHeight: 40,
    fontWeight: '600',
    letterSpacing: -0.7,
    color: educationTheme.titleColor,
  },
  railBlock: {
    marginTop: 4,
    marginHorizontal: 16,
  },
  rail: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  railItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    minWidth: 0,
  },
  railLabel: {
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '600',
    color: educationTheme.titleColor,
    textAlign: 'center',
  },
  railTrack: {
    height: 2,
    backgroundColor: '#e2e8f0',
    overflow: 'hidden',
  },
  railIndicator: {
    position: 'absolute',
    left: 0,
    top: 0,
    height: 2,
    backgroundColor: educationTheme.titleColor,
  },
  blurbSlot: {
    marginTop: 12,
    marginHorizontal: 22,
    height: 44,
    position: 'relative',
  },
  blurb: {
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '400',
    color: educationTheme.bodyColor,
  },
  chartBox: {
    marginTop: 8,
    paddingHorizontal: 16,
    height: PLOT_HEIGHT + 22,
    justifyContent: 'center',
  },
  chartBlock: {
    gap: 6,
  },
  plotRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    height: PLOT_HEIGHT,
  },
  yAxis: {
    width: Y_AXIS_WIDTH,
    height: PLOT_HEIGHT,
    position: 'relative',
  },
  yLabel: {
    position: 'absolute',
    right: 6,
    width: Y_AXIS_WIDTH - 6,
    textAlign: 'right',
    fontSize: 10,
    lineHeight: 14,
    fontWeight: '500',
    color: educationTheme.mutedColor,
    fontVariant: ['tabular-nums'],
  },
  plotClip: {
    flex: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  plotLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    height: PLOT_HEIGHT,
  },
  plot: {
    height: PLOT_HEIGHT,
    position: 'relative',
  },
  crossfade: {
    ...StyleSheet.absoluteFillObject,
  },
  xLabels: {
    marginLeft: Y_AXIS_WIDTH,
    position: 'relative',
    height: 16,
  },
  xLabel: {
    position: 'absolute',
    top: 0,
    width: 32,
    marginLeft: -16,
    textAlign: 'center',
    fontSize: 10,
    lineHeight: 14,
    fontWeight: '500',
    color: educationTheme.mutedColor,
  },
  xLabelWide: {
    width: 44,
    marginLeft: -22,
  },
  xLabelStart: {
    left: 0,
    marginLeft: 0,
    textAlign: 'left',
  },
  xLabelEnd: {
    right: 0,
    marginLeft: 0,
    width: 36,
    textAlign: 'right',
  },
  xLabelEndWide: {
    width: 44,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 24,
  },
  loadingText: {
    fontSize: 13,
    color: educationTheme.mutedColor,
    fontWeight: '500',
  },
  emptyText: {
    textAlign: 'center',
    fontSize: 14,
    lineHeight: 20,
    color: educationTheme.mutedColor,
    fontWeight: '500',
    paddingHorizontal: 24,
  },
  insights: {
    paddingHorizontal: 22,
    paddingTop: 14,
    gap: 8,
  },
  insightsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  insightsLabel: {
    flexShrink: 1,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: educationTheme.mutedColor,
  },
  insightsSelects: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  selectChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingLeft: 8,
    paddingRight: 5,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: educationTheme.cardBorderColor,
  },
  selectChipOpen: {
    borderColor: educationTheme.titleColor,
  },
  selectChipText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    color: educationTheme.titleColor,
    fontVariant: ['tabular-nums'],
  },
  insightsBody: {
    minHeight: 156,
    position: 'relative',
  },
  insightsCopy: {
    gap: 12,
  },
  statStack: {
    gap: 12,
  },
  statBlock: {
    gap: 2,
  },
  statLine: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  stat: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '600',
    color: educationTheme.titleColor,
    fontVariant: ['tabular-nums'],
  },
  categoryTag: {
    borderRadius: 5,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(15, 23, 42, 0.18)',
  },
  categoryTagText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
  },
  percentileHint: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    color: educationTheme.mutedColor,
  },
  takeaway: {
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '500',
    color: educationTheme.titleColor,
  },
  dropdownRoot: {
    flex: 1,
  },
  dropdownBackdrop: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 1,
  },
  dropdown: {
    position: 'absolute',
    zIndex: 2,
    backgroundColor: educationTheme.cardBackground,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: educationTheme.cardBorderColor,
    overflow: 'hidden',
    ...educationTheme.shadow,
  },
  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 10,
  },
  dropdownItemSelected: {
    backgroundColor: educationTheme.innerSurface,
  },
  dropdownItemText: {
    flexShrink: 1,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '500',
    color: educationTheme.titleColor,
  },
  dropdownItemTextSelected: {
    fontWeight: '700',
  },
  dropdownCheckSpacer: {
    width: 16,
  },
});
