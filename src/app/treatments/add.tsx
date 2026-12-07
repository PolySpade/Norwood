import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TextInput, View } from 'react-native';

import { getContent } from '@/content';
import { useAppStore } from '@/data/appStore';
import type { DayOfWeek, IntakeSchedule } from '@/db/schema';
import {
  isValidKetoconazoleOtcWeekdays,
  listEligibleTreatmentPresets,
  shouldShowMinoxidilScreenerCard,
} from '@/features/treatments/treatmentLogic';
import {
  CautionCard,
  Chip,
  ListRow,
  NotMedicalAdviceFooter,
  PillButton,
  Screen,
  SectionCard,
  Text,
} from '@/ui/components';
import { Check, Pill } from '@/ui/icons';
import { useTheme } from '@/ui/theme';

const WEEKDAYS: { day: DayOfWeek; label: string }[] = [
  { day: 0, label: 'Sun' },
  { day: 1, label: 'Mon' },
  { day: 2, label: 'Tue' },
  { day: 3, label: 'Wed' },
  { day: 4, label: 'Thu' },
  { day: 5, label: 'Fri' },
  { day: 6, label: 'Sat' },
];

export default function AddTreatmentScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { t } = useTranslation();
  const content = getContent();

  const isAdult = useAppStore((s) => s.onboarding.isAdult);
  const sex = useAppStore((s) => s.hairProfile.sex);
  const screenerTriggers = useAppStore((s) => s.onboarding.screenerTriggers);
  const addTreatment = useAppStore((s) => s.addTreatment);

  // If onboarding wasn't completed yet, treat as adult only after user confirms age in onboarding.
  const eligibility = useMemo(() => ({ isAdult, sex }), [isAdult, sex]);
  const presets = useMemo(
    () => listEligibleTreatmentPresets(eligibility, content),
    [eligibility, content]
  );

  const [selectedPresetId, setSelectedPresetId] = useState<string | null>(null);
  const [gateConfirmed, setGateConfirmed] = useState(false);
  const [variant, setVariant] = useState<'solution' | 'foam'>('solution');
  const [minoxFreq, setMinoxFreq] = useState<'once' | 'twice'>('twice');
  const [ketoStrength, setKetoStrength] = useState<'1_otc' | '2_rx'>('1_otc');
  const [ketoDays, setKetoDays] = useState<DayOfWeek[]>([1, 4]); // Mon & Thu (3-4 day gap)
  const [customName, setCustomName] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedPreset = presets.find((p) => p.id === selectedPresetId) ?? null;
  const minoxScreener = shouldShowMinoxidilScreenerCard(screenerTriggers, content);

  const toggleKetoDay = (day: DayOfWeek) => {
    setErrorMsg(null);
    const next = ketoDays.includes(day)
      ? ketoDays.filter((d) => d !== day)
      : [...ketoDays, day].sort((a, b) => a - b);
    if (ketoStrength === '1_otc' && next.length > 0 && !isValidKetoconazoleOtcWeekdays(next)) {
      setErrorMsg(t('treatments.ketoGapError'));
      return;
    }
    setKetoDays(next);
  };

  const buildSchedule = (): IntakeSchedule => {
    if (selectedPresetId === 'minoxidil_topical') {
      return {
        kind: 'daily',
        times: minoxFreq === 'twice' ? ['08:00', '20:00'] : ['20:00'],
      };
    }
    if (selectedPresetId === 'ketoconazole_shampoo') {
      return ketoStrength === '2_rx'
        ? { kind: 'as_directed' }
        : { kind: 'weekdays', days: ketoDays, times: ['20:00'] };
    }
    if (selectedPresetId === 'generic_weekday_shampoo') {
      return { kind: 'weekdays', days: [1, 4], times: ['20:00'] };
    }
    if (selectedPresetId === 'generic_every_n_days') {
      return { kind: 'every_n_days', intervalDays: 7, times: ['20:00'] };
    }
    if (selectedPresetId === 'generic_twice_daily_topical') {
      return { kind: 'daily', times: ['08:00', '20:00'] };
    }
    return { kind: 'daily', times: ['09:00'] };
  };

  const handleCreate = () => {
    if (!selectedPresetId) return;
    setErrorMsg(null);
    const { result, treatment } = addTreatment({
      presetId: selectedPresetId,
      name: customName.trim() || undefined,
      variant: selectedPresetId === 'minoxidil_topical' ? variant : null,
      strength: selectedPresetId === 'ketoconazole_shampoo' ? ketoStrength : null,
      schedule: buildSchedule(),
      gateConfirmed,
    });
    if (!result.ok || !treatment) {
      setErrorMsg(
        result.error === 'ketoconazole_gap_too_short'
          ? t('treatments.ketoGapError')
          : content.treatment_presets.global_rules[0] ?? ''
      );
      return;
    }
    router.replace({ pathname: '/treatments/[id]', params: { id: treatment.id } });
  };

  const needsPrescriptionGate =
    selectedPresetId === 'finasteride' ||
    selectedPresetId === 'other_prescription' ||
    (selectedPresetId === 'ketoconazole_shampoo' && ketoStrength === '2_rx');
  const needsLabelGate = selectedPresetId === 'minoxidil_topical';

  return (
    <Screen testID="treatments-add-screen" edges={['top', 'left', 'right', 'bottom']}>
      <Text variant="title">{t('treatments.addTitle')}</Text>
      <Text tone="secondary">{content.treatment_presets.global_rules[0]}</Text>

      <SectionCard>
        <View style={{ gap: theme.spacing.s8 }}>
          {presets.map((preset) => (
            <ListRow
              key={preset.id}
              testID={`preset-pick-${preset.id}`}
              icon={selectedPresetId === preset.id ? Check : Pill}
              title={preset.name}
              onPress={() => {
                setSelectedPresetId(preset.id);
                setGateConfirmed(false);
                setErrorMsg(null);
              }}
            />
          ))}
        </View>
      </SectionCard>

      <SectionCard title={t('treatments.genericTitle')}>
        <View style={{ gap: theme.spacing.s8 }}>
          {(
            [
              ['generic_daily_tablet', t('treatments.genericDailyTablet')],
              ['generic_twice_daily_topical', t('treatments.genericTwiceDailyTopical')],
              ['generic_weekday_shampoo', t('treatments.genericWeekdayShampoo')],
              ['generic_every_n_days', t('treatments.genericEveryNDays')],
            ] as const
          ).map(([id, label]) => (
            <ListRow
              key={id}
              testID={`preset-pick-${id}`}
              icon={selectedPresetId === id ? Check : Pill}
              title={label}
              onPress={() => {
                setSelectedPresetId(id);
                setGateConfirmed(true);
                setErrorMsg(null);
              }}
            />
          ))}
        </View>
      </SectionCard>

      {selectedPresetId ? (
        <SectionCard title={selectedPreset?.name ?? t('treatments.genericTitle')}>
          {selectedPresetId === 'minoxidil_topical' && minoxScreener.show ? (
            <CautionCard
              testID="minoxidil-screener-card"
              title={t('dermatologist.title')}
              body={minoxScreener.labelFact ?? t('dermatologist.body')}
            />
          ) : null}

          {selectedPresetId === 'minoxidil_topical' ? (
            <>
              <Text variant="label" tone="secondary">
                {t('treatments.variantTitle')}
              </Text>
              <View style={{ flexDirection: 'row', gap: theme.spacing.s8 }}>
                <Chip
                  label="Solution"
                  selected={variant === 'solution'}
                  onPress={() => setVariant('solution')}
                />
                <Chip
                  label="Foam"
                  selected={variant === 'foam'}
                  onPress={() => setVariant('foam')}
                />
              </View>
              <Text variant="label" tone="secondary">
                {t('treatments.scheduleTitle')}
              </Text>
              {selectedPreset?.default_schedule ? (
                <Text variant="caption" tone="secondary">
                  {selectedPreset.default_schedule}
                </Text>
              ) : null}
              <View style={{ flexDirection: 'row', gap: theme.spacing.s8 }}>
                <Chip
                  label={t('treatments.onceDaily')}
                  selected={minoxFreq === 'once'}
                  onPress={() => setMinoxFreq('once')}
                />
                <Chip
                  label={t('treatments.twiceDaily')}
                  selected={minoxFreq === 'twice'}
                  onPress={() => setMinoxFreq('twice')}
                />
              </View>
            </>
          ) : null}

          {selectedPresetId === 'ketoconazole_shampoo' ? (
            <>
              <Text variant="caption" tone="secondary">
                {t('treatments.ketoOffLabelNotice')}
              </Text>
              <Text variant="label" tone="secondary">
                {t('treatments.ketoStrengthTitle')}
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.s8 }}>
                <Chip
                  testID="keto-strength-otc"
                  label={t('treatments.ketoOtc')}
                  selected={ketoStrength === '1_otc'}
                  onPress={() => {
                    setKetoStrength('1_otc');
                    setGateConfirmed(true);
                  }}
                />
                <Chip
                  testID="keto-strength-rx"
                  label={t('treatments.ketoRx')}
                  selected={ketoStrength === '2_rx'}
                  onPress={() => {
                    setKetoStrength('2_rx');
                    setGateConfirmed(false);
                  }}
                />
              </View>
              {ketoStrength === '1_otc' ? (
                <>
                  <Text variant="label" tone="secondary">
                    {t('treatments.ketoWeekdaysTitle')}
                  </Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.s8 }}>
                    {WEEKDAYS.map((w) => (
                      <Chip
                        key={w.day}
                        testID={`keto-day-${w.day}`}
                        label={w.label}
                        selected={ketoDays.includes(w.day)}
                        onPress={() => toggleKetoDay(w.day)}
                      />
                    ))}
                  </View>
                </>
              ) : (
                <Text variant="caption" tone="secondary">
                  {t('treatments.ketoRxHint')}
                </Text>
              )}
            </>
          ) : null}

          {(selectedPresetId === 'other_prescription' ||
            selectedPresetId.startsWith('generic_')) ? (
            <TextInput
              testID="treatment-custom-name"
              value={customName}
              onChangeText={setCustomName}
              placeholder={t('treatments.otherNamePlaceholder')}
              placeholderTextColor={theme.colors.textSecondary}
              style={{
                backgroundColor: theme.colors.bgCardRaised,
                color: theme.colors.textPrimary,
                padding: theme.spacing.s12,
                borderRadius: theme.radius.inner,
                minHeight: theme.minTouchTarget,
              }}
            />
          ) : null}

          {needsLabelGate ? (
            <Chip
              testID="treatment-gate-confirm"
              label={t('treatments.gateConfirmLabel')}
              selected={gateConfirmed}
              onPress={() => setGateConfirmed((v) => !v)}
            />
          ) : null}

          {needsPrescriptionGate ? (
            <Chip
              testID="treatment-gate-confirm"
              label={t('treatments.gateConfirmPrescribed')}
              selected={gateConfirmed}
              onPress={() => setGateConfirmed((v) => !v)}
            />
          ) : null}

          {errorMsg ? <CautionCard title={t('treatments.addTitle')} body={errorMsg} /> : null}

          <PillButton
            testID="treatment-save-button"
            label={t('common.save')}
            onPress={handleCreate}
          />
        </SectionCard>
      ) : null}

      <NotMedicalAdviceFooter />
    </Screen>
  );
}
