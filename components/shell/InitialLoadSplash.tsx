/**
 * Root-shell loading overlay shown on the map tab while sensor data is fetched.
 * Appears opaque immediately and fades out only after the parent has painted the next snapshot.
 */
import { useEffect, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, Text, View } from 'react-native';

import { useAppLanguage } from '../../contexts/LanguageProvider';
import type { AppLanguage } from '../../contexts/appLanguage';
import { type MapLoadSource } from '../../lib/shell/mapLoadActivity';
import { LoadSplashWind } from './LoadSplashWind';

type InitialLoadSplashProps = {
  visible: boolean;
  /** Sources in flight. Empty means the overlay is up and the map is being committed. */
  sources: MapLoadSource[];
  /** Fired once the overlay has reached full opacity (instant on the first show). */
  onFullyShown?: () => void;
};

const SOURCE_LABEL: Record<AppLanguage, Record<MapLoadSource, string>> = {
  en: {
    'purple-air': 'PurpleAir',
    clarity: 'Clarity',
    'daily-aqi': 'daily air quality',
  },
  es: {
    'purple-air': 'PurpleAir',
    clarity: 'Clarity',
    'daily-aqi': 'la calidad del aire diaria',
  },
};

function joinList(items: string[], language: AppLanguage): string {
  if (items.length <= 1) return items[0] ?? '';
  if (items.length === 2) {
    return language === 'es' ? `${items[0]} y ${items[1]}` : `${items[0]} and ${items[1]}`;
  }
  const head = items.slice(0, -1).join(', ');
  const tail = items[items.length - 1];
  return language === 'es' ? `${head} y ${tail}` : `${head}, and ${tail}`;
}

function messageFor(sources: MapLoadSource[], language: AppLanguage): string {
  if (sources.length === 0) {
    return language === 'es' ? 'Preparando el mapa' : 'Preparing the map';
  }
  const names = sources.map((source) => SOURCE_LABEL[language][source]);
  const list = joinList(names, language);
  return language === 'es' ? `Obteniendo ${list}` : `Fetching ${list}`;
}

/** Three dots that brighten in sequence. */
function MovingDots() {
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(progress, {
        toValue: 3,
        duration: 900,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [progress]);

  return (
    <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {[0, 1, 2].map((index) => {
        const inputRange = index === 0 ? [0, 0.35, 1, 2, 3] : [0, index, index + 0.35, Math.min(index + 1, 2.7), 3];
        const outputRange = index === 0 ? [1, 0.25, 0.25, 0.25, 0.25] : [0.25, 0.25, 1, 0.25, 0.25];
        const opacity = progress.interpolate({
          inputRange,
          outputRange,
          extrapolate: 'clamp',
        });
        return (
          <Animated.Text key={index} style={[styles.loadingText, styles.dot, { opacity }]}>
            .
          </Animated.Text>
        );
      })}
    </View>
  );
}

/** Full-screen branded splash. Parent decides when it is visible. */
export function InitialLoadSplash({ visible, sources, onFullyShown }: InitialLoadSplashProps) {
  const { language } = useAppLanguage();
  const opacity = useRef(new Animated.Value(visible ? 1 : 0)).current;
  const onFullyShownRef = useRef(onFullyShown);
  onFullyShownRef.current = onFullyShown;
  const wasVisibleRef = useRef(visible);

  // Snap to opaque before paint so the map cannot show through a fade-in.
  if (visible && !wasVisibleRef.current) {
    opacity.stopAnimation();
    opacity.setValue(1);
  }
  wasVisibleRef.current = visible;

  useEffect(() => {
    if (visible) {
      opacity.setValue(1);
      onFullyShownRef.current?.();
      return;
    }
    const fadeOut = Animated.timing(opacity, {
      toValue: 0,
      duration: 220,
      useNativeDriver: true,
    });
    fadeOut.start();
    return () => fadeOut.stop();
  }, [opacity, visible]);

  const message = messageFor(sources, language);

  return (
    <Animated.View
      style={[styles.overlay, { opacity }]}
      pointerEvents={visible ? 'auto' : 'none'}
      accessibilityRole="progressbar"
      accessibilityLabel={`${message}...`}
      accessibilityElementsHidden={!visible}
      importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
    >
      <LoadSplashWind playing={visible} />
      <View style={styles.logoFrame}>
        <Image source={require('../../assets/rise-south-city-logo.png')} style={styles.logo} />
      </View>
      <View style={styles.messageRow}>
        <Text style={[styles.loadingText, styles.messageText]}>{message}</Text>
        {visible ? <MovingDots /> : <View style={styles.dots} />}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 180,
    elevation: 180,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    backgroundColor: '#fbf7fb',
    overflow: 'hidden',
    paddingHorizontal: 28,
  },
  logoFrame: {
    zIndex: 1,
    width: 164,
    height: 164,
    borderRadius: 36,
    overflow: 'hidden',
    backgroundColor: '#ffffff',
  },
  logo: {
    width: 164,
    height: 164,
    borderRadius: 36,
    resizeMode: 'cover',
  },
  messageRow: {
    zIndex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    maxWidth: 320,
  },
  loadingText: {
    fontSize: 14,
    color: '#334155',
    fontWeight: '700',
    textAlign: 'center',
  },
  messageText: {
    flexShrink: 1,
  },
  dots: {
    width: 22,
    flexDirection: 'row',
    marginLeft: 1,
  },
  dot: {
    width: 7,
    textAlign: 'center',
  },
});
