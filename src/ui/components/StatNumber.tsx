import { View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/ui/theme';

import { Text } from './Text';

export type StatNumberProps = {
  /** The number, already formatted by the caller. */
  value: string;
  /** Unit or target shown small beside the value, e.g. "/ 20 min". */
  unit?: string;
  /** Muted line under the number saying what it counts. */
  caption?: string;
  /** Overrides the combined label read by screen readers. */
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/**
 * The number pattern: the value large in the accent colour, its unit or
 * target small and muted beside it. Read as one phrase by screen readers.
 */
export function StatNumber({
  value,
  unit,
  caption,
  accessibilityLabel,
  style,
  testID = 'stat-number',
}: StatNumberProps) {
  const theme = useTheme();
  const spoken = accessibilityLabel ?? [value, unit, caption].filter(Boolean).join(' ');

  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="text"
      accessibilityLabel={spoken}
      style={[{ gap: theme.spacing.s4 }, style]}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'baseline',
          flexWrap: 'wrap',
          columnGap: theme.spacing.s4,
        }}>
        <Text variant="stat" tone="accent">
          {value}
        </Text>
        {unit ? (
          <Text variant="label" tone="secondary">
            {unit}
          </Text>
        ) : null}
      </View>
      {caption ? (
        <Text variant="caption" tone="secondary">
          {caption}
        </Text>
      ) : null}
    </View>
  );
}
