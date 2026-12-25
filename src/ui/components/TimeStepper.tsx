import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { shiftClock, useFormat } from '@/ui/format';
import { useTheme } from '@/ui/theme';

import { Text } from './Text';

export type TimeStepperProps = {
  /** "HH:MM", 24-hour. */
  value: string;
  onChange: (value: string) => void;
  /** Already translated. */
  label: string;
  testID?: string;
};

/** Sets a time in hour and quarter-hour steps, with nothing to type. */
export function TimeStepper({ value, onChange, label, testID }: TimeStepperProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const format = useFormat();

  const step = (delta: number, text: string, name: string) => (
    <Pressable
      testID={testID ? `${testID}-${name}` : undefined}
      onPress={() => onChange(shiftClock(value, delta))}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${text}`}
      style={({ pressed }) => ({
        minWidth: theme.minTouchTarget,
        minHeight: theme.minTouchTarget,
        borderRadius: theme.radius.small,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.colors.accentSoft,
        opacity: pressed ? 0.7 : 1,
      })}>
      <Text variant="label" tone="accent">
        {text}
      </Text>
    </Pressable>
  );

  return (
    <View style={{ gap: theme.spacing.s4 }}>
      <Text variant="label" tone="secondary">
        {label}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s4 }}>
        {step(-60, t('common.time.minusHour'), 'minus-hour')}
        {step(-15, t('common.time.minusQuarter'), 'minus-quarter')}
        <Text
          testID={testID ? `${testID}-value` : undefined}
          variant="bodyStrong"
          accessibilityLiveRegion="polite"
          style={{ flex: 1, textAlign: 'center' }}>
          {format.clock(value)}
        </Text>
        {step(15, t('common.time.plusQuarter'), 'plus-quarter')}
        {step(60, t('common.time.plusHour'), 'plus-hour')}
      </View>
    </View>
  );
}