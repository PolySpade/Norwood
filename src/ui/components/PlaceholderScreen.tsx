import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { LucideIcon } from '@/ui/icons';
import { useTheme } from '@/ui/theme';

import { Badge } from './Badge';
import { Screen } from './Screen';
import { SectionCard } from './SectionCard';
import { Text } from './Text';

export type PlaceholderScreenProps = {
  /** Already translated. */
  title: string;
  /** Already translated: one sentence on what this tab will hold. */
  description: string;
  /** Decorative; shown in the accent well above the description. */
  icon?: LucideIcon;
  footer?: ReactNode;
};

const WELL_SIZE = 56;
const ICON_SIZE = 26;

/** Stand-in for a tab that has no features yet. Says so plainly. */
export function PlaceholderScreen({ title, description, icon: Icon, footer }: PlaceholderScreenProps) {
  const { t } = useTranslation();
  const theme = useTheme();

  return (
    <Screen footer={footer}>
      <Text variant="title">{title}</Text>
      <SectionCard>
        <View style={{ gap: theme.spacing.s16, alignItems: 'flex-start' }}>
          {Icon ? (
            <View
              importantForAccessibility="no-hide-descendants"
              accessibilityElementsHidden
              style={{
                width: WELL_SIZE,
                height: WELL_SIZE,
                borderRadius: theme.radius.pill,
                backgroundColor: theme.colors.accentSoft,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <Icon size={ICON_SIZE} strokeWidth={1.75} color={theme.colors.accentText} />
            </View>
          ) : null}
          <Text>{description}</Text>
          <Badge tone="neutral" label={t('common.notBuiltYet')} />
        </View>
      </SectionCard>
    </Screen>
  );
}
