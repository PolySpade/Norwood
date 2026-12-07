import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { getContent } from '@/content';
import { useAppStore } from '@/data/appStore';
import {
  CUSTOM_ROUTINE_LABEL,
  listVisibleCareRoutines,
} from '@/features/careRoutines/careLogic';
import {
  Badge,
  GradeBadge,
  ListRow,
  NotMedicalAdviceFooter,
  PillButton,
  Screen,
  SectionCard,
  Text,
} from '@/ui/components';
import { Droplets, Plus, Trash2 } from '@/ui/icons';
import { useTheme } from '@/ui/theme';

export default function CareRoutinesIndexScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { t } = useTranslation();
  const content = getContent();

  const routines = listVisibleCareRoutines(content);
  const customRoutines = useAppStore((s) => s.customRoutines);
  const deleteCustomRoutine = useAppStore((s) => s.deleteCustomRoutine);

  return (
    <Screen testID="care-index-screen" edges={['top', 'left', 'right', 'bottom']}>
      <Text variant="title">{t('care.title')}</Text>
      <Text tone="secondary">{content.care_routines.honest_summary}</Text>

      <View style={{ gap: theme.layout.cardGap }}>
        {routines.map((routine) => {
          const gradeMeaning = content.meta.grade_scale[routine.evidence.grade];
          return (
            <SectionCard
              key={routine.id}
              testID={`care-card-${routine.id}`}
              title={routine.name}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s8 }}>
                <GradeBadge
                  grade={routine.evidence.grade}
                  label={t('routine.gradeLabel', {
                    grade: routine.evidence.grade,
                    meaning: gradeMeaning,
                  })}
                />
                <Text variant="caption" tone="secondary" style={{ flex: 1 }}>
                  {routine.default_frequency}
                </Text>
              </View>
              <Text variant="label" tone="secondary">
                {t('care.supported')}
              </Text>
              <Text>{routine.evidence.supported}</Text>
              <Text variant="label" tone="secondary">
                {t('care.notStudied')}
              </Text>
              <Text tone="secondary">{routine.evidence.not_studied}</Text>
              <PillButton
                testID={`care-open-${routine.id}`}
                variant="secondary"
                label={t('care.startRoutine')}
                leadingIcon={Droplets}
                onPress={() => router.push({ pathname: '/care/[id]', params: { id: routine.id } })}
              />
            </SectionCard>
          );
        })}
      </View>

      <SectionCard testID="care-custom-section" title={t('care.customTitle')}>
        {customRoutines.map((custom) => (
          <View key={custom.id} style={{ gap: theme.spacing.s8 }}>
            <Badge label={CUSTOM_ROUTINE_LABEL} />
            <ListRow
              testID={`care-custom-${custom.id}`}
              icon={Droplets}
              title={custom.name}
              caption={
                custom.steps.length === 1
                  ? t('routine.steps_one', { count: 1 })
                  : t('routine.steps_other', { count: custom.steps.length })
              }
              onPress={() =>
                router.push({ pathname: '/care/[id]', params: { id: `custom:${custom.id}` } })
              }
            />
            <PillButton
              variant="secondary"
              leadingIcon={Trash2}
              label={t('common.remove')}
              onPress={() => deleteCustomRoutine(custom.id)}
            />
          </View>
        ))}
        <PillButton
          testID="care-create-custom"
          leadingIcon={Plus}
          label={t('care.createCustom')}
          onPress={() => router.push('/care/custom')}
        />
      </SectionCard>

      <NotMedicalAdviceFooter />
    </Screen>
  );
}
