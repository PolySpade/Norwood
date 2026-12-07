import type { LucideIcon } from '@/ui/icons';
import { Fragment } from 'react';
import { Pressable, View } from 'react-native';

import { useTheme } from '@/ui/theme';

import { Text } from './Text';

export type ToolbarAction = {
  key: string;
  /** Already translated. */
  label: string;
  icon: LucideIcon;
  onPress: () => void;
};

export type ToolbarRowProps = {
  /** Two or three actions. */
  actions: readonly ToolbarAction[];
  testID?: string;
};

/** One pill-shaped bar holding 2-3 actions split by thin vertical dividers. */
export function ToolbarRow({ actions, testID }: ToolbarRowProps) {
  const theme = useTheme();

  return (
    <View
      testID={testID}
      accessibilityRole="toolbar"
      style={{
        flexDirection: 'row',
        alignItems: 'stretch',
        backgroundColor: theme.colors.bgCardRaised,
        borderRadius: theme.radius.pill,
        paddingHorizontal: theme.spacing.s8,
      }}>
      {actions.map((action, index) => {
        const Icon = action.icon;
        return (
          <Fragment key={action.key}>
            {index > 0 ? (
              <View
                testID={testID ? `${testID}-divider` : undefined}
                style={{
                  width: 1,
                  marginVertical: theme.spacing.s12,
                  backgroundColor: theme.colors.divider,
                }}
              />
            ) : null}
            <Pressable
              testID={testID ? `${testID}-${action.key}` : undefined}
              onPress={action.onPress}
              accessibilityRole="button"
              accessibilityLabel={action.label}
              style={({ pressed }) => ({
                flex: 1,
                minHeight: theme.minTouchTarget,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: theme.spacing.s8,
                paddingHorizontal: theme.spacing.s8,
                paddingVertical: theme.spacing.s8,
                opacity: pressed ? 0.7 : 1,
              })}>
              <Icon size={18} strokeWidth={1.75} color={theme.colors.textPrimary} />
              <Text variant="label" style={{ flexShrink: 1 }}>
                {action.label}
              </Text>
            </Pressable>
          </Fragment>
        );
      })}
    </View>
  );
}
