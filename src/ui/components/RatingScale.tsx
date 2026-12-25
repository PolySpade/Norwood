import { Pressable, View } from 'react-native';

import { useTheme } from '@/ui/theme';

import { Text } from './Text';

export type RatingScaleProps = {
  values: readonly number[];
  /** Null until the person picks: nothing is suggested for them. */
  value: number | null;
  onChange: (value: number) => void;
  /** What is being rated, for screen readers. Already translated. */
  label: string;
  lowLabel?: string;
  highLabel?: string;
  testID?: string;
};

/** One full-width row of numbers, with what each end means written under it. */
export function RatingScale({
  values,
  value,
  onChange,
  label,
  lowLabel,
  highLabel,
  testID,
}: RatingScaleProps) {
  const theme = useTheme();
  const last = values.length - 1;

  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ gap: theme.spacing.s4 }}>
      <View style={{ flexDirection: 'row', gap: theme.spacing.s8 }}>
        {values.map((n, index) => {
          const selected = n === value;
          const end = index === 0 ? lowLabel : index === last ? highLabel : undefined;
          return (
            <Pressable
              key={n}
              testID={testID ? `${testID}-${n}` : undefined}
              onPress={() => onChange(n)}
              accessibilityRole="radio"
              accessibilityLabel={end ? `${label}: ${n}, ${end}` : `${label}: ${n}`}
              accessibilityState={{ selected, checked: selected }}
              style={({ pressed }) => ({
                flex: 1,
                minHeight: theme.minTouchTarget,
                borderRadius: theme.radius.small,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: selected ? theme.colors.accent : theme.colors.bgCardRaised,
                opacity: pressed ? 0.7 : 1,
              })}>
              <Text variant="bodyStrong" tone={selected ? 'onAccent' : 'default'}>
                {n}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {lowLabel || highLabel ? (
        <View
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text variant="caption" tone="secondary">
            {lowLabel}
          </Text>
          <Text variant="caption" tone="secondary">
            {highLabel}
          </Text>
        </View>
      ) : null}
    </View>
  );
}