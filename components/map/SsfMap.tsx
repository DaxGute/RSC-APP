/**
 * Map tab entry: picks Mapbox implementation or Expo Go fallback at load time.
 * Also exports top-left map chrome (Alert, zoom) shared with model projection.
 */
import { Ionicons } from '@expo/vector-icons';
import { forwardRef, useImperativeHandle, useState } from 'react';
import { NativeModules, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppLanguage } from '../../contexts/LanguageProvider';
import { mapScreenContent } from '../../lib/map/mapScreenContent';
import {
  GLOBAL_LANGUAGE_SWITCH_PILL_HEIGHT,
  GLOBAL_LANGUAGE_SWITCH_TOP_GAP,
} from '../shell/GlobalLanguageSwitch';
import type { SsfMapHandle, SsfMapProps } from './SsfMapMapbox';

export type { MapSelectDetail, SsfMapHandle, SsfMapProps } from './SsfMapMapbox';

/** True when @rnmapbox/maps native module is linked (dev build), not in Expo Go. */
function isMapboxNativeAvailable(): boolean {
  return NativeModules.RNMBXModule != null;
}

/** Expo Go placeholder; same ref API as SsfMapMapbox with no-op camera/zoom. */
const SsfMapExpoGoFallback = forwardRef<SsfMapHandle, SsfMapProps>(function SsfMapExpoGoFallback(_props, ref) {
  useImperativeHandle(ref, () => ({
    focusCoordinate: () => {},
    zoomIn: () => {},
    zoomOut: () => {},
  }));

  return (
    <View style={fallbackStyles.root}>
      <Text style={fallbackStyles.title}>Map needs a development build</Text>
      <Text style={fallbackStyles.body}>
        @rnmapbox/maps does not run in Expo Go. From the project root, run:{'\n\n'}
        npx expo prebuild{'\n'}
        npx expo run:ios{'\n'}
        npx expo run:android
      </Text>
    </View>
  );
});

/** Dynamic require avoids bundling @rnmapbox/maps when native module is absent. */
/** Mapbox when native module is present; otherwise Expo Go fallback with the same ref API. */
export const SsfMap = isMapboxNativeAvailable()
  ? require('./SsfMapMapbox').SsfMap
  : SsfMapExpoGoFallback;

/** Top-left overlay buttons; zoom handlers optional (hidden when both are omitted). */
export type MapScaleActionsProps = {
  onNotificationPress?: () => void;
  onModelingPress?: () => void;
  onZoomIn?: () => void;
  onZoomOut?: () => void;
  canZoomIn?: boolean;
  canZoomOut?: boolean;
  /** When set, used instead of safe-area-based top offset (nested map panels). */
  overlayTop?: number;
  /** Reports the Alert pill width so the Mapbox logo can sit beside it. */
  onAlertWidthChange?: (width: number) => void;
};

/** Alert pill matches the language toggle. Zoom is that same pill turned on its side. */
const ALERT_PILL_HEIGHT = GLOBAL_LANGUAGE_SWITCH_PILL_HEIGHT;

/** Alert, Model, and zoom controls overlaid on SsfMap / model projection maps. */
export function MapScaleActions({
  onNotificationPress,
  onModelingPress,
  onZoomIn,
  onZoomOut,
  canZoomIn = true,
  canZoomOut = true,
  overlayTop,
  onAlertWidthChange,
}: MapScaleActionsProps) {
  const { language } = useAppLanguage();
  const content = mapScreenContent[language];
  const insets = useSafeAreaInsets();
  const [alertBox, setAlertBox] = useState<{ width: number; height: number } | null>(null);
  const showZoom = onZoomIn != null && onZoomOut != null;
  const showActions = onNotificationPress != null || onModelingPress != null || showZoom;
  if (!showActions) return null;

  const zoomWidth = alertBox?.height ?? ALERT_PILL_HEIGHT;
  const zoomHeight = alertBox?.width ?? ALERT_PILL_HEIGHT * 2;

  return (
    <View
      pointerEvents="box-none"
      style={[
        scaleStyles.wrap,
        {
          top: overlayTop ?? insets.top + GLOBAL_LANGUAGE_SWITCH_TOP_GAP,
          left: 8,
        },
      ]}
    >
      {onNotificationPress ? (
        <Pressable
          onPress={onNotificationPress}
          onLayout={(event) => {
            const { width, height } = event.nativeEvent.layout;
            setAlertBox((prev) =>
              prev && prev.width === width && prev.height === height ? prev : { width, height },
            );
            onAlertWidthChange?.(width);
          }}
          style={({ pressed }) => [scaleStyles.actionBtn, pressed && scaleStyles.actionBtnPressed]}
          accessibilityRole="button"
          accessibilityLabel={content.mapAlertButtonA11y}
        >
          <Ionicons name="notifications-outline" size={18} color="#1f2937" />
          <Text style={scaleStyles.actionLabel} numberOfLines={1}>
            {content.mapAlertButton}
          </Text>
        </Pressable>
      ) : null}
      {onModelingPress ? (
        <Pressable
          onPress={onModelingPress}
          style={({ pressed }) => [scaleStyles.actionBtn, pressed && scaleStyles.actionBtnPressed]}
          accessibilityRole="button"
          accessibilityLabel={content.mapModelButtonA11y}
        >
          <Ionicons name="layers-outline" size={18} color="#1f2937" />
          <Text style={scaleStyles.actionLabel} numberOfLines={1}>
            {content.mapModelButton}
          </Text>
        </Pressable>
      ) : null}
      {showZoom ? (
        <View style={[scaleStyles.zoomShadow, { width: zoomWidth, height: zoomHeight }]}>
          <View style={scaleStyles.zoomClip}>
            <Pressable
              onPress={onZoomIn}
              disabled={!canZoomIn}
              style={({ pressed }) => [
                scaleStyles.zoomPillHalf,
                !canZoomIn && scaleStyles.zoomPillHalfDisabled,
                pressed && canZoomIn && scaleStyles.zoomPillHalfPressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel={content.zoomInA11y}
            >
              <Ionicons name="add" size={18} color={canZoomIn ? '#1f2937' : '#94a3b8'} />
            </Pressable>
            <View style={scaleStyles.zoomPillDivider} />
            <Pressable
              onPress={onZoomOut}
              disabled={!canZoomOut}
              style={({ pressed }) => [
                scaleStyles.zoomPillHalf,
                !canZoomOut && scaleStyles.zoomPillHalfDisabled,
                pressed && canZoomOut && scaleStyles.zoomPillHalfPressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel={content.zoomOutA11y}
            >
              <Ionicons name="remove" size={18} color={canZoomOut ? '#1f2937' : '#94a3b8'} />
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const fallbackStyles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    backgroundColor: '#e2e8f0',
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0f172a',
    textAlign: 'center',
    marginBottom: 10,
  },
  body: {
    fontSize: 14,
    lineHeight: 22,
    color: '#334155',
    textAlign: 'center',
  },
});

const scaleStyles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    zIndex: 12,
    gap: 6,
    alignItems: 'flex-start',
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: ALERT_PILL_HEIGHT,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.94)',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    shadowColor: '#1e293b',
    shadowOpacity: 0.1,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  actionBtnPressed: {
    opacity: 0.88,
    transform: [{ translateY: 0.5 }],
  },
  actionLabel: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.15,
    color: '#334155',
  },
  zoomShadow: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.94)',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    shadowColor: '#1e293b',
    shadowOpacity: 0.1,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  zoomClip: {
    flex: 1,
    borderRadius: 999,
    overflow: 'hidden',
  },
  zoomPillHalf: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomPillHalfPressed: {
    opacity: 0.88,
    backgroundColor: 'rgba(241,245,249,0.9)',
  },
  zoomPillHalfDisabled: {
    opacity: 0.55,
  },
  zoomPillDivider: {
    height: 1,
    backgroundColor: '#e2e8f0',
    marginHorizontal: 4,
  },
});
