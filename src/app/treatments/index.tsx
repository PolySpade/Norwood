import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useAppStore } from '@/data/appStore';
import { formatScheduleSummary } from '@/features/insights/doctorExport';
import {
  ListRow,
  NotMedicalAdviceFooter,
  PillButton,
  Screen,
  SectionCard,
  Text,
} from '@/ui/components';
import { FileText, Pill, Plus } from '@/ui/icons';
import { useTheme } from '@/ui/theme';

export default function TreatmentsIndexScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { t } = useTranslation();

  const treatments = useAppStore((s) => s.treatments).filter((tr) => tr.endedAt === null);
  const sideEffectsCount = useAppStore((s) => s.sideEffects.length);

  return (
    <Screen testID="treatments-index-screen" edges={['top', 'left', 'right', 'bottom']}>
      <Text variant="title">{t('treatments.title')}</Text>

      <SectionCard title={t('treatments.activeTitle')}>
        {treatments.length === 0 ? (
          <Text tone="secondary">{t('treatments.empty')}</Text>
        ) : (
          <View style={{ gap: theme.spacing.s8 }}>
            {treatments.map((tr) => (
              <ListRow
                key={tr.id}
                testID={`treatment-row-${tr.id}`}
                icon={Pill}
                title={tr.name}
                caption={formatScheduleSummary(tr.schedule)}
                onPress={() =>
                  router.push({ pathname: '/treatments/[id]', params: { id: tr.id } })
                }
              />
            ))}
          </View>
        )}
        <PillButton
          testID="treatments-add-button"
          leadingIcon={Plus}
          label={t('treatments.addTitle')}
          onPress={() => router.push('/treatments/add')}
        />
      </SectionCard>

      <SectionCard title={t('treatments.sideEffectLog')}>
        <ListRow
          testID="treatments-open-side-effects"
          icon={FileText}
          title={t('treatments.sideEffectLog')}
          caption={String(sideEffectsCount)}
          onPress={() => router.push('/treatments/side-effects')}
        />
      </SectionCard>

      <NotMedicalAdviceFooter />
    </Screen>
  );
}
