/**
 * Short confirmation shown after ticking something off on Today: what was
 * logged, what it earned, and an undo while it is still on screen.
 */
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import { Text } from '@/ui/components';
import { Check } from '@/ui/icons';
import { springTo, useReducedMotion } from '@/ui/motion';
import { useTheme } from '@/ui/theme';

export const ACTION_TOAST_MS = 4000;

export type ActionToastContent = {
  /** Changes for every new toast, so repeated actions restart the timer. */
  key: number;
  /** Already translated. */
  message: string;
  /** Points earned, or 0 for actions that earn nothing. */
  points: number;
  onUndo?: () => void;
};

export type ActionToastProps = {
  toast: ActionToastContent | null;
  onDismiss: () => void;
  testID?: string;
};

export function ActionToast({ toast, onDismiss, testID = 'action-toast' }: ActionToastProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  const offset = useSharedValue(0);
  const toastKey = toast?.key ?? null;

  useEffect(() => {
    if (toastKey === null) return;
    offset.set(reduced ? 0 : 24);
    offset.set(springTo(0, reduced));
    const timer = setTimeout(onDismiss, ACTION_TOAST_MS);
    return () => clearTimeout(timer);
  }, [toastKey, onDismiss, offset, reduced]);

  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ translateY: offset.get() }] }));

  if (!toast) return null;

  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: theme.spacing.s16,
        right: theme.spacing.s16,
        bottom: theme.spacing.s16,
        alignItems: 'center',
      }}>
      <Animated.View
        testID={testID}
        accessibilityLiveRegion="polite"
        style={[
          {
            flexDirection: 'row',
            alignItems: 'center',
            gap: theme.spacing.s12,
            maxWidth: 520,
            width: '100%',
            paddingVertical: theme.spacing.s12,
            paddingHorizontal: theme.spacing.s16,
            borderRadius: theme.radius.inner,
            backgroundColor: theme.colors.bgInverse,
          },
          animatedStyle,
        ]}>
        <Check size={20} color={theme.colors.textOnAccent} />
        <Text tone="onAccent" style={{ flex: 1 }} numberOfLines={2}>
          {toast.message}
        </Text>
        {toast.points > 0 ? (
          <Text
            testID={`${testID}-points`}
            variant="bodyStrong"
            tone="onAccent">
            {t('missions.points', { points: toast.points })}
          </Text>
        ) : null}
        {toast.onUndo ? (
          <Pressable
            testID={`${testID}-undo`}
            accessibilityRole="button"
            accessibilityLabel={t('today.toast.undo')}
            hitSlop={12}
            onPress={() => {
              toast.onUndo?.();
              onDismiss();
            }}>
            <Text variant="bodyStrong" tone="onAccent" style={{ textDecorationLine: 'underline' }}>
              {t('today.toast.undo')}
            </Text>
          </Pressable>
        ) : null}
      </Animated.View>
    </View>
  );
}
