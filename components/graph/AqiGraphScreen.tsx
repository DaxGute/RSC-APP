/**
 * Graph tab screen: scrollable analytics dashboard for SSF air quality.
 * Mounted from App.tsx as the middle bottom-tab pane; receives live timeline data
 * from useSsfAirQuality via props (purpleAir, clarity, timelineTimesAsc, timelineIndex, liveAverageAqi).
 *
 * Sections:
 *  1. Rolling 7-day hourly AQI bars (per-timestamp sensor average, then hourly slot average across 7 days)
 *  2. AQI-colored calendar (AqiColoredCalendar) with per-month category breakdown
 *  3. Yearly PM2.5 by month chart (current year vs prior-year proxy months)
 *  4. SSF trends intro + monthly EPA AQI line (2016–2025) + industry-activity impact coefficients
 */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, LayoutChangeEvent, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Line, Polyline, Rect } from 'react-native-svg';

import { dailyAqiMapFromDaySummaries, type DaySummary } from '../../lib/graph/aqiCalendarData';
import {
  buildAverageAqiTimeseries,
  computeRollingWeekHourlyAverages,
  enumerateDaysInMonth,
  monthKeyFromDate,
  ROLLING_WEEK_DAYS,
  countDaysByCategory,
} from '../../lib/graph/aqiHourlyAggregation';
import type { ClarityRow, PurpleAirRow } from '../../lib/shell/supabase';
import { AQI_CATEGORY_BANDS, aqiCategory, pm25ToAqi } from '../../lib/shell/airQualityBreakpoints';
import { fetchDailySensorAqiCalendarRows, fetchSensorReadingsBetweenRecordedTimes } from '../../lib/shell/fetchAirQuality';
import {
  buildDailyPm25Map,
  buildYearlyPm25ByMonthChart,
  filterDailyPm25RowsForYear,
} from '../../lib/graph/yearlyPm25ByMonth';
import {
  INDUSTRY_IMPACT_BAR_COLOR,
  INDUSTRY_IMPACT_BARS,
  PM25_MONTHLY_TREND,
  PM25_TREND_LINE_COLOR,
  AQI_TREND_PEAK,
} from '../../lib/graph/ssfTrendsData';
import { useAppLanguage } from '../../contexts/LanguageProvider';
import { aqiGraphCopy } from '../../lib/graph/aqiGraphContent';
import { educationTheme } from '../../lib/education/educationContent';
import { AqiColoredCalendar } from './AqiColoredCalendar';

type AqiGraphScreenProps = {
  purpleAir: PurpleAirRow[];
  clarity: ClarityRow[];
  timelineTimesAsc: string[];
  timelineIndex: number;
  liveAverageAqi: number | null;
  loading: boolean;
};

const CHART_HEIGHT = 100;
const INDUSTRY_CHART_HEIGHT = 140;
const PM25_TREND_CHART_HEIGHT = 140;
const PM25_TREND_Y_AXIS_WIDTH = 52;
const PM25_TREND_TOP_PAD = 6;
const PM25_TREND_BOTTOM_PAD = 2;
const ROLLING_HOUR_LABEL_HOURS = [0, 6, 12, 18];

const INDUSTRY_IMPACT_PEAK = Math.max(...INDUSTRY_IMPACT_BARS.map((bar) => bar.impact));

const PM25_TREND_YEAR_LABELS = (() => {
  const years: { year: number; index: number }[] = [];
  for (let i = 0; i < PM25_MONTHLY_TREND.length; i++) {
    const point = PM25_MONTHLY_TREND[i];
    if (point.month === 1) years.push({ year: point.year, index: i });
  }
  return years;
})();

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

const AQI_TREND_AXIS_MAX = aqiCategoryAxisMax(AQI_TREND_PEAK);

/** Horizontal gridlines at category boundaries within the plot range. */
const AQI_TREND_GRID_VALUES = [
  0,
  ...AQI_CATEGORY_BANDS.map((b) => b.indexHi).filter(
    (hi): hi is number => hi != null && hi > 0 && hi <= AQI_TREND_AXIS_MAX,
  ),
];

/** Category midpoint ticks for Y-axis labels (bands that intersect the plot). */
const AQI_TREND_CATEGORY_TICKS = AQI_CATEGORY_BANDS.flatMap((band, index) => {
  if (band.indexLo >= AQI_TREND_AXIS_MAX) return [];
  const hi = Math.min(band.indexHi ?? AQI_TREND_AXIS_MAX, AQI_TREND_AXIS_MAX);
  if (hi <= band.indexLo) return [];
  return [{ index, value: (band.indexLo + hi) / 2, color: band.bg }];
});

/** Soft filled category bands behind the trend line. */
const AQI_TREND_BG_BANDS = AQI_CATEGORY_BANDS.flatMap((band) => {
  if (band.indexLo >= AQI_TREND_AXIS_MAX) return [];
  const lo = band.indexLo;
  const hi = Math.min(band.indexHi ?? AQI_TREND_AXIS_MAX, AQI_TREND_AXIS_MAX);
  if (hi <= lo) return [];
  return [{ lo, hi, color: band.bg }];
});

function aqiTrendValueToY(value: number, height: number, axisMax: number): number {
  const plotHeight = height - PM25_TREND_TOP_PAD - PM25_TREND_BOTTOM_PAD;
  const scale = Math.max(1, axisMax);
  return PM25_TREND_TOP_PAD + (plotHeight - (value / scale) * plotHeight);
}

function buildAqiTrendPolylinePoints(width: number, height: number, axisMax: number): string {
  if (width <= 0 || PM25_MONTHLY_TREND.length === 0) return '';
  const n = PM25_MONTHLY_TREND.length;
  return PM25_MONTHLY_TREND.map((point, index) => {
    const x = n === 1 ? width / 2 : (index / (n - 1)) * width;
    const y = aqiTrendValueToY(point.avgAqi, height, axisMax);
    return `${x.toFixed(2)},${y.toFixed(2)}`;
  }).join(' ');
}

function formatIndustryImpact(value: number): string {
  return value.toFixed(4);
}

function formatRollingHourLabel(hour: number): string {
  if (hour === 0) return '12a';
  if (hour === 12) return '12p';
  if (hour < 12) return `${hour}a`;
  return `${hour - 12}p`;
}

function scaleBarHeight(value: number, peak: number, chartHeight = CHART_HEIGHT): number {
  const scale = Math.max(1, peak);
  return Math.max(4, (value / scale) * chartHeight);
}

/** Like `scaleBarHeight`, but allows peaks below 1 (e.g. industry impact coefficients). */
function scaleProportionalBarHeight(value: number, peak: number, chartHeight: number): number {
  if (!(peak > 0) || !Number.isFinite(peak)) return 4;
  return Math.max(4, (value / peak) * chartHeight);
}

function useChartWidth(): [number, (e: LayoutChangeEvent) => void] {
  const [width, setWidth] = useState(0);
  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (Number.isFinite(w) && w > 0) setWidth(w);
  }, []);
  return [width, onLayout];
}

type GraphSectionProps = {
  sectionLabel: string;
  title: string;
  subtitle: string;
  children: ReactNode;
};

function GraphSection({ sectionLabel, title, subtitle, children }: GraphSectionProps) {
  return (
    <View style={styles.sectionCard}>
      <Text style={styles.sectionLabel}>{sectionLabel}</Text>
      <Text style={styles.sectionTitle}>{title}</Text>
      <Text style={styles.sectionSubtitle}>{subtitle}</Text>
      <View style={styles.sectionBody}>{children}</View>
    </View>
  );
}

export function AqiGraphScreen({
  purpleAir,
  clarity,
  timelineTimesAsc,
  timelineIndex,
  liveAverageAqi,
  loading,
}: AqiGraphScreenProps) {
  const { language } = useAppLanguage();
  const copy = aqiGraphCopy[language];
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyPurpleAir, setHistoryPurpleAir] = useState<PurpleAirRow[]>([]);
  const [historyClarity, setHistoryClarity] = useState<ClarityRow[]>([]);
  const [yearlyPm25Loading, setYearlyPm25Loading] = useState(true);
  const [yearlyPm25DailyCurrentYear, setYearlyPm25DailyCurrentYear] = useState<Map<string, number>>(new Map());
  const [yearlyPm25DailyPriorYear, setYearlyPm25DailyPriorYear] = useState<Map<string, number>>(new Map());
  const [visibleMonthKey, setVisibleMonthKey] = useState(() => monthKeyFromDate(new Date()));
  const [calendarMonthSummaries, setCalendarMonthSummaries] = useState<Map<string, DaySummary>>(new Map());
  const [rollingHourChartWidth, onRollingHourChartLayout] = useChartWidth();
  const [yearlyPm25ChartWidth, onYearlyPm25ChartLayout] = useChartWidth();
  const [pm25TrendChartWidth, onPm25TrendChartLayout] = useChartWidth();

  useEffect(() => {
    let cancelled = false;
    setHistoryLoading(true);
    const toIso = new Date().toISOString();
    const fromIso = new Date(Date.now() - ROLLING_WEEK_DAYS * 24 * 60 * 60 * 1000).toISOString();
    void (async () => {
      const res = await fetchSensorReadingsBetweenRecordedTimes(fromIso, toIso);
      if (cancelled) return;
      if (!res.error) {
        setHistoryPurpleAir(res.purpleAir ?? []);
        setHistoryClarity(res.clarity ?? []);
      }
      setHistoryLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setYearlyPm25Loading(true);
    void (async () => {
      const res = await fetchDailySensorAqiCalendarRows();
      if (cancelled) return;
      const rows = (res.data ?? []).map((row) => ({ pm25: row.pm25, time: row.time }));
      const year = new Date().getFullYear();
      setYearlyPm25DailyCurrentYear(buildDailyPm25Map(filterDailyPm25RowsForYear(rows, year)));
      setYearlyPm25DailyPriorYear(buildDailyPm25Map(filterDailyPm25RowsForYear(rows, year - 1)));
      setYearlyPm25Loading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const hourlyAqiPoints = useMemo(
    () =>
      buildAverageAqiTimeseries(
        [...historyPurpleAir, ...purpleAir],
        [...historyClarity, ...clarity],
      ),
    [clarity, historyClarity, historyPurpleAir, purpleAir],
  );

  const rollingWeekHourly = useMemo(
    () => computeRollingWeekHourlyAverages(hourlyAqiPoints),
    [hourlyAqiPoints],
  );

  const rollingWeekHasData = rollingWeekHourly.some((slot) => slot.sampleCount > 0);

  const rollingWeekPeakAvg = useMemo(() => {
    const withData = rollingWeekHourly.filter((slot) => slot.sampleCount > 0);
    if (withData.length === 0) return null;
    return Math.max(...withData.map((slot) => slot.avgAqi));
  }, [rollingWeekHourly]);

  const rollingWeekChartPeakAqi = rollingWeekPeakAvg == null ? 1 : Math.max(1, rollingWeekPeakAvg);

  const rollingWeekPeakLineBottom =
    rollingWeekPeakAvg == null
      ? null
      : scaleBarHeight(rollingWeekPeakAvg, rollingWeekChartPeakAqi);

  const monthDayKeys = useMemo(() => enumerateDaysInMonth(visibleMonthKey), [visibleMonthKey]);
  const monthCategoryCounts = useMemo(() => {
    const dailyByDay = dailyAqiMapFromDaySummaries(calendarMonthSummaries);
    return countDaysByCategory(dailyByDay, monthDayKeys);
  }, [calendarMonthSummaries, monthDayKeys]);
  const monthCategoryTotal = monthCategoryCounts.reduce((a, b) => a + b, 0);

  const handleVisibleMonthChange = useCallback((monthKey: string) => {
    setVisibleMonthKey(monthKey);
    setCalendarMonthSummaries(new Map());
  }, []);

  const handleMonthDaySummariesChange = useCallback((monthKey: string, summaries: Map<string, DaySummary>) => {
    setVisibleMonthKey(monthKey);
    setCalendarMonthSummaries(summaries);
  }, []);

  const yearlyPm25Chart = useMemo(
    () => buildYearlyPm25ByMonthChart(yearlyPm25DailyCurrentYear, yearlyPm25DailyPriorYear),
    [yearlyPm25DailyCurrentYear, yearlyPm25DailyPriorYear],
  );

  const yearlyPm25HasData = yearlyPm25Chart.bars.some((bar) => bar.avgPm25 != null);

  const yearlyPm25ChartPeak = useMemo(() => {
    const values = yearlyPm25Chart.bars
      .map((bar) => bar.avgPm25)
      .filter((v): v is number => v != null && Number.isFinite(v));
    return values.length === 0 ? 1 : Math.max(1, ...values);
  }, [yearlyPm25Chart.bars]);

  const yearlyPm25ShowPriorYearDivider =
    yearlyPm25Chart.priorYearStartsAtIndex != null && new Date().getMonth() !== 11;

  const yearlyPm25PriorYearDividerX =
    !yearlyPm25ShowPriorYearDivider ||
    yearlyPm25Chart.priorYearStartsAtIndex == null ||
    yearlyPm25ChartWidth <= 0
      ? null
      : (yearlyPm25Chart.priorYearStartsAtIndex / yearlyPm25Chart.bars.length) * yearlyPm25ChartWidth;

  const currentYear = new Date().getFullYear();

  const pm25TrendPolylinePoints = useMemo(
    () => buildAqiTrendPolylinePoints(pm25TrendChartWidth, PM25_TREND_CHART_HEIGHT, AQI_TREND_AXIS_MAX),
    [pm25TrendChartWidth],
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        style={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.heroCard}>
          <View style={styles.titleRow}>
            <View style={styles.titleIconWrap}>
              <Ionicons name="bar-chart" size={22} color={educationTheme.accentColor} />
            </View>
            <Text style={styles.pageTitle}>{copy.title}</Text>
          </View>
          <Text style={styles.pageSubtitle}>{copy.pageSubtitle}</Text>
        </View>

        <GraphSection
          sectionLabel={copy.rollingSectionLabel}
          title={copy.rollingSectionTitle}
          subtitle={copy.rollingSectionSub}
        >
          {historyLoading || loading ? (
            <View style={styles.loadingRow}>
              <ActivityIndicator size="small" color={educationTheme.mutedColor} />
              <Text style={styles.loadingText}>{copy.loadingSensorHistory}</Text>
            </View>
          ) : !rollingWeekHasData ? (
            <Text style={styles.emptyText}>{copy.noRollingAverages}</Text>
          ) : (
            <View style={styles.chart}>
              <View style={styles.chartPlot} onLayout={onRollingHourChartLayout}>
                {rollingWeekPeakLineBottom != null && rollingHourChartWidth > 0 ? (
                  <>
                    <Svg
                      width={rollingHourChartWidth}
                      height={CHART_HEIGHT}
                      style={styles.chartOverlaySvg}
                      pointerEvents="none"
                    >
                      <Line
                        x1={0}
                        y1={CHART_HEIGHT - rollingWeekPeakLineBottom}
                        x2={rollingHourChartWidth}
                        y2={CHART_HEIGHT - rollingWeekPeakLineBottom}
                        stroke="#64748b"
                        strokeWidth={1.5}
                        strokeDasharray="4 4"
                      />
                    </Svg>
                    <View
                      style={[styles.chartOverlayLabel, styles.chartOverlayLabelRight, { bottom: rollingWeekPeakLineBottom - 8 }]}
                      pointerEvents="none"
                    >
                      <Text style={styles.chartOverlayLabelText}>
                        {rollingWeekPeakAvg == null
                          ? copy.peakAvgShort
                          : copy.peakAvgWithValue(Math.round(rollingWeekPeakAvg))}
                      </Text>
                    </View>
                  </>
                ) : null}
                <View style={[styles.barsRow, { height: CHART_HEIGHT, gap: 1 }]}>
                  {rollingWeekHourly.map((slot) => {
                    const hasData = slot.sampleCount > 0;
                    return (
                      <View key={slot.hour} style={styles.barWrap}>
                        <View
                          style={[
                            styles.rollingHourBar,
                            {
                              height: hasData
                                ? scaleBarHeight(slot.avgAqi, rollingWeekChartPeakAqi)
                                : 4,
                              backgroundColor: hasData ? aqiCategory(slot.avgAqi).bg : '#e2e8f0',
                            },
                            !hasData && styles.barEmpty,
                          ]}
                        />
                      </View>
                    );
                  })}
                </View>
              </View>
              <View style={[styles.labelsRow, { gap: 1 }]}>
                {rollingWeekHourly.map((slot) => (
                  <View key={slot.hour} style={styles.rollingHourLabelWrap}>
                    {ROLLING_HOUR_LABEL_HOURS.includes(slot.hour) ? (
                      <Text
                        style={styles.rollingHourLabel}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.65}
                      >
                        {formatRollingHourLabel(slot.hour)}
                      </Text>
                    ) : null}
                  </View>
                ))}
              </View>
            </View>
          )}
        </GraphSection>

        <GraphSection
          sectionLabel={copy.calendarSectionLabel}
          title={copy.calendarSectionTitle}
          subtitle={copy.calendarSectionSub}
        >
          <AqiColoredCalendar
            timelineTimesAsc={timelineTimesAsc}
            timelineIndex={timelineIndex}
            liveAverageAqi={liveAverageAqi}
            highlightSelectedDay={false}
            monthKey={visibleMonthKey}
            onVisibleMonthChange={handleVisibleMonthChange}
            onMonthDaySummariesChange={handleMonthDaySummariesChange}
          />
          <View style={styles.monthBreakdown}>
            {monthCategoryTotal === 0 ? (
              <Text style={styles.emptyText}>{copy.noDailyAveragesMonth}</Text>
            ) : (
              <View style={styles.categoryLegend}>
                {AQI_CATEGORY_BANDS.map((band, index) => {
                  const count = monthCategoryCounts[index] ?? 0;
                  if (count === 0) return null;
                  const dayWord = count === 1 ? copy.daySingular : copy.daysPlural;
                  return (
                    <View key={band.label} style={styles.categoryLegendRow}>
                      <View style={[styles.categorySwatch, { backgroundColor: band.bg }]} />
                      <Text style={styles.categoryLegendLabel}>
                        {copy.categoryLabels[index] ?? band.label}: {count} {dayWord}
                      </Text>
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        </GraphSection>

        <GraphSection
          sectionLabel={copy.yearlySectionLabel}
          title={copy.yearlySectionTitle}
          subtitle={copy.yearlySectionSub(currentYear, currentYear - 1)}
        >
          {yearlyPm25Loading ? (
            <View style={styles.loadingRow}>
              <ActivityIndicator size="small" color={educationTheme.mutedColor} />
              <Text style={styles.loadingText}>{copy.loadingDailyPm25}</Text>
            </View>
          ) : !yearlyPm25HasData ? (
            <Text style={styles.emptyText}>{copy.noDailyPm25}</Text>
          ) : (
            <View style={styles.chart}>
              <View style={styles.chartPlot} onLayout={onYearlyPm25ChartLayout}>
                {yearlyPm25PriorYearDividerX != null ? (
                  <>
                    <Svg
                      width={yearlyPm25ChartWidth}
                      height={CHART_HEIGHT}
                      style={styles.chartOverlaySvg}
                      pointerEvents="none"
                    >
                      <Line
                        x1={yearlyPm25PriorYearDividerX}
                        y1={0}
                        x2={yearlyPm25PriorYearDividerX}
                        y2={CHART_HEIGHT}
                        stroke="#64748b"
                        strokeWidth={1.5}
                        strokeDasharray="4 4"
                      />
                    </Svg>
                    <View
                      style={[styles.chartOverlayLabel, styles.chartOverlayLabelLeft, { left: yearlyPm25PriorYearDividerX + 4 }]}
                      pointerEvents="none"
                    >
                      <Text style={styles.chartOverlayLabelText}>{copy.previousYear}</Text>
                    </View>
                  </>
                ) : null}
                <View style={[styles.barsRow, { height: CHART_HEIGHT, gap: 2 }]}>
                  {yearlyPm25Chart.bars.map((bar) => {
                    const hasData = bar.avgPm25 != null;
                    const aqi = hasData ? pm25ToAqi(bar.avgPm25) : null;
                    return (
                      <View key={bar.label} style={styles.barWrap}>
                        <View
                          style={[
                            styles.yearlyPm25Bar,
                            {
                              height: hasData
                                ? scaleBarHeight(bar.avgPm25 as number, yearlyPm25ChartPeak)
                                : 4,
                              backgroundColor: hasData && aqi != null ? aqiCategory(aqi).bg : '#e2e8f0',
                            },
                            !hasData && styles.barEmpty,
                            bar.source === 'prior-year' && styles.yearlyPm25BarPriorYear,
                          ]}
                        />
                      </View>
                    );
                  })}
                </View>
              </View>
              <View style={[styles.labelsRow, { gap: 2 }]}>
                {yearlyPm25Chart.bars.map((bar) => (
                  <View key={bar.label} style={styles.labelWrap}>
                    <Text style={styles.yearlyPm25Label} numberOfLines={1}>
                      {copy.monthLabels[bar.monthIndex] ?? bar.label}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          )}
        </GraphSection>

        <View style={styles.heroCard}>
          <View style={styles.titleRow}>
            <View style={styles.titleIconWrap}>
              <Ionicons name="analytics" size={22} color={educationTheme.accentColor} />
            </View>
            <Text style={styles.pageTitle}>{copy.ssfTrendsSectionTitle}</Text>
          </View>
          <Text style={styles.pageSubtitle}>{copy.ssfTrendsSectionSub}</Text>
        </View>

        <GraphSection
          sectionLabel={copy.pm25TrendSectionLabel}
          title={copy.pm25TrendSectionTitle}
          subtitle={copy.pm25TrendSectionSub}
        >
          <View style={styles.industryLegendRow}>
            <View style={[styles.industryLegendSwatch, { backgroundColor: PM25_TREND_LINE_COLOR }]} />
            <Text style={styles.industryLegendLabel}>{copy.pm25TrendLegend}</Text>
          </View>
          <View style={styles.chart}>
            <View style={styles.pm25TrendChartRow}>
              <View style={[styles.pm25TrendYAxis, { height: PM25_TREND_CHART_HEIGHT }]}>
                {AQI_TREND_CATEGORY_TICKS.map((tick) => {
                  const y = aqiTrendValueToY(tick.value, PM25_TREND_CHART_HEIGHT, AQI_TREND_AXIS_MAX);
                  return (
                    <View key={tick.index} style={[styles.pm25TrendYTickRow, { top: y - 7 }]}>
                      <View style={[styles.pm25TrendYTickSwatch, { backgroundColor: tick.color }]} />
                      <Text style={styles.pm25TrendYTickLabel} numberOfLines={1}>
                        {copy.aqiCategoryAxisLabels[tick.index] ?? AQI_CATEGORY_BANDS[tick.index]?.label}
                      </Text>
                    </View>
                  );
                })}
              </View>
              <View
                style={[styles.chartPlot, styles.pm25TrendPlot, { height: PM25_TREND_CHART_HEIGHT }]}
                onLayout={onPm25TrendChartLayout}
              >
                {pm25TrendChartWidth > 0 ? (
                  <Svg
                    width={pm25TrendChartWidth}
                    height={PM25_TREND_CHART_HEIGHT}
                    style={styles.chartOverlaySvg}
                    pointerEvents="none"
                  >
                    {AQI_TREND_BG_BANDS.map((band) => {
                      const yTop = aqiTrendValueToY(band.hi, PM25_TREND_CHART_HEIGHT, AQI_TREND_AXIS_MAX);
                      const yBottom = aqiTrendValueToY(band.lo, PM25_TREND_CHART_HEIGHT, AQI_TREND_AXIS_MAX);
                      return (
                        <Rect
                          key={`bg-${band.lo}-${band.hi}`}
                          x={0}
                          y={yTop}
                          width={pm25TrendChartWidth}
                          height={Math.max(0, yBottom - yTop)}
                          fill={band.color}
                          opacity={0.28}
                        />
                      );
                    })}
                    {AQI_TREND_GRID_VALUES.map((value) => {
                      const y = aqiTrendValueToY(value, PM25_TREND_CHART_HEIGHT, AQI_TREND_AXIS_MAX);
                      return (
                        <Line
                          key={`grid-${value}`}
                          x1={0}
                          y1={y}
                          x2={pm25TrendChartWidth}
                          y2={y}
                          stroke="#e2e8f0"
                          strokeWidth={1}
                        />
                      );
                    })}
                    <Line
                      x1={0}
                      y1={PM25_TREND_TOP_PAD}
                      x2={0}
                      y2={PM25_TREND_CHART_HEIGHT - PM25_TREND_BOTTOM_PAD}
                      stroke="#94a3b8"
                      strokeWidth={1}
                    />
                    <Polyline
                      points={pm25TrendPolylinePoints}
                      fill="none"
                      stroke={PM25_TREND_LINE_COLOR}
                      strokeWidth={2}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />
                  </Svg>
                ) : null}
              </View>
            </View>
            <View style={[styles.pm25TrendLabelsRow, { marginLeft: PM25_TREND_Y_AXIS_WIDTH }]}>
              {PM25_TREND_YEAR_LABELS.map(({ year, index }) => {
                const n = PM25_MONTHLY_TREND.length;
                const leftPct = n <= 1 ? 50 : (index / (n - 1)) * 100;
                return (
                  <Text
                    key={year}
                    style={[styles.pm25TrendYearLabel, { left: `${leftPct}%` }]}
                    numberOfLines={1}
                  >
                    {String(year).slice(2)}
                  </Text>
                );
              })}
            </View>
          </View>
        </GraphSection>

        <GraphSection
          sectionLabel={copy.industrySectionLabel}
          title={copy.industrySectionTitle}
          subtitle={copy.industrySectionSub}
        >
          <View style={styles.industryLegendRow}>
            <View style={[styles.industryLegendSwatch, { backgroundColor: INDUSTRY_IMPACT_BAR_COLOR }]} />
            <Text style={styles.industryLegendLabel}>{copy.industryLegend}</Text>
          </View>
          <View style={styles.chart}>
            <View style={[styles.industryChartPlot, { height: INDUSTRY_CHART_HEIGHT + 16 }]}>
              <View style={[styles.barsRow, { height: INDUSTRY_CHART_HEIGHT, gap: 8 }]}>
                {INDUSTRY_IMPACT_BARS.map((bar) => {
                  const barHeight = scaleProportionalBarHeight(
                    bar.impact,
                    INDUSTRY_IMPACT_PEAK,
                    INDUSTRY_CHART_HEIGHT,
                  );
                  return (
                    <View key={bar.id} style={styles.barWrap}>
                      <Text
                        style={[styles.industryValueLabel, { bottom: barHeight + 2 }]}
                        numberOfLines={1}
                      >
                        {formatIndustryImpact(bar.impact)}
                      </Text>
                      <View
                        style={[
                          styles.industryBar,
                          {
                            height: barHeight,
                            backgroundColor: INDUSTRY_IMPACT_BAR_COLOR,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.industryAxisLabel,
                            {
                              width: Math.max(barHeight - 12, 72),
                              // Keep rotated label anchored near the bar bottom.
                              marginBottom: Math.max((Math.max(barHeight - 12, 72)) / 2 - 5, 0),
                            },
                          ]}
                          numberOfLines={1}
                        >
                          {copy.industryBarLabels[bar.id]}
                        </Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>
          </View>
        </GraphSection>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: educationTheme.screenBackground,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 24,
    gap: educationTheme.sectionGap,
  },
  heroCard: {
    backgroundColor: educationTheme.cardBackground,
    borderRadius: educationTheme.cardRadius,
    borderWidth: 1,
    borderColor: educationTheme.cardBorderColor,
    padding: educationTheme.cardPadding,
    gap: 10,
    ...educationTheme.shadow,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  titleIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: educationTheme.innerSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: educationTheme.titleColor,
    letterSpacing: -0.3,
  },
  pageSubtitle: {
    fontSize: 13,
    lineHeight: 19,
    color: educationTheme.bodyColor,
  },
  sectionCard: {
    backgroundColor: educationTheme.cardBackground,
    borderRadius: educationTheme.cardRadius,
    borderWidth: 1,
    borderColor: educationTheme.cardBorderColor,
    padding: educationTheme.cardPadding,
    gap: 6,
    ...educationTheme.shadow,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: educationTheme.mutedColor,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: educationTheme.titleColor,
  },
  sectionSubtitle: {
    fontSize: 12.5,
    lineHeight: 18,
    color: educationTheme.bodyColor,
    marginBottom: 4,
  },
  sectionBody: {
    gap: 10,
    marginTop: 4,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 24,
    justifyContent: 'center',
  },
  loadingText: {
    fontSize: 13,
    color: educationTheme.mutedColor,
    fontWeight: '600',
  },
  emptyText: {
    fontSize: 13,
    color: educationTheme.mutedColor,
    fontWeight: '600',
    paddingVertical: 8,
  },
  monthBreakdown: {
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: educationTheme.cardBorderColor,
  },
  categoryLegend: {
    gap: 6,
  },
  categoryLegendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  categorySwatch: {
    width: 14,
    height: 14,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: 'rgba(15,23,42,0.12)',
  },
  categoryLegendLabel: {
    fontSize: 13,
    color: educationTheme.bodyColor,
    fontWeight: '600',
  },
  chart: {
    marginTop: 4,
    gap: 4,
  },
  chartPlot: {
    position: 'relative',
    height: CHART_HEIGHT,
  },
  chartOverlaySvg: {
    position: 'absolute',
    left: 0,
    top: 0,
    zIndex: 1,
  },
  chartOverlayLabel: {
    position: 'absolute',
    zIndex: 2,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.92)',
  },
  chartOverlayLabelRight: {
    right: 0,
  },
  chartOverlayLabelLeft: {
    top: 2,
    maxWidth: 88,
  },
  chartOverlayLabelText: {
    fontSize: 9,
    fontWeight: '700',
    color: educationTheme.mutedColor,
  },
  barsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  barWrap: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'flex-end',
    height: '100%',
  },
  barEmpty: {
    opacity: 0.55,
  },
  labelsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  labelWrap: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
  },
  rollingHourBar: {
    width: '88%',
    maxWidth: 10,
    borderRadius: 3,
    minHeight: 4,
  },
  rollingHourLabelWrap: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    height: 12,
    overflow: 'hidden',
  },
  rollingHourLabel: {
    fontSize: 7,
    lineHeight: 10,
    color: educationTheme.mutedColor,
    fontWeight: '700',
    textAlign: 'center',
    width: '100%',
  },
  yearlyPm25Bar: {
    width: '80%',
    maxWidth: 22,
    borderRadius: 4,
    minHeight: 4,
  },
  yearlyPm25BarPriorYear: {
    borderWidth: 1,
    borderColor: 'rgba(15,23,42,0.18)',
    borderStyle: 'dashed',
  },
  yearlyPm25Label: {
    fontSize: 9,
    color: educationTheme.mutedColor,
    fontWeight: '700',
    textAlign: 'center',
    width: '100%',
  },
  industryLegendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 2,
  },
  industryLegendSwatch: {
    width: 12,
    height: 12,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: 'rgba(15,23,42,0.12)',
  },
  industryLegendLabel: {
    fontSize: 12,
    color: educationTheme.bodyColor,
    fontWeight: '600',
    flex: 1,
  },
  industryChartPlot: {
    justifyContent: 'flex-end',
  },
  industryBar: {
    width: '84%',
    maxWidth: 48,
    borderRadius: 4,
    minHeight: 4,
    alignItems: 'center',
    justifyContent: 'flex-end',
    overflow: 'visible',
    paddingBottom: 4,
  },
  industryValueLabel: {
    position: 'absolute',
    left: 0,
    right: 0,
    fontSize: 9,
    lineHeight: 12,
    color: educationTheme.mutedColor,
    fontWeight: '700',
    textAlign: 'center',
    zIndex: 1,
  },
  industryAxisLabel: {
    fontSize: 8,
    lineHeight: 10,
    color: educationTheme.mutedColor,
    fontWeight: '600',
    textAlign: 'left',
    transform: [{ rotate: '-90deg' }],
  },
  pm25TrendChartRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  pm25TrendYAxis: {
    width: PM25_TREND_Y_AXIS_WIDTH,
    position: 'relative',
  },
  pm25TrendYTickRow: {
    position: 'absolute',
    left: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    maxWidth: PM25_TREND_Y_AXIS_WIDTH - 2,
  },
  pm25TrendYTickSwatch: {
    width: 8,
    height: 8,
    borderRadius: 2,
    borderWidth: 1,
    borderColor: 'rgba(15,23,42,0.12)',
  },
  pm25TrendYTickLabel: {
    flexShrink: 1,
    fontSize: 8,
    lineHeight: 10,
    color: educationTheme.mutedColor,
    fontWeight: '700',
    textAlign: 'left',
  },
  pm25TrendPlot: {
    flex: 1,
    minWidth: 0,
  },
  pm25TrendLabelsRow: {
    position: 'relative',
    height: 14,
    marginTop: 2,
  },
  pm25TrendYearLabel: {
    position: 'absolute',
    top: 0,
    transform: [{ translateX: -10 }],
    width: 20,
    fontSize: 9,
    lineHeight: 12,
    color: educationTheme.mutedColor,
    fontWeight: '700',
    textAlign: 'center',
  },
});
