import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { ChevronDown } from '@/ui/icons';
import { useTheme } from '@/ui/theme';

import { Text } from './Text';

export type DisclosureProps = {
  /** Already translated. */
  title: string;
  caption?: string;
  /** `caution` keeps a safety line visible while the item is closed. */
  captionTone?: 'secondary' | 'caution' | 'accent';
  /** Shown before the title, e.g. a grade badge. */
  leading?: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
  testID?: string;
};

/** Raised row that opens to show its details. Closed content is not rendered. */
export function Disclosure({
  title,
  caption,
  captionTone = 'secondary',
  leading,
  defaultOpen = false,
  children,
  testID,
}: DisclosureProps) {
  const theme = useTheme();
  const [open, setOpen] = useState(defaultOpen);

  return (
    <View
      style={{ borderRadius: theme.radius.inner, backgroundColor: theme.colors.bgCardRaised }}>
      <Pressable
        testID={testID}
        onPress={() => setOpen((value) => !value)}
        accessibilityRole="button"
        accessibilityLabel={caption ? `${title}, ${caption}` : title}
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => ({
          minHeight: 56,
          flexDirection: 'row',
          alignItems: 'center',
          gap: theme.spacing.s12,
          paddingHorizontal: theme.spacing.s16,
          paddingVertical: theme.spacing.s12,
          opacity: pressed ? 0.7 : 1,
        })}>
        {leading}
        <View style={{ flex: 1, gap: theme.spacing.s4 }}>
          <Text variant="bodyStrong">{title}</Text>
          {caption ? (
            <Text variant="caption" tone={captionTone}>
              {caption}
            </Text>
          ) : null}
        </View>
        <View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}>
          <ChevronDown size={20} strokeWidth={1.75} color={theme.colors.textSecondary} />
        </View>
      </Pressable>
      {open ? (
        <View
          testID={testID ? `${testID}-content` : undefined}
          style={{
            gap: theme.spacing.s8,
            paddingHorizontal: theme.spacing.s16,
            paddingBottom: theme.spacing.s16,
          }}>
          {children}
        </View>
      ) : null}
    </View>
  );
}