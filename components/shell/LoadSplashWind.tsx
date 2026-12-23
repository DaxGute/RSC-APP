/**
 * Soft, blurred color eddies behind the load splash.
 * Colors are the pastel washes from the Rise South City logo.
 */
import { useEffect, useId, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Defs, Ellipse, FeGaussianBlur, Filter, G } from 'react-native-svg';

type EddySpec = {
  color: string;
  width: number;
  height: number;
  top: number;
  left: number;
  driftX: number;
  driftY: number;
  duration: number;
};

/** Logo pastels: pink, lavender, yellow, and warm peach. */
const EDDIES: EddySpec[] = [
  { color: '#f6b6d6', width: 420, height: 320, top: -80, left: -120, driftX: 64, driftY: 36, duration: 16000 },
  { color: '#e3d0fb', width: 460, height: 360, top: 120, left: 80, driftX: -72, driftY: 48, duration: 20000 },
  { color: '#f8e6a2', width: 400, height: 300, top: 380, left: -90, driftX: 80, driftY: -28, duration: 18000 },
  { color: '#d9c6f6', width: 380, height: 340, top: 40, left: 150, driftX: -48, driftY: 56, duration: 22000 },
  { color: '#f8d4b4', width: 360, height: 280, top: 520, left: 60, driftX: 56, driftY: -40, duration: 17000 },
];

function BlurredEddy({ color, width, height }: { color: string; width: number; height: number }) {
  const rawId = useId().replace(/:/g, '');
  const filterId = `eddy-${rawId}`;
  return (
    <Svg width={width} height={height}>
      <Defs>
        <Filter id={filterId} x="-40%" y="-40%" width="180%" height="180%">
          <FeGaussianBlur stdDeviation="36" />
        </Filter>
      </Defs>
      <G filter={`url(#${filterId})`}>
        <Ellipse cx={width * 0.46} cy={height * 0.48} rx={width * 0.26} ry={height * 0.22} fill={color} fillOpacity={0.85} />
        <Ellipse cx={width * 0.62} cy={height * 0.58} rx={width * 0.18} ry={height * 0.16} fill={color} fillOpacity={0.7} />
      </G>
    </Svg>
  );
}

function MovingEddy({ spec, playing }: { spec: EddySpec; playing: boolean }) {
  const drift = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!playing) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(drift, {
          toValue: 1,
          duration: spec.duration,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(drift, {
          toValue: 0,
          duration: spec.duration,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [drift, playing, spec.duration]);

  const translateX = drift.interpolate({ inputRange: [0, 1], outputRange: [0, spec.driftX] });
  const translateY = drift.interpolate({ inputRange: [0, 1], outputRange: [0, spec.driftY] });
  const scale = drift.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.96, 1.08, 0.98] });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.eddy,
        {
          top: spec.top,
          left: spec.left,
          transform: [{ translateX }, { translateY }, { scale }],
        },
      ]}
    >
      <BlurredEddy color={spec.color} width={spec.width} height={spec.height} />
    </Animated.View>
  );
}

/** Full-bleed drifting color washes. Parent splash clips them. */
export function LoadSplashWind({ playing }: { playing: boolean }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {EDDIES.map((spec) => (
        <MovingEddy key={`${spec.top}:${spec.left}`} spec={spec} playing={playing} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  eddy: {
    position: 'absolute',
  },
});
