import { Fragment } from 'react';
import { View } from 'react-native';

import { useTheme } from '@/ui/theme';

import { Text } from './Text';

export type StatItem = {
  /** Muted label above the value. Already translated. */
  label: string;
  /** Display text supplied by the caller. */
  value: string;
};

export type StatTripletProps = {
  items: readonly [StatItem, StatItem, StatItem];
  testID?: string;
};

/** Three columns split by vertical hairlines: a muted label above an accent value. */
export function StatTriplet({ items, testID }: StatTripletProps) {
  const theme = useTheme();

  return (
    <View testID={testID} style={{ flexDirection: 'row', alignItems: 'stretch' }}>
      {items.map((item, index) => (
        <Fragment key={item.label}>
          {index > 0 ? (
            <View
              style={{
                width: 1,
                marginHorizontal: theme.spacing.s12,
                backgroundColor: theme.colors.divider,
              }}
            />
          ) : null}
          <View
            accessible
            accessibilityLabel={`${item.label}: ${item.value}`}
            style={{ flex: 1, gap: theme.spacing.s4 }}>
            <Text variant="caption" tone="secondary">
              {item.label}
            </Text>
            <Text variant="cardTitle" tone="accent" accessibilityRole="text">
              {item.value}
            </Text>
          </View>
        </Fragment>
      ))}
    </View>
  );
}
