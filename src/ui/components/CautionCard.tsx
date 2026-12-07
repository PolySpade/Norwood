import { TriangleAlert, type LucideIcon } from '@/ui/icons';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { useTheme } from '@/ui/theme';

import { Text } from './Text';

export type CautionCardProps = {
  /** Already translated. */
  title: string;
  /** Plain sentences. Use `children` instead for richer content. */
  body?: string;
  children?: ReactNode;
  icon?: LucideIcon;
  actionLabel?: string;
  onAction?: () => void;
  testID?: string;
};

/**
 * Safety content: dermatologist cards, stop rules, patch-test warnings.
 * Quiet and visually distinct from the brand: caution colour and an icon,
 * never lime, never styled as a promotion.
 */
export function CautionCard({
  title,
  body,
  children,
  icon: Icon = TriangleAlert,
  actionLabel,
  onAction,
  testID,
}: CautionCardProps) {
  const theme = useTheme();

  return (
    <View
      testID={testID}
      style={{
        flexDirection: 'row',
        gap: theme.spacing.s12,
        padding: theme.layout.cardPadding,
        borderRadius: theme.radius.card,
        backgroundColor: theme.colors.cautionSoft,
      }}>
      <View testID={testID ? `${testID}-icon` : undefined}>
        <Icon size={22} strokeWidth={1.75} color={theme.colors.caution} />
      </View>
      <View style={{ flex: 1, gap: theme.spacing.s8 }}>
        <Text variant="bodyStrong" tone="caution" accessibilityRole="header">
          {title}
        </Text>
        {body !== undefined ? <Text>{body}</Text> : null}
        {children}
        {actionLabel !== undefined && onAction !== undefined ? (
          <Pressable
            testID={testID ? `${testID}-action` : undefined}
            onPress={onAction}
            accessibilityRole="button"
            accessibilityLabel={actionLabel}
            style={({ pressed }) => ({
              minHeight: theme.minTouchTarget,
              minWidth: theme.minTouchTarget,
              alignSelf: 'flex-start',
              justifyContent: 'center',
              opacity: pressed ? 0.7 : 1,
            })}>
            <Text variant="bodyStrong" tone="caution" style={{ textDecorationLine: 'underline' }}>
              {actionLabel}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
