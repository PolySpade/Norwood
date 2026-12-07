import { useEffect } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import { clamp01, timingTo, useReducedMotion } from '@/ui/motion';
import { useTheme } from '@/ui/theme';

import { Text } from './Text';

export type ProgressBarProps = {
  /** Fraction complete, 0-1. Values outside the range are clamped. */
  value: number;
  /** Small text above the right end, e.g. a percentage formatted by the caller. */
  label?: string;
  /** What the bar measures, for screen readers. */
  accessibilityLabel: string;
  /** Track thickness. Defaults to 8; CountdownOverlay uses a thinner bar. */
  height?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

export function ProgressBar({
  value,
  label,
  accessibilityLabel,
  height = 8,
  style,
  testID = 'progress-bar',
}: ProgressBarProps) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const target = clamp01(value);
  const fraction = useSharedValue(target);

  useEffect(() => {
    fraction.set(timingTo(target, reduced, 'slow'));
  }, [fraction, target, reduced]);

  const fillStyle = useAnimatedStyle(() => ({ width: `${fraction.get() * 100}%` }));

  // In light the lime fill barely differs from a white card, so the fill
  // switches to the darkened accent there.
  const fillColor = theme.colors.accentStroke;

  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(target * 100), text: label }}
      style={[{ gap: theme.spacing.s4 }, style]}>
      {label ? (
        <Text variant="label" tone="secondary" style={{ alignSelf: 'flex-end' }}>
          {label}
        </Text>
      ) : null}
      <View
        style={{
          height,
          borderRadius: theme.radius.pill,
          backgroundColor: theme.colors.track,
          overflow: 'hidden',
        }}>
        <Animated.View
          testID={`${testID}-fill`}
          style={[
            { height: '100%', borderRadius: theme.radius.pill, backgroundColor: fillColor },
            fillStyle,
          ]}
        />
      </View>
    </View>
  );
}
