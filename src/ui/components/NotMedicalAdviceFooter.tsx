import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useTheme } from '@/ui/theme';

import { Text } from './Text';

/** Persistent notice pinned at the bottom of Learn screens. Quiet, never lime. */
export function NotMedicalAdviceFooter() {
  const theme = useTheme();
  const { t } = useTranslation();

  return (
    <View
      testID="not-medical-advice-footer"
      style={{
        paddingHorizontal: theme.layout.screenPadding,
        paddingBottom: theme.spacing.s8,
      }}>
      <View
        style={{
          backgroundColor: theme.colors.bgCardRaised,
          borderRadius: theme.radius.inner,
          paddingHorizontal: theme.spacing.s16,
          paddingVertical: theme.spacing.s12,
          gap: theme.spacing.s4,
        }}>
        <Text variant="caption" tone="secondary">
          {t('disclaimer.notMedicalAdvice')}
        </Text>
        <Text testID="content-source-note" variant="caption" tone="secondary">
          {t('disclaimer.contentSource')}
        </Text>
      </View>
    </View>
  );
}
