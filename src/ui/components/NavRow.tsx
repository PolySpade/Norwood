import { ChevronRight } from '@/ui/icons';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/ui/theme';

import { Text } from './Text';

export type NavRowProps = {
  /** Already translated. */
  title: string;
  onPress: () => void;
  /** Hairline under the row. Turn off for the last row in a card. */
  showDivider?: boolean;
  testID?: string;
};

const CHEVRON_BOX = 32;

/** Plain row inside a card: title left, rounded-square chevron right. */
export function NavRow({ title, onPress, showDivider = true, testID }: NavRowProps) {
  const theme = useTheme();

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={({ pressed }) => ({
        minHeight: theme.minTouchTarget,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: theme.spacing.s12,
        paddingVertical: theme.spacing.s12,
        borderBottomWidth: showDivider ? StyleSheet.hairlineWidth : 0,
        borderBottomColor: theme.colors.divider,
        opacity: pressed ? 0.7 : 1,
      })}>
      <Text variant="bodyStrong" style={{ flex: 1 }}>
        {title}
      </Text>
      <View
        style={{
          width: CHEVRON_BOX,
          height: CHEVRON_BOX,
          borderRadius: theme.radius.small,
          backgroundColor: theme.colors.bgCardRaised,
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <ChevronRight size={18} strokeWidth={1.75} color={theme.colors.textPrimary} />
      </View>
    </Pressable>
  );
}
