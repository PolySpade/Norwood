import { Pressable } from 'react-native';

import { useBrandFontReady, useTheme, type FontWeight } from '@/ui/theme';

import { Text } from './Text';

export type ChipProps = {
  /** Already translated. */
  label: string;
  selected: boolean;
  onPress?: () => void;
  /** `tab` when used inside SegmentedTabs. */
  role?: 'button' | 'tab';
  testID?: string;
};

/** Pill chip. Selected = lime fill, dark text and a heavier weight. */
export function Chip({ label, selected, onPress, role = 'button', testID }: ChipProps) {
  const theme = useTheme();
  const brandFont = useBrandFontReady();
  // Selection is carried by weight as well as colour.
  const weight: FontWeight = selected ? '700' : '500';
  const font = brandFont ? { fontFamily: theme.fontFamilies[weight] } : { fontWeight: weight };

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      style={({ pressed }) => ({
        minHeight: theme.minTouchTarget,
        paddingHorizontal: theme.spacing.s20,
        paddingVertical: theme.spacing.s8,
        borderRadius: theme.radius.pill,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: selected
          ? pressed
            ? theme.colors.accentPressed
            : theme.colors.accent
          : theme.colors.bgCardRaised,
        opacity: !selected && pressed ? 0.7 : 1,
      })}>
      <Text variant="label" tone={selected ? 'onAccent' : 'default'} style={font}>
        {label}
      </Text>
    </Pressable>
  );
}
