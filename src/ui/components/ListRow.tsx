import { Check, ChevronRight, Circle, type LucideIcon } from '@/ui/icons';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { useTheme } from '@/ui/theme';

import { Text } from './Text';

export type ListRowProps = {
  icon: LucideIcon;
  /** Already translated. */
  title: string;
  caption?: string;
  /** Replaces the chevron, e.g. a time. */
  trailing?: ReactNode;
  onPress?: () => void;
  /** Makes the row a choice: a check when true, an empty circle when false. */
  selected?: boolean;
  accessibilityLabel?: string;
  testID?: string;
};

const WELL_SIZE = 44;

/** Raised row with a circular icon well, title, caption and a trailing slot. */
export function ListRow({
  icon: Icon,
  title,
  caption,
  trailing,
  onPress,
  selected,
  accessibilityLabel,
  testID,
}: ListRowProps) {
  const theme = useTheme();
  const pressable = onPress !== undefined;
  const label = accessibilityLabel ?? (caption ? `${title}, ${caption}` : title);
  const state = selected === undefined ? undefined : { selected };

  const body = (
    <>
      {selected ? (
        // The tint sits on top of the raised fill so the row keeps its shape.
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            borderRadius: theme.radius.inner,
            backgroundColor: theme.colors.accentSoft,
          }}
        />
      ) : null}
      <View
        style={{
          width: WELL_SIZE,
          height: WELL_SIZE,
          borderRadius: theme.radius.pill,
          backgroundColor: theme.colors.accentSoft,
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <Icon size={20} strokeWidth={1.75} color={theme.colors.accentText} />
      </View>
      <View style={{ flex: 1, gap: theme.spacing.s4 }}>
        <Text variant="bodyStrong">{title}</Text>
        {caption ? (
          <Text variant="caption" tone="secondary">
            {caption}
          </Text>
        ) : null}
      </View>
      {selected ? (
        <View testID={testID ? `${testID}-check` : 'list-row-check'}>
          <Check size={20} strokeWidth={2} color={theme.colors.accentText} />
        </View>
      ) : null}
      {trailing ??
        (!pressable || selected ? null : selected === false ? (
          <Circle size={22} strokeWidth={1.75} color={theme.colors.outline} />
        ) : (
          <ChevronRight size={20} strokeWidth={1.75} color={theme.colors.textSecondary} />
        ))}
    </>
  );

  const base = {
    minHeight: theme.minTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.s12,
    padding: theme.spacing.s12,
    borderRadius: theme.radius.inner,
    backgroundColor: theme.colors.bgCardRaised,
  } as const;

  if (!pressable) {
    return (
      <View
        testID={testID}
        accessible
        accessibilityLabel={label}
        accessibilityState={state}
        style={base}>
        {body}
      </View>
    );
  }

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={state}
      style={({ pressed }) => [base, { opacity: pressed ? 0.7 : 1 }]}>
      {body}
    </Pressable>
  );
}
