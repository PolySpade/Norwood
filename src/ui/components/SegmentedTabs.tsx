import { ScrollView } from 'react-native';

import { useTheme } from '@/ui/theme';

import { Chip } from './Chip';

export type SegmentedTabItem<K extends string = string> = {
  key: K;
  /** Already translated. */
  label: string;
};

export type SegmentedTabsProps<K extends string = string> = {
  items: readonly SegmentedTabItem<K>[];
  value: K;
  onChange: (key: K) => void;
  /** Names the group for screen readers. Already translated. */
  accessibilityLabel?: string;
  testID?: string;
};

/** Horizontally scrolling pill tabs. */
export function SegmentedTabs<K extends string = string>({
  items,
  value,
  onChange,
  accessibilityLabel,
  testID,
}: SegmentedTabsProps<K>) {
  const theme = useTheme();

  return (
    <ScrollView
      testID={testID}
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      style={{ flexGrow: 0 }}
      contentContainerStyle={{ gap: theme.spacing.s8 }}>
      {items.map((item) => (
        <Chip
          key={item.key}
          testID={testID ? `${testID}-${item.key}` : undefined}
          role="tab"
          label={item.label}
          selected={item.key === value}
          onPress={() => onChange(item.key)}
        />
      ))}
    </ScrollView>
  );
}
