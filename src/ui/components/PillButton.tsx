import { ArrowLeft, ArrowRight, type LucideIcon } from '@/ui/icons';
import { Pressable, View, type GestureResponderEvent, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/ui/theme';

import { Text } from './Text';

export type PillButtonVariant = 'primary' | 'secondary' | 'inverse' | 'danger';

export type PillButtonProps = {
  /** Visible text, already translated by the caller. */
  label: string;
  onPress?: (event: GestureResponderEvent) => void;
  /**
   * primary: lime fill, dark label. secondary: raised charcoal fill, accent
   * label. inverse: dark fill, lime label, for use on lime panels only.
   * danger: raised fill, red label, for deleting data.
   */
  variant?: PillButtonVariant;
  leadingIcon?: LucideIcon;
  trailingIcon?: LucideIcon;
  disabled?: boolean;
  /** Shows the busy state to assistive tech and blocks presses. */
  busy?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

const MIN_HEIGHT = 54;
const ICON_SIZE = 20;
const ICON_STROKE = 1.75;

export function PillButton({
  label,
  onPress,
  variant = 'primary',
  leadingIcon: LeadingIcon,
  trailingIcon: TrailingIcon,
  disabled = false,
  busy = false,
  accessibilityLabel,
  accessibilityHint,
  style,
  testID,
}: PillButtonProps) {
  const theme = useTheme();
  const inactive = disabled || busy;

  const fill = {
    primary: theme.colors.accent,
    secondary: theme.colors.bgCardRaised,
    inverse: theme.colors.textOnAccent,
    danger: theme.colors.bgCardRaised,
  }[variant];

  // The inverse label sits on the dark fill, so it uses the lime fill colour
  // in both themes; `accentText` is darkened in light and would not read there.
  const ink = {
    primary: theme.colors.textOnAccent,
    secondary: theme.colors.accentText,
    inverse: theme.colors.accent,
    danger: theme.colors.danger,
  }[variant];

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy }}
      style={({ pressed }) => [
        {
          minHeight: Math.max(MIN_HEIGHT, theme.minTouchTarget),
          minWidth: theme.minTouchTarget,
          paddingHorizontal: theme.spacing.s24,
          paddingVertical: theme.spacing.s12,
          borderRadius: theme.radius.pill,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: theme.spacing.s8,
          backgroundColor:
            variant === 'primary' && pressed ? theme.colors.accentPressed : fill,
          opacity: inactive ? 0.5 : pressed && variant !== 'primary' ? 0.85 : 1,
        },
        style,
      ]}>
      {LeadingIcon ? (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <LeadingIcon size={ICON_SIZE} strokeWidth={ICON_STROKE} color={ink} />
        </View>
      ) : null}
      <Text variant="button" style={{ color: ink, flexShrink: 1, textAlign: 'center' }}>
        {label}
      </Text>
      {TrailingIcon ? (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <TrailingIcon size={ICON_SIZE} strokeWidth={ICON_STROKE} color={ink} />
        </View>
      ) : null}
    </Pressable>
  );
}

export type PillButtonPairAction = {
  /** Visible text, already translated by the caller. */
  label: string;
  onPress?: (event: GestureResponderEvent) => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  /** Replaces the arrow. Null for none, when the action does not move back or forward. */
  icon?: LucideIcon | null;
};

export type PillButtonPairProps = {
  previous: PillButtonPairAction;
  next: PillButtonPairAction;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/** Previous/Next side by side: secondary on the left, primary on the right. */
export function PillButtonPair({ previous, next, style, testID = 'pill-button-pair' }: PillButtonPairProps) {
  const theme = useTheme();
  return (
    <View testID={testID} style={[{ flexDirection: 'row', gap: theme.spacing.s12 }, style]}>
      <PillButton
        testID={`${testID}-previous`}
        variant="secondary"
        leadingIcon={previous.icon === undefined ? ArrowLeft : (previous.icon ?? undefined)}
        style={{ flex: 1, paddingHorizontal: theme.spacing.s16 }}
        {...previous}
      />
      <PillButton
        testID={`${testID}-next`}
        variant="primary"
        trailingIcon={ArrowRight}
        style={{ flex: 1, paddingHorizontal: theme.spacing.s16 }}
        {...next}
      />
    </View>
  );
}
