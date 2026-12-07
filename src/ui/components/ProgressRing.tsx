import { useEffect, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedProps, useSharedValue } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { clamp01, timingTo, useReducedMotion } from '@/ui/motion';
import { useTheme } from '@/ui/theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export type ProgressRingItem = {
  /** Fraction complete, 0-1. Values outside the range are clamped. */
  value: number;
  /** What this ring measures, for screen readers. */
  accessibilityLabel: string;
};

export type ProgressRingProps = {
  /** One to three concentric rings, outermost first. Extra entries are ignored. */
  rings: readonly ProgressRingItem[];
  /** Outer diameter. */
  size?: number;
  /** Stroke thickness of each ring. */
  strokeWidth?: number;
  /** Content drawn in the centre, e.g. a StatNumber. */
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

const MAX_RINGS = 3;

type RingProps = {
  size: number;
  radius: number;
  strokeWidth: number;
  value: number;
  trackColor: string;
  strokeColor: string;
  reduced: boolean;
  testID: string;
};

function Ring({ size, radius, strokeWidth, value, trackColor, strokeColor, reduced, testID }: RingProps) {
  const circumference = 2 * Math.PI * radius;
  const fraction = useSharedValue(value);

  useEffect(() => {
    fraction.set(timingTo(value, reduced, 'slow'));
  }, [fraction, value, reduced]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - fraction.get()),
  }));

  const centre = size / 2;
  return (
    <>
      <Circle
        cx={centre}
        cy={centre}
        r={radius}
        stroke={trackColor}
        strokeWidth={strokeWidth}
        fill="none"
      />
      <AnimatedCircle
        testID={testID}
        cx={centre}
        cy={centre}
        r={radius}
        stroke={strokeColor}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeDasharray={`${circumference} ${circumference}`}
        fill="none"
        // Start at 12 o'clock.
        transform={`rotate(-90 ${centre} ${centre})`}
        animatedProps={animatedProps}
      />
    </>
  );
}

export function ProgressRing({
  rings,
  size = 120,
  strokeWidth = 10,
  children,
  style,
  testID = 'progress-ring',
}: ProgressRingProps) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const shown = rings.slice(0, MAX_RINGS);
  const gap = theme.spacing.s4;

  // A lime stroke is about 1.1:1 on a white card, so light uses the darkened
  // accent for strokes; dark uses the lime fill colour.
  const strokeColor = theme.colors.accentStroke;

  return (
    <View testID={testID} style={[{ width: size, height: size }, style]}>
      <Svg width={size} height={size}>
        {shown.map((ring, index) => (
          <Ring
            key={index}
            testID={`${testID}-ring-${index}`}
            size={size}
            radius={(size - strokeWidth) / 2 - index * (strokeWidth + gap)}
            strokeWidth={strokeWidth}
            value={clamp01(ring.value)}
            trackColor={theme.colors.track}
            strokeColor={strokeColor}
            reduced={reduced}
          />
        ))}
      </Svg>

      {/* One screen-reader element per ring; the drawing itself is decorative. */}
      {shown.map((ring, index) => (
        <View
          key={index}
          testID={`${testID}-value-${index}`}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={ring.accessibilityLabel}
          accessibilityValue={{ min: 0, max: 100, now: Math.round(clamp01(ring.value) * 100) }}
          style={{ position: 'absolute', top: 0, left: 0, width: size, height: size / shown.length }}
          pointerEvents="none"
        />
      ))}

      {children ? (
        <View
          pointerEvents="box-none"
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: size,
            height: size,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          {children}
        </View>
      ) : null}
    </View>
  );
}
