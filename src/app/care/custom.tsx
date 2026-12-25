import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useAppStore } from '@/data/appStore';
import { CUSTOM_ROUTINE_LABEL, type CustomRoutineStep } from '@/features/careRoutines/careLogic';
import { Badge, ListRow, PillButton, Screen, SectionCard, Text, TextField } from '@/ui/components';
import { ListChecks, Plus } from '@/ui/icons';
import { goBackOr } from '@/ui/navigation/backNavigation';
import { useTheme } from '@/ui/theme';

export default function CreateCustomCareRoutineScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { t } = useTranslation();
  const addCustomRoutine = useAppStore((s) => s.addCustomRoutine);

  const [name, setName] = useState('');
  const [stepLabel, setStepLabel] = useState('');
  const [stepSeconds, setStepSeconds] = useState('');
  const [steps, setSteps] = useState<CustomRoutineStep[]>([]);

  const handleAddStep = () => {
    if (!stepLabel.trim()) return;
    const secs = Math.max(0, Number.parseInt(stepSeconds, 10) || 0);
    setSteps((prev) => [...prev, { label: stepLabel.trim(), seconds: secs }]);
    setStepLabel('');
    setStepSeconds('');
  };

  const handleSave = () => {
    if (!name.trim() || steps.length === 0) return;
    addCustomRoutine(name.trim(), steps);
    goBackOr(router, '/care');
  };

  return (
    <Screen testID="care-custom-create" edges={['left', 'right', 'bottom']}>
      <Text variant="title">{t('care.createCustom')}</Text>
      <Badge label={CUSTOM_ROUTINE_LABEL} />

      <SectionCard>
        <TextField
          testID="custom-routine-name"
          value={name}
          onChangeText={setName}
          placeholder={t('care.customNamePlaceholder')}
        />
        <TextField
          testID="custom-step-label"
          value={stepLabel}
          onChangeText={setStepLabel}
          placeholder={t('care.stepLabelPlaceholder')}
        />
        <TextField
          testID="custom-step-seconds"
          value={stepSeconds}
          onChangeText={setStepSeconds}
          keyboardType="number-pad"
          placeholder={t('care.stepSecondsPlaceholder')}
        />
        <PillButton
          testID="custom-add-step"
          variant="secondary"
          leadingIcon={Plus}
          label={t('care.addStep')}
          disabled={!stepLabel.trim()}
          onPress={handleAddStep}
        />
      </SectionCard>

      {steps.length > 0 ? (
        <SectionCard title={t('routine.stepsTitle')}>
          <View style={{ gap: theme.spacing.s8 }}>
            {steps.map((s, i) => (
              <ListRow
                key={`${s.label}-${i}`}
                icon={ListChecks}
                title={`${i + 1}. ${s.label}`}
                caption={s.seconds > 0 ? t('routine.duration.seconds', { seconds: s.seconds }) : undefined}
              />
            ))}
          </View>
        </SectionCard>
      ) : null}

      <PillButton
        testID="custom-save-routine"
        label={t('care.saveRoutine')}
        disabled={!name.trim() || steps.length === 0}
        onPress={handleSave}
      />
    </Screen>
  );
}
