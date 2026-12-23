/**
 * Full-width date bar under the map scrubber.
 * The left 10% toggles Day / Month. The rest scrolls every preset for that mode.
 * Selecting a preset matches the old calendar dropdown.
 */
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';

import type { AppLanguage } from '../../contexts/appLanguage';
import {
  displayDayFilterLabel,
  displayMonthFilterLabel,
  type MapScreenContent,
} from '../../lib/map/mapScreenContent';

/** Outer height of the bar. The scrub chart sits this far above the pane bottom, plus a gap. */
export const MAP_DATE_FILTER_BAR_HEIGHT = 46;
/** Matches `optionsContent` horizontal padding and each option's horizontal margin. */
const OPTIONS_PADDING_X = 6;
const OPTION_MARGIN_X = 2;

type FilterMode = 'Day' | 'Month';

type MapTimeFilterBarProps = {
  mode: FilterMode;
  dayOptions: readonly string[];
  monthOptions: readonly string[];
  selectedDayLabel: string;
  selectedMonthLabel: string;
  language: AppLanguage;
  content: MapScreenContent;
  loading?: boolean;
  onSelectMode: (mode: FilterMode) => void;
  onSelectDay: (label: string) => void;
  onSelectMonth: (label: string) => void;
};

/** Day/Month switch plus a horizontal strip of the active mode's presets. */
export function MapTimeFilterBar({
  mode,
  dayOptions,
  monthOptions,
  selectedDayLabel,
  selectedMonthLabel,
  language,
  content,
  loading = false,
  onSelectMode,
  onSelectDay,
  onSelectMonth,
}: MapTimeFilterBarProps) {
  const options = mode === 'Day' ? dayOptions : monthOptions;
  const selectedKey = mode === 'Day' ? selectedDayLabel : selectedMonthLabel;
  const scrollRef = useRef<ScrollView>(null);
  const widthsRef = useRef<Record<string, number>>({});
  const viewportWRef = useRef(0);
  const contentWRef = useRef(0);
  const modeRef = useRef(mode);
  const scrolledKeyRef = useRef<string | null>(null);
  const selectedKeyRef = useRef(selectedKey);
  selectedKeyRef.current = selectedKey;

  if (modeRef.current !== mode) {
    modeRef.current = mode;
    widthsRef.current = {};
    scrolledKeyRef.current = null;
  }

  const scrollSelectedIntoView = (animated: boolean) => {
    const key = selectedKeyRef.current;
    const viewport = viewportWRef.current;
    const contentWidth = contentWRef.current;
    if (viewport <= 0 || contentWidth <= 0) return false;
    let x = OPTIONS_PADDING_X;
    for (const option of options) {
      const width = widthsRef.current[option];
      if (width == null) return false;
      if (option === key) {
        const maxX = Math.max(0, contentWidth - viewport);
        const target = Math.min(maxX, Math.max(0, x + OPTION_MARGIN_X + width / 2 - viewport / 2));
        scrollRef.current?.scrollTo({ x: target, animated });
        scrolledKeyRef.current = key;
        return true;
      }
      x += OPTION_MARGIN_X * 2 + width;
    }
    return false;
  };

  useEffect(() => {
    scrolledKeyRef.current = null;
    scrollSelectedIntoView(false);
  }, [mode, selectedKey]);

  const onOptionLayout = (key: string) => (event: LayoutChangeEvent) => {
    widthsRef.current[key] = event.nativeEvent.layout.width;
    if (scrolledKeyRef.current !== selectedKeyRef.current) scrollSelectedIntoView(false);
  };

  const onStripLayout = (event: LayoutChangeEvent) => {
    viewportWRef.current = event.nativeEvent.layout.width;
    if (scrolledKeyRef.current !== selectedKeyRef.current) scrollSelectedIntoView(false);
  };

  const onContentSizeChange = (width: number) => {
    contentWRef.current = width;
    if (scrolledKeyRef.current !== selectedKeyRef.current) scrollSelectedIntoView(false);
  };

  const optionLabel = (internal: string) =>
    mode === 'Day'
      ? displayDayFilterLabel(internal, content)
      : displayMonthFilterLabel(internal, language, content);

  const selectOption = (internal: string) => {
    if (mode === 'Day') onSelectDay(internal);
    else onSelectMonth(internal);
  };

  const nextMode: FilterMode = mode === 'Day' ? 'Month' : 'Day';

  return (
    <View style={styles.bar}>
      <Pressable
        onPress={() => onSelectMode(nextMode)}
        style={({ pressed }) => [styles.modeButton, pressed && styles.modeButtonPressed]}
        accessibilityRole="button"
        accessibilityLabel={nextMode === 'Day' ? content.timeFilterDay : content.timeFilterMonth}
      >
        <View style={styles.iconStack}>
          <Ionicons
            name="time-outline"
            size={16}
            color="#ffffff"
            style={[styles.iconBase, mode === 'Day' ? styles.iconFront : styles.iconBehind]}
          />
          <Ionicons
            name="calendar-outline"
            size={16}
            color="#ffffff"
            style={[styles.iconBase, mode === 'Month' ? styles.iconFront : styles.iconBehind]}
          />
        </View>
      </Pressable>
      <View style={styles.optionsSlot}>
        <ScrollView
          key={mode}
          ref={scrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          onLayout={onStripLayout}
          onContentSizeChange={onContentSizeChange}
          contentContainerStyle={[styles.optionsContent, loading && styles.optionsContentLoading]}
        >
          {options.map((option) => {
            const selected = option === selectedKey;
            const label = optionLabel(option);
            return (
              <Pressable
                key={option}
                onPress={() => selectOption(option)}
                onLayout={onOptionLayout(option)}
                style={({ pressed }) => [
                  styles.option,
                  selected ? styles.optionSelected : styles.optionIdle,
                  pressed && !selected && styles.pressed,
                ]}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityLabel={label}
              >
                <Text numberOfLines={1} style={[styles.optionLabel, selected && styles.optionLabelSelected]}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
      {loading ? (
        <View style={styles.spinner} pointerEvents="none">
          <ActivityIndicator size="small" color="#475569" />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    height: MAP_DATE_FILTER_BAR_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
  modeButton: {
    width: '10%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  modeButtonPressed: {
    backgroundColor: 'rgba(15, 23, 42, 0.28)',
  },
  iconStack: {
    width: 26,
    height: 26,
  },
  iconBase: {
    position: 'absolute',
  },
  iconFront: {
    top: 1,
    left: 1,
    zIndex: 2,
    opacity: 1,
  },
  iconBehind: {
    top: 9,
    left: 9,
    zIndex: 1,
    opacity: 0.45,
  },
  optionsSlot: {
    width: '90%',
    height: '100%',
    justifyContent: 'center',
  },
  optionsContent: {
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  optionsContentLoading: {
    paddingRight: 40,
  },
  option: {
    height: 32,
    paddingHorizontal: 12,
    marginHorizontal: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionIdle: {
    opacity: 0.38,
  },
  optionSelected: {
    opacity: 1,
  },
  optionLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  optionLabelSelected: {
    fontWeight: '800',
    color: '#0f172a',
  },
  pressed: {
    opacity: 0.72,
  },
  spinner: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: 36,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.82)',
  },
});
