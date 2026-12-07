import type { LucideIcon } from '@/ui/icons';
import { Pressable, View } from 'react-native';

import { useTheme } from '@/ui/theme';

export type IconButtonVariant = 'raised' | 'onImage' | 'round';

export type IconButtonProps = {
  icon: LucideIcon;
  /** Required: an icon-only button has no visible text. Already translated. */
  accessibilityLabel: string;
  onPress?: () => void;
  /** `raised` sits on a card, `onImage` on imagery, `round` on the screen background. */
  variant?: IconButtonVariant;
  disabled?: boolean;
  testID?: string;
};

const VISUAL_SIZE = 40;
const ICON_SIZE = 20;

/**
 * Small rounded-square (or round) icon button. The visible shape is 40pt; the
 * pressable area around it is the full minimum touch target.
 */
export function IconButton({
  icon: Icon,
  accessibilityLabel,
  onPress,
  variant = 'raised',
  disabled = false,
  testID,
}: IconButtonProps) {
  const theme = useTheme();

  const fill = {
    raised: theme.colors.bgCardRaised,
    onImage: theme.colors.bgOnImage,
    round: theme.colors.bgCard,
  }[variant];
  const iconColor = variant === 'onImage' ? theme.colors.textOnImage : theme.colors.textPrimary;

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      style={{
        width: theme.minTouchTarget,
        height: theme.minTouchTarget,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      {({ pressed }) => (
        <View
          style={{
            width: VISUAL_SIZE,
            height: VISUAL_SIZE,
            borderRadius: variant === 'round' ? theme.radius.pill : theme.radius.small,
            backgroundColor: fill,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: disabled ? 0.5 : pressed ? 0.7 : 1,
          }}>
          <Icon size={ICON_SIZE} strokeWidth={1.75} color={iconColor} />
        </View>
      )}
    </Pressable>
  );
}
