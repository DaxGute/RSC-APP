/**
 * AqiPanel metric UI: PM2.5 ↔ AQI segment control and brief opacity pulse on value changes.
 * Display only — parent owns metric state; no refetch.
 */
import { useCallback, useEffect, useState, type ReactNode } from 'react';

import { useAppLanguage } from '../../../contexts/LanguageProvider';
import {
  LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

/** Active scalar shown on the map heatmap and detail panel (PM2.5 or EPA AQI). */
export type Metric = 'pm25' | 'aqi';

/** Animated thumb slide duration when switching PM2.5 ↔ AQI. */
const SEGMENT_MS = 220;
const FADE_OUT_MS = 100;
const FADE_IN_MS = 180;

type MetricToggleProps = {
  metric: Metric;
  onMetricChange: (metric: Metric) => void;
  /** Smaller track/labels for AqiPanel sheetMode header row. */
  compact?: boolean;
};

const METRIC_A11Y = {
  en: { pm25: 'PM2.5', aqi: 'AQI' },
  es: { pm25: 'PM2.5', aqi: 'ICA' },
} as const;

type MetricFadeProps = {
  /** Changes when metric or displayed values update — triggers a short crossfade. */
  contentKey: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
};

/** Two-segment control with sliding thumb; parent owns metric state (display only). */
export function MetricToggle({ metric, onMetricChange, compact = false }: MetricToggleProps) {
  const { language } = useAppLanguage();
  const metricCopy = METRIC_A11Y[language];
  const [trackWidth, setTrackWidth] = useState(0);
  const segmentWidth = trackWidth > 0 ? (trackWidth - 4) / 2 : 0;
  const activeIndex = useSharedValue(metric === 'pm25' ? 0 : 1);

  useEffect(() => {
    activeIndex.value = withTiming(metric === 'pm25' ? 0 : 1, {
      duration: SEGMENT_MS,
      easing: Easing.out(Easing.cubic),
    });
  }, [activeIndex, metric]);

  const onTrackLayout = useCallback((e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (Number.isFinite(w) && w > 0) setTrackWidth(w);
  }, []);

  const thumbStyle = useAnimatedStyle(() => ({
    width: segmentWidth,
    transform: [{ translateX: 2 + activeIndex.value * segmentWidth }],
  }));

  return (
    <View
      style={[styles.track, compact && styles.trackCompact]}
      onLayout={onTrackLayout}
      accessibilityRole="tablist"
    >
      {segmentWidth > 0 ? (
        <Animated.View
          style={[styles.thumb, compact && styles.thumbCompact, thumbStyle]}
          pointerEvents="none"
        />
      ) : null}
      <Pressable
        onPress={() => onMetricChange('pm25')}
        style={[styles.segment, compact && styles.segmentCompact]}
        accessibilityRole="tab"
        accessibilityState={{ selected: metric === 'pm25' }}
        accessibilityLabel={metricCopy.pm25}
      >
        <Text style={[styles.label, compact && styles.labelCompact, metric === 'pm25' && styles.labelActive]}>
          {metricCopy.pm25}
        </Text>
      </Pressable>
      <Pressable
        onPress={() => onMetricChange('aqi')}
        style={[styles.segment, compact && styles.segmentCompact]}
        accessibilityRole="tab"
        accessibilityState={{ selected: metric === 'aqi' }}
        accessibilityLabel={metricCopy.aqi}
      >
        <Text style={[styles.label, compact && styles.labelCompact, metric === 'aqi' && styles.labelActive]}>
          {metricCopy.aqi}
        </Text>
      </Pressable>
    </View>
  );
}

/** Brief opacity pulse when metric figures switch between PM2.5 and AQI. */
export function MetricFade({ contentKey, children, style }: MetricFadeProps) {
  const opacity = useSharedValue(1);

  useEffect(() => {
    opacity.value = withSequence(
      withTiming(0.35, { duration: FADE_OUT_MS, easing: Easing.out(Easing.quad) }),
      withTiming(1, { duration: FADE_IN_MS, easing: Easing.out(Easing.cubic) }),
    );
  }, [contentKey, opacity]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <Animated.View style={[styles.fadeWrap, style, animatedStyle]}>{children}</Animated.View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    padding: 2,
    borderRadius: 999,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    minWidth: 128,
  },
  trackCompact: {
    minWidth: 108,
  },
  thumb: {
    position: 'absolute',
    top: 2,
    left: 0,
    bottom: 2,
    borderRadius: 999,
    backgroundColor: '#ffffff',
    shadowColor: '#0f172a',
    shadowOpacity: 0.08,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  thumbCompact: {
    shadowOpacity: 0.06,
    shadowRadius: 3,
  },
  segment: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    paddingHorizontal: 10,
    zIndex: 1,
  },
  segmentCompact: {
    paddingVertical: 5,
    paddingHorizontal: 6,
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.2,
    color: '#64748b',
  },
  labelCompact: {
    fontSize: 10,
    letterSpacing: 0.1,
  },
  labelActive: {
    color: '#0f172a',
    fontWeight: '800',
  },
  fadeWrap: {
    minWidth: 0,
  },
});
