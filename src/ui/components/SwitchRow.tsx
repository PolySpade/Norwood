import { Pressable, View } from 'react-native';

import type { LucideIcon } from '@/ui/icons';
import { useTheme } from '@/ui/theme';

import { Text } from './Text';

export type SwitchRowProps = {
  /** Already translated. */
  title: string;
  caption?: string;
  icon?: LucideIcon;
  value: boolean;
  onChange: (value: boolean) => void;
  testID?: string;
};

/** A setting that is on or off. The whole row is the touch target. */
export function SwitchRow({ title, caption, icon: Icon, value, onChange, testID }: SwitchRowProps) {
  const theme = useTheme();

  return (
    <Pressable
      testID={testID}
      onPress={() => onChange(!value)}
      accessibilityRole="switch"
      accessibilityLabel={caption ? `${title}, ${caption}` : title}
      accessibilityState={{ checked: value }}
      style={({ pressed }) => ({
        minHeight: 56,
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.s12,
        paddingHorizontal: theme.spacing.s16,
        paddingVertical: theme.spacing.s12,
        borderRadius: theme.radius.inner,
        backgroundColor: theme.colors.bgCardRaised,
        opacity: pressed ? 0.7 : 1,
      })}>
      {Icon ? <Icon size={20} strokeWidth={1.75} color={theme.colors.accentText} /> : null}
      <View style={{ flex: 1, gap: theme.spacing.s4 }}>
        <Text variant="bodyStrong">{title}</Text>
        {caption ? (
          <Text variant="caption" tone="secondary">
            {caption}
          </Text>
        ) : null}
      </View>
      {/* The knob's side shows the state as well as the colour. */}
      <View
        style={{
          width: 48,
          height: 28,
          padding: 3,
          borderRadius: theme.radius.pill,
          borderWidth: 1,
          borderColor: value ? theme.colors.accentStroke : theme.colors.outline,
          alignItems: value ? 'flex-end' : 'flex-start',
          justifyContent: 'center',
          backgroundColor: value ? theme.colors.accentStroke : 'transparent',
        }}>
        <View
          style={{
            width: 20,
            height: 20,
            borderRadius: theme.radius.pill,
            backgroundColor: value ? theme.colors.bgCard : theme.colors.outline,
          }}
        />
      </View>
    </Pressable>
  );
}