import { View } from 'react-native';

import { useTheme } from '@/ui/theme';

import { Text } from './Text';

export type BadgeTone = 'accent' | 'neutral' | 'onImage';

export type BadgeProps = {
  /** Already translated. */
  label: string;
  /** `accent` for scores and counts, `onImage` for the white pills on imagery. */
  tone?: BadgeTone;
  testID?: string;
};

/** Small pill. */
export function Badge({ label, tone = 'accent', testID }: BadgeProps) {
  const theme = useTheme();

  const fill = {
    accent: theme.colors.accent,
    neutral: theme.colors.bgCardRaised,
    onImage: theme.colors.textOnImage,
  }[tone];

  return (
    <View
      testID={testID}
      style={{
        alignSelf: 'flex-start',
        paddingHorizontal: theme.spacing.s12,
        paddingVertical: theme.spacing.s4,
        borderRadius: theme.radius.pill,
        backgroundColor: fill,
      }}>
      <Text variant="label" tone={tone === 'neutral' ? 'default' : 'onAccent'}>
        {label}
      </Text>
    </View>
  );
}
