import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { getContent } from '@/content';
import { useAppStore } from '@/data/appStore';
import type { DayOfWeek, IntakeSchedule } from '@/db/schema';
import {
  isValidKetoconazoleOtcWeekdays,
  listEligibleTreatmentPresets,
  listPendingOnboardingPresets,
  requiresPrescriptionConfirmation,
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
  SwitchRow,
  Text,
  TextField,
  TimeStepper,
} from '@/ui/components';
import { useFormat } from '@/ui/format';
import { Pill } from '@/ui/icons';
import { useTheme } from '@/ui/theme';

const WEEKDAYS: readonly DayOfWeek[] = [0, 1, 2, 3, 4, 5, 6];

const MIN_INTERVAL_DAYS = 2;
const MAX_INTERVAL_DAYS = 180;
const INTERVAL_OPTIONS = [7, 10, 14, 28] as const;

export default function AddTreatmentScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { t } = useTranslation();
  const format = useFormat();
  const content = getContent();

  const isAdult = useAppStore((s) => s.onboarding.isAdult);
  const sex = useAppStore((s) => s.hairProfile.sex);
  const screenerTriggers = useAppStore((s) => s.onboarding.screenerTriggers);
  const selectedInOnboarding = useAppStore((s) => s.onboarding.selectedTreatmentPresets);
  const treatments = useAppStore((s) => s.treatments);
  const addTreatment = useAppStore((s) => s.addTreatment);

  // If onboarding wasn't completed yet, treat as adult only after user confirms age in onboarding.
  const eligibility = useMemo(() => ({ isAdult, sex }), [isAdult, sex]);
  const presets = useMemo(
    () => listEligibleTreatmentPresets(eligibility, content),
    [eligibility, content]
  );

  // Treatments ticked in onboarding that still have no reminder.
  const pendingPresets = useMemo(
    () => listPendingOnboardingPresets(selectedInOnboarding, treatments, eligibility, content),
    [selectedInOnboarding, treatments, eligibility, content]
  );

  // Opens on the first treatment the user said they already use.
  const [selectedPresetId, setSelectedPresetId] = useState<string | null>(
    () => pendingPresets[0]?.id ?? null
  );
  const [savedName, setSavedName] = useState<string | null>(null);
  const [gateConfirmed, setGateConfirmed] = useState(false);
  const [variant, setVariant] = useState<'solution' | 'foam'>('solution');
  const [minoxFreq, setMinoxFreq] = useState<'once' | 'twice'>('twice');
  const [ketoStrength, setKetoStrength] = useState<'1_otc' | '2_rx'>('1_otc');
  const [ketoDays, setKetoDays] = useState<DayOfWeek[]>([1, 4]); // Mon & Thu (3-4 day gap)
  const [intervalText, setIntervalText] = useState('7');
  // Times the person changed; the preset's own times apply until then.
  const [customTimes, setCustomTimes] = useState<string[] | null>(null);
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

  const presetSchedule = (): IntakeSchedule => {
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
      return { kind: 'every_n_days', intervalDays: Number(intervalText), times: ['20:00'] };
    }
    if (selectedPresetId === 'generic_twice_daily_topical') {
      return { kind: 'daily', times: ['08:00', '20:00'] };
    }
    return { kind: 'daily', times: ['09:00'] };
  };

  const schedule = presetSchedule();
  const times = schedule.kind === 'as_directed' ? [] : (customTimes ?? schedule.times);
  const buildSchedule = (): IntakeSchedule =>
    schedule.kind === 'as_directed' ? schedule : { ...schedule, times: [...times].sort() };

  const handleCreate = () => {
    if (!selectedPresetId) return;
    setErrorMsg(null);
    if (selectedPresetId === 'generic_every_n_days') {
      const days = Number(intervalText);
      if (!Number.isInteger(days) || days < MIN_INTERVAL_DAYS || days > MAX_INTERVAL_DAYS) {
        setErrorMsg(
          t('treatments.intervalError', { min: MIN_INTERVAL_DAYS, max: MAX_INTERVAL_DAYS })
        );
        return;
      }
    }
    const { result, treatment } = addTreatment({
      presetId: selectedPresetId,
      name: customName.trim() || genericLabels[selectedPresetId],
      variant: selectedPresetId === 'minoxidil_topical' ? variant : null,
      strength: selectedPresetId === 'ketoconazole_shampoo' ? ketoStrength : null,
      schedule: buildSchedule(),
      gateConfirmed,
    });
    if (!result.ok || !treatment) {
      setErrorMsg(
        result.error === 'ketoconazole_gap_too_short'
          ? t('treatments.ketoGapError')
          : t('treatments.confirmFirst')
      );
      return;
    }
    // More onboarding picks waiting: stay here and move on to the next one.
    const nextPending = pendingPresets.find((p) => p.id !== selectedPresetId);
    if (nextPending) {
      setSavedName(treatment.name);
      setSelectedPresetId(nextPending.id);
      setGateConfirmed(false);
      setCustomName('');
      setCustomTimes(null);
      return;
    }
    // Leave the list beneath the new treatment, so Back goes list -> Today.
    router.dismissTo('/treatments');
    router.push({ pathname: '/treatments/[id]', params: { id: treatment.id } });
  };

  const pickPreset = (presetId: string, confirmed: boolean) => {
    setSelectedPresetId(presetId);
    setGateConfirmed(confirmed);
    setErrorMsg(null);
    setSavedName(null);
    setCustomTimes(null);
  };

  const needsPrescriptionGate =
    selectedPresetId !== null &&
    requiresPrescriptionConfirmation(
      selectedPresetId,
      selectedPresetId === 'ketoconazole_shampoo' ? ketoStrength : null
    );
  const genericLabels: Record<string, string> = {
    generic_daily_tablet: t('treatments.genericDailyTablet'),
    generic_twice_daily_topical: t('treatments.genericTwiceDailyTopical'),
    generic_weekday_shampoo: t('treatments.genericWeekdayShampoo'),
    generic_every_n_days: t('treatments.genericEveryNDays'),
  };
  const needsLabelGate = selectedPresetId === 'minoxidil_topical';

  return (
    <Screen testID="treatments-add-screen" edges={['left', 'right', 'bottom']}>
      <Text variant="title">{t('treatments.addTitle')}</Text>
      <Text tone="secondary">{t('treatments.followLabel')}</Text>

      {savedName ? (
        <Text testID="treatment-saved-notice" variant="caption" tone="accent">
          {t('treatments.savedNotice', { name: savedName })}
        </Text>
      ) : null}

      {pendingPresets.length > 0 ? (
        <SectionCard testID="treatments-pending-card" title={t('treatments.pendingTitle')}>
          <Text variant="caption" tone="secondary">
            {t('treatments.pendingBody')}
          </Text>
          <View style={{ gap: theme.spacing.s8 }}>
            {pendingPresets.map((preset) => (
              <ListRow
                key={preset.id}
                testID={`pending-pick-${preset.id}`}
                icon={Pill}
                title={preset.name}
                selected={selectedPresetId === preset.id}
                onPress={() => pickPreset(preset.id, false)}
              />
            ))}
          </View>
        </SectionCard>
      ) : null}

      {selectedPresetId ? (
        <SectionCard title={selectedPreset?.name ?? genericLabels[selectedPresetId] ?? t('treatments.genericTitle')}>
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
                  label={t('treatments.variantSolution')}
                  selected={variant === 'solution'}
                  onPress={() => setVariant('solution')}
                />
                <Chip
                  label={t('treatments.variantFoam')}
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
                  onPress={() => {
                    setMinoxFreq('once');
                    setCustomTimes(null);
                  }}
                />
                <Chip
                  label={t('treatments.twiceDaily')}
                  selected={minoxFreq === 'twice'}
                  onPress={() => {
                    setMinoxFreq('twice');
                    setCustomTimes(null);
                  }}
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
                    {WEEKDAYS.map((day) => (
                      <Chip
                        key={day}
                        testID={`keto-day-${day}`}
                        label={format.weekday(day)}
                        selected={ketoDays.includes(day)}
                        onPress={() => toggleKetoDay(day)}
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

          {selectedPresetId === 'generic_every_n_days' ? (
            <>
              <Text variant="label" tone="secondary">
                {t('treatments.intervalTitle')}
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.s8 }}>
                {INTERVAL_OPTIONS.map((days) => (
                  <Chip
                    key={days}
                    testID={`interval-days-${days}`}
                    label={t('treatments.intervalOption', { days })}
                    selected={intervalText === String(days)}
                    onPress={() => {
                      setIntervalText(String(days));
                      setErrorMsg(null);
                    }}
                  />
                ))}
              </View>
              <TextField
                testID="interval-days-input"
                value={intervalText}
                onChangeText={(text) => {
                  setIntervalText(text.replace(/[^0-9]/g, ''));
                  setErrorMsg(null);
                }}
                keyboardType="number-pad"
                maxLength={3}
                accessibilityLabel={t('treatments.intervalTitle')}
              />
              <Text variant="caption" tone="secondary">
                {t('treatments.intervalHint')}
              </Text>
            </>
          ) : null}

          {(selectedPresetId === 'other_prescription' ||
            selectedPresetId.startsWith('generic_')) ? (
            <TextField
              testID="treatment-custom-name"
              value={customName}
              onChangeText={setCustomName}
              placeholder={t('treatments.otherNamePlaceholder')}
            />
          ) : null}

          {times.map((time, index) => (
            <TimeStepper
              key={index}
              testID={`treatment-time-${index}`}
              label={
                times.length > 1
                  ? t('treatments.reminderTimeNumber', { number: index + 1 })
                  : t('treatments.reminderTime')
              }
              value={time}
              onChange={(next) =>
                setCustomTimes(times.map((value, i) => (i === index ? next : value)))
              }
            />
          ))}

          {needsLabelGate ? (
            <SwitchRow
              testID="treatment-gate-confirm"
              title={t('treatments.gateConfirmLabel')}
              value={gateConfirmed}
              onChange={setGateConfirmed}
            />
          ) : null}

          {needsPrescriptionGate ? (
            <SwitchRow
              testID="treatment-gate-confirm"
              title={t('treatments.gateConfirmPrescribed')}
              value={gateConfirmed}
              onChange={setGateConfirmed}
            />
          ) : null}

          {errorMsg ? <CautionCard title={t('treatments.addTitle')} body={errorMsg} /> : null}

          <PillButton
            testID="treatment-save-button"
            label={t('common.save')}
            onPress={handleCreate}
          />
          <PillButton
            testID="treatment-choose-other"
            variant="secondary"
            label={t('treatments.chooseOther')}
            onPress={() => setSelectedPresetId(null)}
          />
        </SectionCard>
      ) : (
        <>
          <SectionCard>
            <View style={{ gap: theme.spacing.s8 }}>
              {presets.map((preset) => (
                <ListRow
                  key={preset.id}
                  testID={`preset-pick-${preset.id}`}
                  icon={Pill}
                  title={preset.name}
                  onPress={() => pickPreset(preset.id, false)}
                />
              ))}
            </View>
          </SectionCard>

          <SectionCard title={t('treatments.genericTitle')}>
            <View style={{ gap: theme.spacing.s8 }}>
              {Object.entries(genericLabels).map(([id, label]) => (
                <ListRow
                  key={id}
                  testID={`preset-pick-${id}`}
                  icon={Pill}
                  title={label}
                  onPress={() => pickPreset(id, true)}
                />
              ))}
            </View>
          </SectionCard>
        </>
      )}

      <NotMedicalAdviceFooter />
    </Screen>
  );
}
