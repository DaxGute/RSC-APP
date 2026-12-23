/**
 * Section 3 annual health impact.
 *
 * The PM2.5 bar is flush with the left edge of the screen (0 at the top, 50 at the bottom).
 * Famous-city annual averages, plus South City from the sensor record, sit in light grey
 * beside it. Health percentages stay in a column on the right.
 */
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';

import { PM25_CATEGORY_BANDS, pm25BreakpointCategory } from '../../lib/shell/airQualityBreakpoints';
import { fetchDailySensorAqiCalendarRows } from '../../lib/shell/fetchAirQuality';
import {
  EDUCATION_HEALTH_EXPLORER_DEFAULT_PM25,
  EDUCATION_HEALTH_EXPLORER_PM25_MAX,
  EDUCATION_HEALTH_EXPLORER_PM25_MIN,
  EDUCATION_PAGE_PADDING_H,
  HRAPIE2_PM25_OUTCOMES,
  ANNUAL_PM25_CITIES,
  annualMeanPm25FromDailyRows,
  educationTheme,
  formatHealthImpactCiPct,
  formatHealthImpactPct,
  hrapieExcessPercent,
  type EducationHealthExplorerCopy,
} from '../../lib/education/educationContent';

const TRACK_WIDTH = 18;
const CALLOUT_HEIGHT = 48;
const CALLOUT_WIDTH = 104;
const POINTER_WIDTH = 9;
/** Covers the bar and the callout so either one can be dragged. */
const TRACK_HIT_WIDTH = TRACK_WIDTH + POINTER_WIDTH + CALLOUT_WIDTH;
const LABEL_HEIGHT = 14;
const LABEL_GAP = 2;
/** City names start clear of the bar. The callout floats over this column. */
const LABEL_INSET_LEFT = 34;
const SCALE_END_RESERVE = 16;
/** Fallback until the stats column gives the track its height. */
const TRACK_MIN_HEIGHT = 220;

/** 0 µg/m³ at the top of the track, 50 at the bottom. Green → yellow → orange. */
const TRACK_COLORS = [
  PM25_CATEGORY_BANDS[0].bg,
  PM25_CATEGORY_BANDS[0].bg,
  PM25_CATEGORY_BANDS[1].bg,
  PM25_CATEGORY_BANDS[1].bg,
  PM25_CATEGORY_BANDS[2].bg,
  PM25_CATEGORY_BANDS[2].bg,
] as const;
const TRACK_LOCATIONS = [0, 9 / 50, 9.1 / 50, 35.4 / 50, 35.5 / 50, 1] as const;

function clamp(n: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, n));
}

type CityMarker = { key: string; label: string; pm25: number; bold?: boolean };

type PlacedCityMarker = CityMarker & { tickY: number; labelTop: number };

/** Stack labels so they stay readable, keeping a tick at each true concentration. */
function placeCityMarkers(markers: CityMarker[], trackHeight: number): PlacedCityMarker[] {
  const span = EDUCATION_HEALTH_EXPLORER_PM25_MAX - EDUCATION_HEALTH_EXPLORER_PM25_MIN;
  if (trackHeight <= 0 || span <= 0) return [];
  const yOf = (value: number) =>
    ((value - EDUCATION_HEALTH_EXPLORER_PM25_MIN) / span) * trackHeight;
  const sorted = [...markers].sort((a, b) => a.pm25 - b.pm25);
  const placed: PlacedCityMarker[] = [];
  let nextTop = SCALE_END_RESERVE;
  const maxTop = Math.max(SCALE_END_RESERVE, trackHeight - SCALE_END_RESERVE - LABEL_HEIGHT);
  for (const marker of sorted) {
    const tickY = yOf(marker.pm25);
    const labelTop = clamp(Math.max(tickY - LABEL_HEIGHT / 2, nextTop), SCALE_END_RESERVE, maxTop);
    placed.push({ ...marker, tickY, labelTop });
    nextTop = labelTop + LABEL_HEIGHT + LABEL_GAP;
  }
  return placed;
}

type AqiHealthExplorerProps = {
  copy: EducationHealthExplorerCopy;
  /** Parent scroll lock while the user scrubs the PM2.5 track. */
  onScrubbingChange?: (scrubbing: boolean) => void;
};

export function AqiHealthExplorer({ copy, onScrubbingChange }: AqiHealthExplorerProps) {
  const [pm25, setPm25] = useState(EDUCATION_HEALTH_EXPLORER_DEFAULT_PM25);
  const [ssfAnnualPm25, setSsfAnnualPm25] = useState<number | null>(null);
  const [hrapieExpanded, setHrapieExpanded] = useState(false);
  const [trackHeight, setTrackHeight] = useState(0);
  const trackHeightRef = useRef(0);
  const trackPageYRef = useRef(0);
  const scrubbingRef = useRef(false);

  const category = useMemo(() => pm25BreakpointCategory(pm25), [pm25]);
  const calloutTextColor = category.bg === '#FFFF00' ? '#111111' : '#ffffff';

  useEffect(() => {
    let cancelled = false;
    void fetchDailySensorAqiCalendarRows().then((result) => {
      if (cancelled || result.data == null) return;
      const mean = annualMeanPm25FromDailyRows(result.data);
      if (mean == null) return;
      setSsfAnnualPm25(
        clamp(mean, EDUCATION_HEALTH_EXPLORER_PM25_MIN, EDUCATION_HEALTH_EXPLORER_PM25_MAX),
      );
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const cityMarkers = useMemo(() => {
    const markers: CityMarker[] = ANNUAL_PM25_CITIES.map((city) => ({
      key: city.id,
      label: `${copy.cityLabels[city.id]} ${city.pm25.toFixed(1)}`,
      pm25: city.pm25,
    }));
    if (ssfAnnualPm25 != null) {
      markers.push({
        key: 'ssf',
        label: `${copy.ssfLabel} ${ssfAnnualPm25.toFixed(1)}`,
        pm25: ssfAnnualPm25,
        bold: true,
      });
    }
    return placeCityMarkers(markers, trackHeight);
  }, [copy.cityLabels, copy.ssfLabel, ssfAnnualPm25, trackHeight]);

  const calloutTravel = Math.max(trackHeight - CALLOUT_HEIGHT, 0);
  const calloutTop =
    calloutTravel > 0
      ? ((pm25 - EDUCATION_HEALTH_EXPLORER_PM25_MIN) /
          (EDUCATION_HEALTH_EXPLORER_PM25_MAX - EDUCATION_HEALTH_EXPLORER_PM25_MIN)) *
        calloutTravel
      : 0;
  const valueLineTop = calloutTop + CALLOUT_HEIGHT / 2 - 1;

  const setPm25FromPageY = useCallback((pageY: number) => {
    const h = trackHeightRef.current;
    const travel = h - CALLOUT_HEIGHT;
    if (travel <= 0) return;
    const y = pageY - trackPageYRef.current;
    const fromTop = clamp(y - CALLOUT_HEIGHT / 2, 0, travel);
    const ratio = fromTop / travel;
    const next = Math.round(
      EDUCATION_HEALTH_EXPLORER_PM25_MIN +
        ratio * (EDUCATION_HEALTH_EXPLORER_PM25_MAX - EDUCATION_HEALTH_EXPLORER_PM25_MIN),
    );
    setPm25(next);
  }, []);

  const endScrub = useCallback(() => {
    if (!scrubbingRef.current) return;
    scrubbingRef.current = false;
    onScrubbingChange?.(false);
  }, [onScrubbingChange]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onStartShouldSetPanResponderCapture: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e) => {
          trackPageYRef.current = e.nativeEvent.pageY - e.nativeEvent.locationY;
          scrubbingRef.current = true;
          onScrubbingChange?.(true);
          setPm25FromPageY(e.nativeEvent.pageY);
        },
        onPanResponderMove: (e) => setPm25FromPageY(e.nativeEvent.pageY),
        onPanResponderRelease: endScrub,
        onPanResponderTerminate: endScrub,
      }),
    [endScrub, onScrubbingChange, setPm25FromPageY],
  );

  const onTrackLayout = useCallback((e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height;
    if (h > 0 && h !== trackHeightRef.current) {
      trackHeightRef.current = h;
      setTrackHeight(h);
    }
  }, []);

  return (
    <View style={styles.root}>
      <View style={styles.explorerRow}>
        <View style={styles.trackSide}>
          <View
            style={styles.trackHit}
            onLayout={onTrackLayout}
            accessibilityRole="adjustable"
            accessibilityLabel={`${pm25} ${copy.unitLabel}`}
            accessibilityValue={{
              min: EDUCATION_HEALTH_EXPLORER_PM25_MIN,
              max: EDUCATION_HEALTH_EXPLORER_PM25_MAX,
              now: pm25,
            }}
            {...panResponder.panHandlers}
          >
            <LinearGradient
              pointerEvents="none"
              colors={TRACK_COLORS}
              locations={TRACK_LOCATIONS}
              start={{ x: 0.5, y: 0 }}
              end={{ x: 0.5, y: 1 }}
              style={styles.trackBar}
            />
            <View pointerEvents="none" style={[styles.valueLine, { top: valueLineTop }]} />
          </View>
          <View pointerEvents="none" style={styles.markerColumn}>
            <Text style={[styles.scaleEnd, styles.scaleEndTop]}>
              {`${EDUCATION_HEALTH_EXPLORER_PM25_MIN} ${copy.unitLabel}`}
            </Text>
            {cityMarkers.map((marker) => (
              <View key={marker.key} pointerEvents="none">
                <View
                  style={[
                    styles.cityTick,
                    marker.key === 'ssf' && styles.ssfTick,
                    { top: marker.tickY },
                  ]}
                />
                <Text
                  style={[styles.cityLabel, marker.bold && styles.cityLabelBold, { top: marker.labelTop }]}
                  numberOfLines={1}
                >
                  {marker.label}
                </Text>
              </View>
            ))}
            <Text style={[styles.scaleEnd, styles.scaleEndBottom]}>
              {`${EDUCATION_HEALTH_EXPLORER_PM25_MAX} ${copy.unitLabel}`}
            </Text>
          </View>
          <View pointerEvents="none" style={[styles.calloutRow, { top: calloutTop }]}>
            <View style={[styles.calloutPointer, { borderRightColor: category.bg }]} />
            <View style={[styles.callout, { backgroundColor: category.bg }]}>
              <Text style={[styles.calloutValue, { color: calloutTextColor }]}>{pm25}</Text>
              <Text style={[styles.calloutUnit, { color: calloutTextColor }]}>{copy.unitLabel}</Text>
            </View>
          </View>
        </View>

        <View style={styles.middleGap} />

        <View style={styles.metricsColumn}>
          {HRAPIE2_PM25_OUTCOMES.map((outcome, index) => {
            const pct = hrapieExcessPercent(outcome.rrPer10, pm25);
            const ciLo = hrapieExcessPercent(outcome.ciLo, pm25);
            const ciHi = hrapieExcessPercent(outcome.ciHi, pm25);
            return (
              <View key={outcome.id} style={index > 0 ? styles.outcomeBlock : undefined}>
                <Text style={styles.outcomeName}>{copy.outcomeLabels[outcome.id]}</Text>
                <Text style={styles.percent}>{formatHealthImpactPct(pct)}</Text>
                <Text style={styles.confidenceInterval}>{formatHealthImpactCiPct(ciLo, ciHi)}</Text>
              </View>
            );
          })}
        </View>
      </View>

      <View style={styles.hrapieBlock}>
        <Pressable
          onPress={() => setHrapieExpanded((open) => !open)}
          style={styles.hrapieHeader}
          accessibilityRole="button"
          accessibilityState={{ expanded: hrapieExpanded }}
          accessibilityLabel={copy.hrapieTitle}
        >
          <Text style={styles.hrapieTitle}>{copy.hrapieTitle}</Text>
          <View
            style={[styles.hrapieChevron, { transform: [{ rotate: hrapieExpanded ? '180deg' : '0deg' }] }]}
          >
            <Ionicons name="chevron-down" size={12} color={educationTheme.mutedColor} />
          </View>
        </Pressable>
        {hrapieExpanded ? <Text style={styles.hrapieBody}>{copy.hrapieBody}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: 14,
  },
  explorerRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    marginLeft: -EDUCATION_PAGE_PADDING_H,
  },
  trackSide: {
    width: 148,
    minHeight: TRACK_MIN_HEIGHT,
  },
  trackHit: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: TRACK_HIT_WIDTH,
    zIndex: 1,
  },
  trackBar: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: TRACK_WIDTH,
    borderTopRightRadius: TRACK_WIDTH / 2,
    borderBottomRightRadius: TRACK_WIDTH / 2,
  },
  valueLine: {
    position: 'absolute',
    left: 0,
    width: TRACK_WIDTH + 6,
    height: 2,
    backgroundColor: '#ffffff',
  },
  calloutRow: {
    position: 'absolute',
    left: TRACK_WIDTH - 2,
    height: CALLOUT_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 3,
  },
  calloutPointer: {
    width: 0,
    height: 0,
    borderTopWidth: 8,
    borderBottomWidth: 8,
    borderRightWidth: POINTER_WIDTH,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
  },
  callout: {
    width: CALLOUT_WIDTH,
    height: CALLOUT_HEIGHT,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 8,
    ...educationTheme.shadow,
  },
  calloutValue: {
    fontSize: 26,
    lineHeight: 28,
    fontWeight: '700',
    letterSpacing: -0.6,
    includeFontPadding: false,
  },
  calloutUnit: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
    includeFontPadding: false,
  },
  markerColumn: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 2,
  },
  scaleEnd: {
    position: 'absolute',
    left: LABEL_INSET_LEFT,
    fontSize: 11,
    fontWeight: '700',
    color: educationTheme.subduedCaptionColor,
  },
  scaleEndTop: {
    top: 0,
  },
  scaleEndBottom: {
    bottom: 0,
  },
  cityTick: {
    position: 'absolute',
    left: TRACK_WIDTH,
    width: LABEL_INSET_LEFT - TRACK_WIDTH - 4,
    height: StyleSheet.hairlineWidth,
    backgroundColor: educationTheme.subduedCaptionColor,
  },
  ssfTick: {
    width: LABEL_INSET_LEFT - TRACK_WIDTH,
    height: 1,
  },
  cityLabel: {
    position: 'absolute',
    left: LABEL_INSET_LEFT,
    right: 0,
    height: LABEL_HEIGHT,
    fontSize: 11,
    lineHeight: LABEL_HEIGHT,
    fontWeight: '500',
    color: educationTheme.subduedCaptionColor,
  },
  cityLabelBold: {
    fontWeight: '700',
  },
  middleGap: {
    flexGrow: 0.27,
    flexShrink: 1,
    flexBasis: 0,
    minWidth: 6,
  },
  metricsColumn: {
    flexGrow: 0.73,
    flexShrink: 1,
    flexBasis: 158,
    paddingRight: EDUCATION_PAGE_PADDING_H,
    gap: 2,
  },
  outcomeBlock: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: educationTheme.cardBorderColor,
  },
  outcomeName: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 17,
    color: educationTheme.titleColor,
  },
  percent: {
    marginTop: 2,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.3,
    color: educationTheme.healthImpactColor,
  },
  confidenceInterval: {
    fontSize: 9.5,
    fontWeight: '500',
    lineHeight: 12,
    color: educationTheme.subduedCaptionColor,
  },
  hrapieBlock: {
    gap: 6,
    paddingTop: 16,
  },
  hrapieHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  hrapieTitle: {
    flex: 1,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    color: educationTheme.mutedColor,
  },
  hrapieChevron: {
    width: 14,
    height: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hrapieBody: {
    fontSize: 11,
    lineHeight: 16,
    color: educationTheme.subduedCaptionColor,
  },
});
