import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TextInput, View } from 'react-native';

import { useAppStore } from '@/data/appStore';
import { CUSTOM_ROUTINE_LABEL, type CustomRoutineStep } from '@/features/careRoutines/careLogic';
import { Badge, ListRow, PillButton, Screen, SectionCard, Text } from '@/ui/components';
import { Plus } from '@/ui/icons';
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

  const inputStyle = {
    backgroundColor: theme.colors.bgCardRaised,
    color: theme.colors.textPrimary,
    padding: theme.spacing.s12,
    borderRadius: theme.radius.inner,
    minHeight: theme.minTouchTarget,
  };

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
    <Screen testID="care-custom-create" edges={['top', 'left', 'right', 'bottom']}>
      <Text variant="title">{t('care.createCustom')}</Text>
      <Badge label={CUSTOM_ROUTINE_LABEL} />

      <SectionCard>
        <TextInput
          testID="custom-routine-name"
          value={name}
          onChangeText={setName}
          placeholder={t('care.customNamePlaceholder')}
          placeholderTextColor={theme.colors.textSecondary}
          style={inputStyle}
        />
        <TextInput
          testID="custom-step-label"
          value={stepLabel}
          onChangeText={setStepLabel}
          placeholder={t('care.stepLabelPlaceholder')}
          placeholderTextColor={theme.colors.textSecondary}
          style={inputStyle}
        />
        <TextInput
          testID="custom-step-seconds"
          value={stepSeconds}
          onChangeText={setStepSeconds}
          keyboardType="number-pad"
          placeholder={t('care.stepSecondsPlaceholder')}
          placeholderTextColor={theme.colors.textSecondary}
          style={inputStyle}
        />
        <PillButton
          testID="custom-add-step"
          variant="secondary"
          leadingIcon={Plus}
          label={t('care.addStep')}
          onPress={handleAddStep}
        />
      </SectionCard>

      {steps.length > 0 ? (
        <SectionCard title={t('routine.stepsTitle')}>
          <View style={{ gap: theme.spacing.s8 }}>
            {steps.map((s, i) => (
              <ListRow
                key={`${s.label}-${i}`}
                icon={Plus}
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
