import type { ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/ui/theme';

import { Text } from './Text';

export type SectionCardProps = {
  /** Card heading, already translated. */
  title?: string;
  /** Text link on the right of the header, e.g. "See all". Needs `onAction`. */
  actionLabel?: string;
  onAction?: () => void;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/** Full-width rounded section card with an optional header row. */
export function SectionCard({
  title,
  actionLabel,
  onAction,
  children,
  style,
  testID,
}: SectionCardProps) {
  const theme = useTheme();
  const hasAction = actionLabel !== undefined && onAction !== undefined;

  return (
    <View
      testID={testID}
      style={[
        {
          backgroundColor: theme.colors.bgCard,
          borderRadius: theme.radius.card,
          padding: theme.layout.cardPadding,
          gap: theme.spacing.s12,
        },
        style,
      ]}>
      {title !== undefined || hasAction ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: theme.spacing.s12,
          }}>
          {title !== undefined ? (
            <Text variant="cardTitle" style={{ flex: 1 }}>
              {title}
            </Text>
          ) : (
            <View style={{ flex: 1 }} />
          )}
          {hasAction ? (
            <Pressable
              onPress={onAction}
              accessibilityRole="link"
              accessibilityLabel={title !== undefined ? `${actionLabel}, ${title}` : actionLabel}
              style={({ pressed }) => ({
                minHeight: theme.minTouchTarget,
                minWidth: theme.minTouchTarget,
                alignItems: 'flex-end',
                justifyContent: 'center',
                opacity: pressed ? 0.7 : 1,
              })}>
              <Text variant="label" tone="accent">
                {actionLabel}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {children}
    </View>
  );
}
