/**
 * PM2.5 sources under the Section 1 copy.
 *
 * Photos of a factory, a Celica, and a wildfire sit at staggered heights.
 * Smoke leaves the stack, the tailpipe, and the fire, gathers into a haze,
 * then thins out inside this frame so it dies before the paragraphs above.
 */
import { useEffect } from 'react';

import { useAppLanguage } from '../../contexts/LanguageProvider';
import { pmSourceIllustrationA11y } from '../../lib/education/educationContent';
import { AccessibilityInfo, Image, StyleSheet, View, type ImageStyle } from 'react-native';
import Animated, {
  useAnimatedProps,
  useFrameCallback,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

const STAGE_W = 360;
const STAGE_H = 190;
/** Shared haze the three plumes gather into. */
const CLOUD_X = 176;
const CLOUD_Y = 38;
/** Seconds for one puff to leave its source, join the haze, and vanish. */
const LIFE_SEC = 9.2;

const FACTORY = { left: 12, top: 104, width: 83, height: 71 };
const CELICA = { left: 127, top: 128, width: 109, height: 59 };
const WILDFIRE = { left: 268, top: 93, width: 80, height: 74 };

/** Top of the factory stack. */
const FACTORY_MOUTH = { x: FACTORY.left + FACTORY.width * 0.52, y: FACTORY.top + FACTORY.height * 0.04 };
/** Rear bumper of the Celica, where the exhaust leaves. */
const TAILPIPE_MOUTH = { x: CELICA.left + CELICA.width * 0.07, y: CELICA.top + CELICA.height * 0.68 };
/** Tip of the wildfire column. */
const TREE_TIPS = [
  { x: WILDFIRE.left + WILDFIRE.width * 0.5, y: WILDFIRE.top + WILDFIRE.height * 0.03 },
  { x: WILDFIRE.left + WILDFIRE.width * 0.36, y: WILDFIRE.top + WILDFIRE.height * 0.1 },
  { x: WILDFIRE.left + WILDFIRE.width * 0.66, y: WILDFIRE.top + WILDFIRE.height * 0.12 },
] as const;

type Mouth = { x: number; y: number };

type SmokeSource = {
  mouths: readonly Mouth[];
  kickX: number;
  kickY: number;
  ctrlX: number;
  ctrlY: number;
  /** -1 factory side, 0 Celica, 1 wildfire side. */
  side: -1 | 0 | 1;
};

type Puff = {
  key: string;
  sourceX: number;
  sourceY: number;
  kickX: number;
  kickY: number;
  ctrlX: number;
  ctrlY: number;
  phase: number;
  slotAngle: number;
  slotRadius: number;
  side: number;
  size: number;
  wobble: number;
  speed: number;
  opacityScale: number;
};

const SOURCES: readonly SmokeSource[] = [
  {
    mouths: [FACTORY_MOUTH],
    kickX: 2,
    kickY: -12,
    ctrlX: 72,
    ctrlY: 68,
    side: -1,
  },
  {
    mouths: [TAILPIPE_MOUTH],
    kickX: -10,
    kickY: -6,
    ctrlX: 108,
    ctrlY: 118,
    side: 0,
  },
  {
    mouths: TREE_TIPS,
    kickX: -2,
    kickY: -8,
    ctrlX: 230,
    ctrlY: 48,
    side: 1,
  },
];

const PUFFS_PER_SOURCE = 16;

function buildPuffs(): Puff[] {
  const puffs: Puff[] = [];
  SOURCES.forEach((source, sourceIndex) => {
    for (let i = 0; i < PUFFS_PER_SOURCE; i += 1) {
      const mouth = source.mouths[i % source.mouths.length];
      const n = sourceIndex * PUFFS_PER_SOURCE + i;
      const stackColumn = source.side === -1;
      puffs.push({
        key: `puff-${n}`,
        sourceX: mouth.x + ((i % 5) - 2) * (stackColumn ? 0.6 : 1.2),
        sourceY: mouth.y + (i % 3) * 0.6,
        kickX: source.kickX + (source.side === 1 ? ((i % 3) - 1) * 2 : 0),
        kickY: source.kickY,
        ctrlX: source.ctrlX + (mouth.x - source.mouths[0].x) * 0.35,
        ctrlY: source.ctrlY,
        phase: (i * 0.137 + sourceIndex * 0.41) % 1,
        slotAngle: i * 2.399963 + sourceIndex * 0.85,
        slotRadius: 0.35 + (i % 7) * 0.09,
        side: source.side,
        size: 11 + (i % 4) * 2 + (i % 5 === 0 ? 4 : 0),
        wobble: n * 1.37,
        speed: 0.86 + (i % 5) * 0.05,
        opacityScale: 0.55 + (i % 4) * 0.08,
      });
    }
  });
  puffs.sort((a, b) => b.size - a.size);
  return puffs;
}

const PUFFS = buildPuffs();

type PuffFrame = {
  cx: number;
  cy: number;
  r: number;
  fillOpacity: number;
};

function puffFrame(
  time: number,
  reduced: number,
  sourceX: number,
  sourceY: number,
  kickX: number,
  kickY: number,
  ctrlX: number,
  ctrlY: number,
  phase: number,
  slotAngle: number,
  slotRadius: number,
  side: number,
  size: number,
  wobble: number,
  speed: number,
  opacityScale: number,
): PuffFrame {
  'worklet';
  const entryX = CLOUD_X + side * (14 + slotRadius * 18) + Math.cos(slotAngle) * 12;
  const entryY = CLOUD_Y + Math.sin(slotAngle) * (5 + slotRadius * 10);
  const mixedX = CLOUD_X + Math.cos(slotAngle + 0.5) * (20 + slotRadius * 26);
  const mixedY = CLOUD_Y + Math.sin(slotAngle + 0.5) * (7 + slotRadius * 10);

  if (reduced === 1) {
    return { cx: mixedX, cy: mixedY, r: size * 1.8, fillOpacity: opacityScale * 0.7 };
  }

  const turns = (time * speed) / LIFE_SEC + phase;
  const t = turns - Math.floor(turns);
  const wind = Math.sin(time * 0.42 + wobble) * 3.4 + Math.sin(time * 1.05 + slotAngle) * 1.6;

  let x = sourceX;
  let y = sourceY;
  let radius = size;
  let fade = 0;

  if (t < 0.44) {
    const u = t / 0.44;
    const travel = Math.pow(u, 0.82);
    if (travel < 0.2) {
      const k = travel / 0.2;
      x = sourceX + kickX * k;
      y = sourceY + kickY * k;
    } else {
      const e = (travel - 0.2) / 0.8;
      const x0 = sourceX + kickX;
      const y0 = sourceY + kickY;
      const remain = 1 - e;
      x = remain * remain * x0 + 2 * remain * e * ctrlX + e * e * entryX;
      y = remain * remain * y0 + 2 * remain * e * ctrlY + e * e * entryY;
      x += Math.sin(time * 1.5 + wobble) * 1.6 * e;
    }
    x += wind * travel * 0.2;
    // Exhaust stays behind the Celica until it has climbed over the roof.
    if (side === 0 && y > 136 && x > 133) x = 133;
    radius = size * (0.42 + travel * 0.5);
    fade = Math.min(1, travel / 0.05);
  } else if (t < 0.78) {
    const u = (t - 0.44) / 0.34;
    const gather = u * u * (3 - 2 * u);
    x =
      entryX +
      (mixedX - entryX) * gather +
      Math.sin(time * 0.85 + wobble) * (4 * (1 - gather * 0.35));
    y =
      entryY +
      (mixedY - entryY) * gather +
      Math.cos(time * 0.7 + wobble) * (2.4 * (1 - gather * 0.35));
    x += wind * 0.4;
    radius = size * (1.35 + gather * 0.85);
    fade = 0.9;
  } else {
    const u = (t - 0.78) / 0.22;
    const spread = u * (0.45 + 0.55 * u);
    const dx = mixedX - CLOUD_X;
    const dy = mixedY - CLOUD_Y;
    x = mixedX + dx * spread * 0.7 + wind * (0.35 + u * 0.6);
    y = mixedY - spread * 22 + dy * spread * 0.15;
    radius = size * (1.9 + spread * 0.9);
    fade = 0.9 * Math.pow(1 - u, 1.15);
  }

  if (y < 18) {
    fade *= Math.max(0, (y - 4) / 14);
  }

  return { cx: x, cy: y, r: Math.max(0.5, radius), fillOpacity: Math.max(0, fade * opacityScale) };
}

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

function frameStyle(left: number, top: number, width: number, height: number): ImageStyle {
  return {
    position: 'absolute',
    left: `${(left / STAGE_W) * 100}%`,
    top: `${(top / STAGE_H) * 100}%`,
    width: `${(width / STAGE_W) * 100}%`,
    height: `${(height / STAGE_H) * 100}%`,
  } as ImageStyle;
}

function SmokePuff({
  clock,
  reduced,
  puff,
}: {
  clock: SharedValue<number>;
  reduced: SharedValue<number>;
  puff: Puff;
}) {
  const {
    sourceX,
    sourceY,
    kickX,
    kickY,
    ctrlX,
    ctrlY,
    phase,
    slotAngle,
    slotRadius,
    side,
    size,
    wobble,
    speed,
    opacityScale,
  } = puff;

  const animatedProps = useAnimatedProps(() =>
    puffFrame(
      clock.value,
      reduced.value,
      sourceX,
      sourceY,
      kickX,
      kickY,
      ctrlX,
      ctrlY,
      phase,
      slotAngle,
      slotRadius,
      side,
      size,
      wobble,
      speed,
      opacityScale,
    ),
  );

  return (
    <AnimatedCircle
      cx={sourceX}
      cy={sourceY}
      r={size}
      fill="url(#pmSmoke)"
      fillOpacity={0}
      animatedProps={animatedProps}
    />
  );
}

export function PmSourceIllustration() {
  const clock = useSharedValue(0);
  const reduced = useSharedValue(0);

  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (mounted) reduced.value = enabled ? 1 : 0;
    });
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      reduced.value = enabled ? 1 : 0;
    });
    return () => {
      mounted = false;
      sub.remove();
    };
  }, [reduced]);

  useFrameCallback((frame) => {
    if (reduced.value === 1) return;
    const dt = frame.timeSincePreviousFrame;
    if (dt == null || dt <= 0 || dt > 64) return;
    clock.value += dt / 1000;
  });

  const { language } = useAppLanguage();

  return (
    <View
      style={styles.wrap}
      pointerEvents="none"
      accessibilityRole="image"
      accessibilityLabel={pmSourceIllustrationA11y[language]}
    >
      <Image source={require('../../assets/education/pm-factory.png')} style={frameStyle(FACTORY.left, FACTORY.top, FACTORY.width, FACTORY.height)} resizeMode="contain" />
      <Image source={require('../../assets/education/pm-celica.png')} style={frameStyle(CELICA.left, CELICA.top, CELICA.width, CELICA.height)} resizeMode="contain" />
      <Image source={require('../../assets/education/pm-wildfire.png')} style={frameStyle(WILDFIRE.left, WILDFIRE.top, WILDFIRE.width, WILDFIRE.height)} resizeMode="contain" />
      <Svg width="100%" height="100%" viewBox={`0 0 ${STAGE_W} ${STAGE_H}`} style={styles.smoke}>
        <Defs>
          <RadialGradient id="pmSmoke" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#64748b" stopOpacity={0.7} />
            <Stop offset="0.42" stopColor="#94a3b8" stopOpacity={0.28} />
            <Stop offset="1" stopColor="#e2e8f0" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        {PUFFS.map((puff) => (
          <SmokePuff key={puff.key} clock={clock} reduced={reduced} puff={puff} />
        ))}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    aspectRatio: STAGE_W / STAGE_H,
    overflow: 'hidden',
    marginTop: 0,
  },
  smoke: {
    ...StyleSheet.absoluteFillObject,
  },
});
