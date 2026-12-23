/**
 * Root-shell EN/ES pill: floats at the top-right of the app, above every tab.
 * Tap toggles the language; the thumb slides between the two labels.
 */
import { useCallback, useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppLanguage } from '../../contexts/LanguageProvider';
import { type AppLanguage, appLanguageToggleLabels } from '../../contexts/appLanguage';

/** Gap between the safe-area top and the floating pill. */
export const GLOBAL_LANGUAGE_SWITCH_TOP_GAP = 8;
/** Outer height of the pill (padding + label row + border). */
export const GLOBAL_LANGUAGE_SWITCH_PILL_HEIGHT = 36;
/** Gap kept under the pill so top-right controls are not covered. */
export const GLOBAL_LANGUAGE_SWITCH_BELOW_GAP = 10;
/**
 * Extra space below the safe area that top-right UI should leave clear
 * for this floating pill.
 */
export const GLOBAL_LANGUAGE_SWITCH_CLEARANCE =
  GLOBAL_LANGUAGE_SWITCH_TOP_GAP +
  GLOBAL_LANGUAGE_SWITCH_PILL_HEIGHT +
  GLOBAL_LANGUAGE_SWITCH_BELOW_GAP;

const TRACK_PADDING = 3;
const TRACK_BORDER_WIDTH = 1;
const SEGMENT_WIDTH = 64;
/** Outer width of the EN/ES pill, used to park the Mapbox info button beside it. */
export const GLOBAL_LANGUAGE_SWITCH_PILL_WIDTH =
  SEGMENT_WIDTH * 2 + TRACK_PADDING * 2 + TRACK_BORDER_WIDTH * 2;
const SEGMENT_ROW_HEIGHT =
  GLOBAL_LANGUAGE_SWITCH_PILL_HEIGHT - TRACK_PADDING * 2 - TRACK_BORDER_WIDTH * 2;
const THUMB_SLIDE_MS = 220;

type Segment = {
  language: AppLanguage;
  flag: string;
  code: string;
};

/** Horizontal pill labels (flag + code) for each supported locale. */
const segments: Segment[] = [
  { language: 'en', flag: '🇺🇸', code: 'EN' },
  { language: 'es', flag: '🇲🇽', code: 'ES' },
];

/** Mounts only after the saved language is known, so the thumb starts on the right side. */
function LanguagePill() {
  const insets = useSafeAreaInsets();
  const { language, setLanguage } = useAppLanguage();
  const selectedIndex = language === 'en' ? 0 : 1;
  const slideX = useSharedValue(selectedIndex * SEGMENT_WIDTH);
  const lastIndex = useRef(selectedIndex);

  useEffect(() => {
    if (lastIndex.current === selectedIndex) return;
    lastIndex.current = selectedIndex;
    slideX.value = withTiming(selectedIndex * SEGMENT_WIDTH, {
      duration: THUMB_SLIDE_MS,
      easing: Easing.out(Easing.cubic),
    });
  }, [selectedIndex, slideX]);

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: slideX.value }],
  }));

  const toggleLanguage = useCallback(() => {
    setLanguage(language === 'en' ? 'es' : 'en');
  }, [language, setLanguage]);

  return (
    <View
      style={[
        styles.host,
        {
          top: insets.top + GLOBAL_LANGUAGE_SWITCH_TOP_GAP,
          right: Math.max(insets.right, 0) + 8,
        },
      ]}
      pointerEvents="box-none"
    >
      <Pressable
        onPress={toggleLanguage}
        style={({ pressed }) => [styles.track, pressed && styles.trackPressed]}
        accessibilityRole="button"
        accessibilityLabel={
          language === 'es'
            ? `${appLanguageToggleLabels[language]}. Toca para cambiar el idioma.`
            : `${appLanguageToggleLabels[language]}. Tap to switch language.`
        }
        accessibilityHint={
          language === 'es'
            ? 'Cambia entre English y Español'
            : 'Switches between English and Español'
        }
      >
        <View style={styles.row}>
          <Animated.View style={[styles.thumb, thumbStyle]} pointerEvents="none" />
          {segments.map((segment) => {
            const selected = language === segment.language;
            return (
              <View
                key={segment.language}
                style={[styles.segment, !selected && styles.segmentUnselected]}
                pointerEvents="none"
              >
                <Text style={styles.flag}>{segment.flag}</Text>
                <Text style={[styles.code, selected && styles.codeSelected]}>{segment.code}</Text>
              </View>
            );
          })}
        </View>
      </Pressable>
    </View>
  );
}

/** Tap-to-toggle pill; hidden until the persisted language preference is loaded. */
export function GlobalLanguageSwitch() {
  const { isReady } = useAppLanguage();
  if (!isReady) return null;
  return <LanguagePill />;
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    zIndex: 400,
    elevation: 24,
  },
  track: {
    borderRadius: 999,
    borderWidth: TRACK_BORDER_WIDTH,
    borderColor: '#ffffff',
    backgroundColor: 'rgba(226, 232, 240, 0.96)',
    padding: TRACK_PADDING,
    shadowColor: '#0f172a',
    shadowOpacity: 0.18,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 8,
  },
  trackPressed: {
    opacity: 0.92,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'stretch',
    height: SEGMENT_ROW_HEIGHT,
  },
  thumb: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: SEGMENT_WIDTH,
    borderRadius: 999,
    backgroundColor: '#ffffff',
  },
  segment: {
    width: SEGMENT_WIDTH,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    zIndex: 1,
  },
  segmentUnselected: {
    opacity: 0.48,
  },
  flag: {
    fontSize: 13,
    lineHeight: 16,
  },
  code: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
    letterSpacing: 0.3,
  },
  codeSelected: {
    color: '#0f172a',
    fontWeight: '800',
  },
});
