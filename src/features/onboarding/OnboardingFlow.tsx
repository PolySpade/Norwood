/**
 * Complete 9-step Onboarding flow (master prompt section 4 & 4.1, decisions 3 & 8).
 *
 * Order:
 * 1. Age gate (18+ only)
 * 2. Not-a-medical-device notice, acknowledged
 * 3. Consent screens (one purpose per screen, separately accepted)
 * 4. Goals (hair, scalp, stress, sleep)
 * 5. Hair profile (quick picks -> review, OR one question per screen + skippable Sex -> review)
 * 6. Safety screener from `see_a_doctor_triggers`
 * 7. Current treatments ("Are you already using any of these?")
 * 8. Routine template from `routine_templates`
 * 9. Optional extras (wearable / monthly photo reminder) -> Finish
 */
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, Pressable, View } from 'react-native';

import { getContent, visible } from '@/content';
import { useAppStore, type GoalId } from '@/data/appStore';
import { toLocalDate } from '@/db/helpers';
import type { HairProfileAnswers, Sex } from '@/db/schema';
import { HairlinePatternSvg, NorwoodStageSvg } from '@/features/assessment/HairlineDiagramSvg';
import {
  HAIRLINE_PATTERNS,
  NORWOOD_STAGES,
  defaultDetailsForPattern,
  evaluateNorwoodAssessment,
  formatNorwoodCode,
  formatPatternCode,
  readSavedAssessment,
  writeAssessmentToAnswers,
  type HairlinePatternId,
  type NorwoodStageId,
} from '@/features/assessment/norwoodAssessment';
import { listEligibleTreatmentPresets } from '@/features/treatments/treatmentLogic';
import {
  CautionCard,
  Chip,
  IconButton,
  ListRow,
  LogoMark,
  NotMedicalAdviceFooter,
  PillButton,
  PillButtonPair,
  ProgressBar,
  Screen,
  SectionCard,
  SwitchRow,
  Text,
} from '@/ui/components';
import { ArrowLeft, ClipboardCheck } from '@/ui/icons';
import { useTheme } from '@/ui/theme';

import { CalendarCheck, Camera, Check, HeartPulse, Pill, Shield, Sparkles } from './onboardingIcons';

export type OnboardingStep =
  | 'age'
  | 'age_blocked'
  | 'notice'
  | 'consent_local'
  | 'consent_photo'
  | 'consent_wearable'
  | 'goals'
  | 'hair_quick_picks'
  | 'hair_questions'
  | 'hair_sex'
  | 'hair_pattern'
  | 'hair_summary'
  | 'screener'
  | 'treatments'
  | 'template'
  | 'finish';

const TOTAL_DISPLAY_STEPS = 9;

function stepNumberFor(step: OnboardingStep): number {
  switch (step) {
    case 'age':
    case 'age_blocked':
      return 1;
    case 'notice':
      return 2;
    case 'consent_local':
    case 'consent_photo':
    case 'consent_wearable':
      return 3;
    case 'goals':
      return 4;
    case 'hair_quick_picks':
    case 'hair_questions':
    case 'hair_sex':
    case 'hair_pattern':
    case 'hair_summary':
      return 5;
    case 'screener':
      return 6;
    case 'treatments':
      return 7;
    case 'template':
      return 8;
    case 'finish':
      return 9;
  }
}

function formatOptionLabel(option: string): string {
  return option
    .replace(/_/g, ' ')
    .replace(/^\w/, (c) => c.toUpperCase());
}

export interface OnboardingFlowProps {
  onComplete: (selectedTreatments: string[]) => void;
}

export function OnboardingFlow({ onComplete }: OnboardingFlowProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const content = getContent();

  const setAgeConfirmed = useAppStore((s) => s.setAgeConfirmed);
  const setNotMedicalDeviceAck = useAppStore((s) => s.setNotMedicalDeviceAck);
  const recordConsent = useAppStore((s) => s.recordConsent);
  const setGoals = useAppStore((s) => s.setGoals);
  const setHairProfile = useAppStore((s) => s.setHairProfile);
  const setScreenerTriggers = useAppStore((s) => s.setScreenerTriggers);
  const setSelectedTreatmentPresets = useAppStore((s) => s.setSelectedTreatmentPresets);
  const applyRoutineTemplate = useAppStore((s) => s.applyRoutineTemplate);
  const addHabit = useAppStore((s) => s.addHabit);
  const completeOnboarding = useAppStore((s) => s.completeOnboarding);

  const [step, setStepOnly] = useState<OnboardingStep>('age');
  const [history, setHistory] = useState<{ step: OnboardingStep; questionIndex: number }[]>([]);
  const [localConsentError, setLocalConsentError] = useState(false);
  const [goals, setLocalGoals] = useState<GoalId[]>([]);
  const [answers, setAnswers] = useState<HairProfileAnswers>({});
  const [quickPickId, setQuickPickId] = useState<string | null>(null);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [sex, setSex] = useState<Sex | null>(null);
  const [hairlinePattern, setHairlinePattern] = useState<HairlinePatternId | null>(null);
  const [norwoodStage, setNorwoodStage] = useState<NorwoodStageId | null>(null);
  const [screener, setScreener] = useState<string[]>([]);
  const [pickedTreatments, setPickedTreatments] = useState<string[]>([]);
  const [pickedTemplate, setPickedTemplate] = useState<string>(
    content.routine_templates[0]?.id ?? 'starter_gentle'
  );
  const [schedulePhotoReminder, setSchedulePhotoReminder] = useState(false);

  const remember = () => setHistory((prev) => [...prev, { step, questionIndex }]);
  const setStep = (next: OnboardingStep) => {
    remember();
    setStepOnly(next);
  };
  const goToQuestion = (index: number) => {
    remember();
    setQuestionIndex(index);
    setStepOnly('hair_questions');
  };
  const goBack = useCallback(() => {
    const previous = history[history.length - 1];
    if (!previous) return false;
    setHistory(history.slice(0, -1));
    setQuestionIndex(previous.questionIndex);
    setStepOnly(previous.step);
    return true;
  }, [history]);

  // Android's back gesture moves one step back instead of leaving the app.
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', goBack);
    return () => subscription.remove();
  }, [goBack]);

  const questions = visible(content.hair_profile.questions);
  const quickPicks = visible(content.hair_profile.quick_picks);
  const triggers = visible(content.see_a_doctor_triggers);
  const templates = visible(content.routine_templates);
  const eligiblePresets = listEligibleTreatmentPresets({ isAdult: true, sex });

  const stepNum = stepNumberFor(step);

  const toggleGoal = (id: GoalId) => {
    setLocalGoals((prev) => (prev.includes(id) ? prev.filter((g) => g !== id) : [...prev, id]));
  };

  const toggleAnswer = (questionId: string, option: string, multi?: boolean) => {
    setAnswers((prev) => {
      if (!multi) {
        return { ...prev, [questionId]: option };
      }
      const existing = prev[questionId];
      const list = Array.isArray(existing) ? existing : existing ? [existing] : [];
      const next = list.includes(option) ? list.filter((o) => o !== option) : [...list, option];
      return { ...prev, [questionId]: next };
    });
  };

  const isOptionSelected = (questionId: string, option: string): boolean => {
    const val = answers[questionId];
    if (Array.isArray(val)) return val.includes(option);
    return val === option;
  };

  const finishAll = () => {
    setGoals(goals);
    setHairProfile({ answers, quickPickId, sex });
    setScreenerTriggers(screener);
    setSelectedTreatmentPresets(pickedTreatments);
    applyRoutineTemplate(pickedTemplate);
    if (schedulePhotoReminder) {
      addHabit({
        sourceKind: 'database',
        sourceCollection: 'system_habits',
        sourceId: 'progress_photo',
        name:
          content.system_habits.find((h) => h.id === 'progress_photo')?.name ??
          'Progress photo session',
        daysOfWeek: [0],
        timeOfDay: '10:00',
        reminderEnabled: true,
      });
    }
    completeOnboarding();
    onComplete(pickedTreatments);
  };

  return (
    <Screen testID="onboarding-screen" edges={['top', 'left', 'right', 'bottom']}>
      {step !== 'age_blocked' ? (
        <View style={{ gap: theme.spacing.s8 }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: theme.spacing.s8,
              minHeight: theme.minTouchTarget,
            }}>
            {history.length > 0 ? (
              <IconButton
                testID="onboarding-back"
                variant="round"
                icon={ArrowLeft}
                accessibilityLabel={t('common.back')}
                onPress={goBack}
              />
            ) : null}
            <Text variant="label" tone="secondary">
              {t('onboarding.stepProgress', { current: stepNum, total: TOTAL_DISPLAY_STEPS })}
            </Text>
          </View>
          <ProgressBar
            value={stepNum / TOTAL_DISPLAY_STEPS}
            accessibilityLabel={t('onboarding.stepProgress', {
              current: stepNum,
              total: TOTAL_DISPLAY_STEPS,
            })}
          />
        </View>
      ) : null}

      {step === 'age' ? (
        <View style={{ alignItems: 'center', gap: theme.spacing.s8, paddingVertical: theme.spacing.s24 }}>
          <LogoMark size={104} />
          <Text variant="title">{t('app.name')}</Text>
          <Text tone="secondary" style={{ textAlign: 'center' }}>
            {t('onboarding.welcome')}
          </Text>
        </View>
      ) : null}

      {step === 'age' ? (
        <SectionCard testID="onboarding-age" title={t('onboarding.age.title')}>
          <Text>{t('onboarding.age.body')}</Text>
          <PillButton
            testID="onboarding-age-confirm"
            label={t('onboarding.age.confirm')}
            onPress={() => {
              setAgeConfirmed(true);
              setStep('notice');
            }}
          />
          <PillButton
            testID="onboarding-age-under"
            variant="secondary"
            label={t('onboarding.age.underAge')}
            onPress={() => {
              setAgeConfirmed(false);
              setStep('age_blocked');
            }}
          />
          {__DEV__ ? (
            <PillButton
              testID="onboarding-dev-skip"
              variant="secondary"
              label={t('onboarding.devSkip')}
              onPress={() => {
                setAgeConfirmed(true);
                setNotMedicalDeviceAck(true);
                recordConsent('local_health_data', true);
                applyRoutineTemplate(content.routine_templates[0]?.id ?? 'starter_gentle');
                completeOnboarding();
                onComplete([]);
              }}
            />
          ) : null}
        </SectionCard>
      ) : null}

      {step === 'age_blocked' ? (
        <CautionCard
          testID="onboarding-age-blocked"
          title={t('onboarding.age.blockedTitle')}
          body={t('onboarding.age.blockedBody')}
          actionLabel={t('common.back')}
          onAction={() => setStep('age')}
        />
      ) : null}

      {step === 'notice' ? (
        <SectionCard testID="onboarding-notice" title={t('onboarding.notice.title')}>
          <Text>{t('disclaimer.notMedicalAdvice')}</Text>
          <PillButton
            testID="onboarding-notice-accept"
            label={t('onboarding.notice.acknowledge')}
            onPress={() => {
              setNotMedicalDeviceAck(true);
              setStep('consent_local');
            }}
          />
        </SectionCard>
      ) : null}

      {step === 'consent_local' ? (
        <SectionCard testID="onboarding-consent-local" title={t('onboarding.consent.localTitle')}>
          <Text>{t('onboarding.consent.localBody')}</Text>
          {localConsentError ? (
            <CautionCard
              title={t('onboarding.consent.localTitle')}
              body={t('onboarding.consent.localRequiredHint')}
            />
          ) : null}
          <PillButton
            testID="onboarding-consent-local-allow"
            label={t('onboarding.consent.localAccept')}
            leadingIcon={Shield}
            onPress={() => {
              setLocalConsentError(false);
              recordConsent('local_health_data', true);
              setStep('consent_photo');
            }}
          />
          <PillButton
            testID="onboarding-consent-local-decline"
            variant="secondary"
            label={t('onboarding.consent.localDecline')}
            onPress={() => {
              recordConsent('local_health_data', false);
              setLocalConsentError(true);
            }}
          />
        </SectionCard>
      ) : null}

      {step === 'consent_photo' ? (
        <SectionCard testID="onboarding-consent-photo" title={t('onboarding.consent.photoTitle')}>
          <Text>{t('onboarding.consent.photoBody')}</Text>
          <PillButton
            testID="onboarding-consent-photo-allow"
            label={t('onboarding.consent.allow')}
            leadingIcon={Camera}
            onPress={() => {
              recordConsent('photo_storage', true);
              setStep('consent_wearable');
            }}
          />
          <PillButton
            testID="onboarding-consent-photo-skip"
            variant="secondary"
            label={t('onboarding.consent.skipForNow')}
            onPress={() => {
              recordConsent('photo_storage', false);
              setStep('consent_wearable');
            }}
          />
        </SectionCard>
      ) : null}

      {step === 'consent_wearable' ? (
        <SectionCard
          testID="onboarding-consent-wearable"
          title={t('onboarding.consent.wearableTitle')}>
          <Text>{t('onboarding.consent.wearableBody')}</Text>
          <PillButton
            testID="onboarding-consent-wearable-allow"
            label={t('onboarding.consent.allow')}
            leadingIcon={HeartPulse}
            onPress={() => {
              recordConsent('wearable_sync', true);
              setStep('goals');
            }}
          />
          <PillButton
            testID="onboarding-consent-wearable-skip"
            variant="secondary"
            label={t('onboarding.consent.skipForNow')}
            onPress={() => {
              recordConsent('wearable_sync', false);
              setStep('goals');
            }}
          />
        </SectionCard>
      ) : null}

      {step === 'goals' ? (
        <SectionCard testID="onboarding-goals" title={t('onboarding.goals.title')}>
          <Text tone="secondary">{t('onboarding.goals.subtitle')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.s8 }}>
            {(
              [
                ['hair', t('onboarding.goals.hair')],
                ['scalp', t('onboarding.goals.scalp')],
                ['stress', t('onboarding.goals.stress')],
                ['sleep', t('onboarding.goals.sleep')],
              ] as const
            ).map(([id, label]) => (
              <Chip
                key={id}
                testID={`onboarding-goal-${id}`}
                label={label}
                selected={goals.includes(id)}
                onPress={() => toggleGoal(id)}
              />
            ))}
          </View>
          <PillButton
            testID="onboarding-goals-next"
            label={t('common.continue')}
            onPress={() => setStep('hair_quick_picks')}
          />
        </SectionCard>
      ) : null}

      {step === 'hair_quick_picks' ? (
        <SectionCard
          testID="onboarding-hair-quick-picks"
          title={t('onboarding.hairProfile.quickPickTitle')}>
          <Text tone="secondary">{t('onboarding.hairProfile.quickPickSubtitle')}</Text>
          <View style={{ gap: theme.spacing.s8 }}>
            {quickPicks.map((pick) => (
              <ListRow
                key={pick.id}
                testID={`quick-pick-${pick.id}`}
                icon={Sparkles}
                title={pick.label}
                onPress={() => {
                  setQuickPickId(pick.id);
                  setAnswers({ ...pick.sets });
                  setStep('hair_sex');
                }}
              />
            ))}
            <PillButton
              testID="hair-setup-myself"
              variant="secondary"
              label={t('onboarding.hairProfile.setUpMyself')}
              onPress={() => {
                setQuickPickId(null);
                goToQuestion(0);
              }}
            />
          </View>
        </SectionCard>
      ) : null}

      {step === 'hair_questions' && questions[questionIndex] ? (
        <SectionCard
          testID={`onboarding-hair-q-${questions[questionIndex]!.id}`}
          title={questions[questionIndex]!.label}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.s8 }}>
            {questions[questionIndex]!.options.map((option) => (
              <Chip
                key={option}
                testID={`hair-opt-${questions[questionIndex]!.id}-${option}`}
                label={formatOptionLabel(option)}
                selected={isOptionSelected(questions[questionIndex]!.id, option)}
                onPress={() =>
                  toggleAnswer(
                    questions[questionIndex]!.id,
                    option,
                    questions[questionIndex]!.multi
                  )
                }
              />
            ))}
          </View>
          <PillButtonPair
            previous={{
              label: t('common.skip'),
              icon: null,
              onPress: () => {
                if (questionIndex + 1 < questions.length) {
                  goToQuestion(questionIndex + 1);
                } else {
                  setStep('hair_sex');
                }
              },
            }}
            next={{
              label: t('common.continue'),
              onPress: () => {
                if (questionIndex + 1 < questions.length) {
                  goToQuestion(questionIndex + 1);
                } else {
                  setStep('hair_sex');
                }
              },
            }}
          />
        </SectionCard>
      ) : null}

      {step === 'hair_sex' ? (
        <SectionCard testID="onboarding-sex" title={t('onboarding.hairProfile.sexTitle')}>
          <Text tone="secondary">{t('onboarding.hairProfile.sexSubtitle')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.s8 }}>
            {(
              [
                ['female', t('onboarding.hairProfile.sexFemale')],
                ['male', t('onboarding.hairProfile.sexMale')],
                ['prefer_not_to_say', t('onboarding.hairProfile.sexPreferNot')],
              ] as const
            ).map(([val, label]) => (
              <Chip
                key={val}
                testID={`onboarding-sex-${val}`}
                label={label}
                selected={sex === val}
                onPress={() => setSex(val)}
              />
            ))}
          </View>
          <PillButtonPair
            previous={{
              label: t('common.skip'),
              icon: null,
              onPress: () => {
                setSex(null);
                setStep('hair_pattern');
              },
            }}
            next={{
              label: t('common.continue'),
              onPress: () => setStep('hair_pattern'),
            }}
          />
        </SectionCard>
      ) : null}

      {step === 'hair_pattern' ? (
        <SectionCard
          testID="onboarding-hair-pattern"
          title={t('assessment.onboardingPatternTitle')}>
          <Text tone="secondary">{t('assessment.onboardingPatternSubtitle')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.s8 }}>
            {HAIRLINE_PATTERNS.map((id) => {
              const selected = hairlinePattern === id;
              return (
                <Pressable
                  key={id}
                  testID={`onboarding-pattern-${id}`}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => {
                    setHairlinePattern(id);
                    const defaults = defaultDetailsForPattern(id);
                    const evaluated = evaluateNorwoodAssessment({ pattern: id, ...defaults });
                    setNorwoodStage(evaluated.norwoodStage);
                  }}
                  style={{
                    width: '48%',
                    alignItems: 'center',
                    gap: theme.spacing.s4,
                    padding: theme.spacing.s8,
                    minHeight: theme.minTouchTarget,
                    borderRadius: theme.radius.inner,
                    borderWidth: selected ? 2 : 1,
                    borderColor: selected ? theme.colors.accent : theme.colors.outline,
                    backgroundColor: selected ? theme.colors.bgCardRaised : theme.colors.bgBase,
                  }}>
                  <HairlinePatternSvg pattern={id} size={64} selected={selected} />
                  <Text variant="label">{formatPatternCode(id)}</Text>
                </Pressable>
              );
            })}
          </View>

          {hairlinePattern ? (
            <View style={{ gap: theme.spacing.s8 }}>
              <Text variant="label">{t('assessment.onboardingNorwoodLabel')}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.s8 }}>
                {NORWOOD_STAGES.map((stageId) => {
                  const selected = norwoodStage === stageId;
                  return (
                    <Pressable
                      key={stageId}
                      testID={`onboarding-norwood-${stageId}`}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => setNorwoodStage(stageId)}
                      style={{
                        width: '23%',
                        alignItems: 'center',
                        gap: theme.spacing.s4,
                        padding: theme.spacing.s4,
                        minHeight: theme.minTouchTarget,
                        borderRadius: theme.radius.inner,
                        borderWidth: selected ? 2 : 1,
                        borderColor: selected ? theme.colors.accent : theme.colors.outline,
                        backgroundColor: selected
                          ? theme.colors.bgCardRaised
                          : theme.colors.bgBase,
                      }}>
                      <NorwoodStageSvg stage={stageId} size={48} selected={selected} />
                      <Text variant="caption">{formatNorwoodCode(stageId)}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}

          <PillButtonPair
            previous={{
              label: t('common.skip'),
              icon: null,
              onPress: () => {
                setHairlinePattern(null);
                setNorwoodStage(null);
                setStep('hair_summary');
              },
            }}
            next={{
              label: t('common.continue'),
              onPress: () => {
                if (hairlinePattern) {
                  const defaults = defaultDetailsForPattern(hairlinePattern);
                  const evaluated = evaluateNorwoodAssessment({
                    pattern: hairlinePattern,
                    ...defaults,
                  });
                  const result = {
                    ...evaluated,
                    norwoodStage: norwoodStage ?? evaluated.norwoodStage,
                  };
                  setAnswers((prev) =>
                    writeAssessmentToAnswers(prev, result, toLocalDate(new Date()))
                  );
                }
                setStep('hair_summary');
              },
            }}
          />
        </SectionCard>
      ) : null}

      {step === 'hair_summary' ? (
        <SectionCard
          testID="onboarding-hair-summary"
          title={t('onboarding.hairProfile.summaryTitle')}>
          <Text tone="secondary">{t('onboarding.hairProfile.summarySubtitle')}</Text>
          <View style={{ gap: theme.spacing.s8 }}>
            {questions.map((q) => {
              const current = answers[q.id];
              const summary = Array.isArray(current)
                ? current.map(formatOptionLabel).join(', ')
                : current
                  ? formatOptionLabel(current)
                  : t('common.none');
              return (
                <ListRow
                  key={q.id}
                  icon={Check}
                  title={q.label}
                  caption={summary}
                  onPress={() => {
                    goToQuestion(questions.findIndex((item) => item.id === q.id));
                  }}
                />
              );
            })}
          </View>
          {(() => {
            const saved = readSavedAssessment(answers);
            return (
              <ListRow
                testID="onboarding-summary-assessment"
                icon={Check}
                title={t('assessment.title')}
                caption={
                  saved
                    ? t('assessment.cardSummary', {
                        pattern: formatPatternCode(saved.pattern),
                        stage: formatNorwoodCode(saved.norwoodStage),
                      })
                    : t('assessment.notAssessedYet')
                }
                onPress={() => setStep('hair_pattern')}
              />
            );
          })()}
          <PillButton
            testID="onboarding-hair-summary-next"
            label={t('common.continue')}
            onPress={() => setStep('screener')}
          />
        </SectionCard>
      ) : null}

      {step === 'screener' ? (
        <SectionCard testID="onboarding-screener" title={t('onboarding.screener.title')}>
          <Text tone="secondary">{t('onboarding.screener.subtitle')}</Text>
          <View style={{ gap: theme.spacing.s8 }}>
            {triggers.map((tr) => (
              <ListRow
                key={tr.id}
                testID={`screener-${tr.id}`}
                icon={ClipboardCheck}
                title={tr.user_reports}
                selected={screener.includes(tr.id)}
                onPress={() =>
                  setScreener((prev) =>
                    prev.includes(tr.id) ? prev.filter((id) => id !== tr.id) : [...prev, tr.id]
                  )
                }
              />
            ))}
          </View>
          {screener.length > 0 ? (
            <CautionCard
              testID="screener-dermatologist-card"
              title={t('dermatologist.title')}
              body={t('dermatologist.body')}>
              {triggers
                .filter((tr) => screener.includes(tr.id))
                .map((tr) => (
                  <Text key={tr.id} variant="caption">
                    • {tr.user_reports}
                  </Text>
                ))}
            </CautionCard>
          ) : null}
          <PillButton
            testID="onboarding-screener-next"
            label={t('common.continue')}
            onPress={() => setStep('treatments')}
          />
        </SectionCard>
      ) : null}

      {step === 'treatments' ? (
        <SectionCard testID="onboarding-treatments" title={t('onboarding.treatments.title')}>
          <Text tone="secondary">{t('onboarding.treatments.subtitle')}</Text>
          <View style={{ gap: theme.spacing.s8 }}>
            {eligiblePresets.map((preset) => {
              const active = pickedTreatments.includes(preset.id);
              return (
                <ListRow
                  key={preset.id}
                  testID={`onboarding-treatment-${preset.id}`}
                  icon={Pill}
                  title={preset.name}
                  selected={active}
                  onPress={() =>
                    setPickedTreatments((prev) =>
                      prev.includes(preset.id)
                        ? prev.filter((id) => id !== preset.id)
                        : [...prev, preset.id]
                    )
                  }
                />
              );
            })}
          </View>
          <PillButton
            testID="onboarding-treatments-next"
            label={t('common.continue')}
            onPress={() => setStep('template')}
          />
        </SectionCard>
      ) : null}

      {step === 'template' ? (
        <SectionCard testID="onboarding-template" title={t('onboarding.template.title')}>
          <Text tone="secondary">{t('onboarding.template.subtitle')}</Text>
          <View style={{ gap: theme.spacing.s8 }}>
            {templates.map((tpl) => {
              const selected = pickedTemplate === tpl.id;
              return (
                <ListRow
                  key={tpl.id}
                  testID={`onboarding-template-${tpl.id}`}
                  icon={CalendarCheck}
                  title={tpl.name}
                  caption={tpl.for}
                  selected={selected}
                  onPress={() => setPickedTemplate(tpl.id)}
                />
              );
            })}
          </View>
          <PillButton
            testID="onboarding-template-next"
            label={t('common.continue')}
            onPress={() => setStep('finish')}
          />
        </SectionCard>
      ) : null}

      {step === 'finish' ? (
        <SectionCard testID="onboarding-finish" title={t('onboarding.finish.title')}>
          <Text tone="secondary">{t('onboarding.finish.subtitle')}</Text>
          <SwitchRow
            testID="onboarding-schedule-photos"
            icon={Camera}
            title={t('onboarding.finish.schedulePhotos')}
            value={schedulePhotoReminder}
            onChange={setSchedulePhotoReminder}
          />
          <Text variant="caption" tone="secondary">
            {t('onboarding.finish.connectWearable')}
          </Text>
          <PillButton
            testID="onboarding-complete"
            label={t('onboarding.finish.startApp')}
            onPress={finishAll}
          />
        </SectionCard>
      ) : null}

      <NotMedicalAdviceFooter />
    </Screen>
  );
}
