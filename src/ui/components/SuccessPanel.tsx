import { Check } from '@/ui/icons';
import { useEffect } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import { springTo, useReducedMotion } from '@/ui/motion';
import { useTheme } from '@/ui/theme';

import { PillButton } from './PillButton';
import { Text } from './Text';

export type SuccessPanelProps = {
  /** Factual headline, already translated, e.g. the "session logged" line. */
  title: string;
  /** One or two plain sentences, already translated. */
  body: string;
  actionLabel: string;
  onAction: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

const RING_SIZE = 112;
const CIRCLE_SIZE = 80;

/**
 * The full-lime confirmation panel. One of the few places `bgInverse` is
 * allowed; everything on it uses `textOnAccent`.
 */
export function SuccessPanel({
  title,
  body,
  actionLabel,
  onAction,
  style,
  testID = 'success-panel',
}: SuccessPanelProps) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  // Starts at rest when motion is reduced, so nothing moves at all.
  const scale = useSharedValue(reduced ? 1 : 0.6);

  useEffect(() => {
    scale.set(springTo(1, reduced));
  }, [scale, reduced]);

  const checkStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  return (
    <View
      testID={testID}
      style={[
        {
          backgroundColor: theme.colors.bgInverse,
          borderRadius: theme.radius.sheet,
          padding: theme.spacing.s32,
          alignItems: 'center',
          gap: theme.spacing.s16,
        },
        style,
      ]}>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{
          width: RING_SIZE,
          height: RING_SIZE,
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        {/* Soft ring: a dark tint over the lime. */}
        <View
          style={{
            position: 'absolute',
            width: RING_SIZE,
            height: RING_SIZE,
            borderRadius: theme.radius.pill,
            backgroundColor: theme.colors.onAccentSoft,
          }}
        />
        <Animated.View
          testID={`${testID}-check`}
          style={[
            {
              width: CIRCLE_SIZE,
              height: CIRCLE_SIZE,
              borderRadius: theme.radius.pill,
              backgroundColor: theme.colors.textOnAccent,
              alignItems: 'center',
              justifyContent: 'center',
            },
            checkStyle,
          ]}>
          <Check size={40} strokeWidth={2.5} color={theme.colors.accent} />
        </Animated.View>
      </View>

      <Text variant="title" tone="onAccent" style={{ textAlign: 'center' }}>
        {title}
      </Text>
      <Text variant="body" tone="onAccent" style={{ textAlign: 'center' }}>
        {body}
      </Text>

      <PillButton
        testID={`${testID}-action`}
        variant="inverse"
        label={actionLabel}
        onPress={onAction}
        style={{ alignSelf: 'stretch', marginTop: theme.spacing.s8 }}
      />
    </View>
  );
}
