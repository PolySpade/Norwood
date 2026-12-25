import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useStore } from 'zustand';

import {
  getContent,
  isEntryHidden,
  reviewFlagStore,
  subscribeContent,
  type ContentDocument,
  type FlagOverride,
} from '@/content';
import { useAppStore } from '@/data/appStore';
import { now, toLocalDate } from '@/db/helpers';
import {
  MicroneedlingGuidePanel,
  type MicroneedlingTechniqueId,
} from '@/features/careRoutines/MicroneedlingGuidePanel';
import {
  buildMixCard,
  CUSTOM_ROUTINE_LABEL,
  evaluatePatchTestGate,
  evaluateScalpOilGate,
  listVisibleCareRoutines,
} from '@/features/careRoutines/careLogic';
import { evaluateHairProfileEffects } from '@/features/hairProfile/hairProfileEffects';
import { getNotificationAdapter } from '@/features/habits/reminders';
import { splitDuration } from '@/features/routines/massageRoutineDetail';
import {
  activateSessionKeepAwake,
  deactivateSessionKeepAwake,
  triggerCompletionHaptic,
} from '@/features/routines/playerFeedback';
import {
  Badge,
  CautionCard,
  GradeBadge,
  NotMedicalAdviceFooter,
  PillButton,
  ProgressBar,
  Screen,
  SectionCard,
  SuccessPanel,
  Text,
} from '@/ui/components';
import { Hand, Play, TriangleAlert } from '@/ui/icons';
import { goBackOr } from '@/ui/navigation/backNavigation';
import { useTheme } from '@/ui/theme';

const CARE_KEEP_AWAKE_TAG = 'care-timer';

function isEntryHiddenWithFlags(
  entry: Parameters<typeof isEntryHidden>[0],
  _overrides: Readonly<Record<string, FlagOverride>>
): boolean {
  return isEntryHidden(entry);
}

function buildMixCardWithFlags(
  routine: Parameters<typeof buildMixCard>[0],
  _overrides: Readonly<Record<string, FlagOverride>>
) {
  return buildMixCard(routine);
}

function listVisibleCareRoutinesWithFlags(
  doc: ContentDocument,
  _overrides: Readonly<Record<string, FlagOverride>>
) {
  return listVisibleCareRoutines(doc);
}

export default function CareRoutinePlayerScreen() {
  const { id } = useLocalSearchParams<{ id?: string | string[] }>();
  const router = useRouter();
  const theme = useTheme();
  const { t } = useTranslation();
  const content = useSyncExternalStore(subscribeContent, getContent, getContent);
  const flagOverrides = useStore(reviewFlagStore, (s) => s.overrides);

  const rawId = typeof id === 'string' ? id : '';
  const isCustom = rawId.startsWith('custom:');
  const customId = isCustom ? rawId.slice('custom:'.length) : null;

  const hairProfileAnswers = useAppStore((s) => s.hairProfile.answers);
  const scalpCheckins = useAppStore((s) => s.scalpCheckins);
  const customRoutines = useAppStore((s) => s.customRoutines);
  const patchTests = useAppStore((s) => s.patchTests);
  const startPatchTest = useAppStore((s) => s.startPatchTest);
  const recordPatchTestCheck = useAppStore((s) => s.recordPatchTestCheck);
  const logRoutineRun = useAppStore((s) => s.logRoutineRun);

  const shippedRoutine = useMemo(
    () =>
      isCustom
        ? null
        : listVisibleCareRoutinesWithFlags(content, flagOverrides).find((r) => r.id === rawId) ??
          null,
    [content, flagOverrides, isCustom, rawId]
  );
  const customRoutine = useMemo(
    () => (customId ? customRoutines.find((r) => r.id === customId) ?? null : null),
    [customId, customRoutines]
  );

  const profileEffects = useMemo(
    () => evaluateHairProfileEffects(hairProfileAnswers),
    [hairProfileAnswers]
  );

  const latestScalp = scalpCheckins.length > 0 ? scalpCheckins[scalpCheckins.length - 1]! : null;
  const isScalpOilRoutine = rawId === 'rosemary_coconut_scalp';
  const isMicroneedlingRoutine = rawId === 'microneedling_session';
  const microneedlingGuide = isMicroneedlingRoutine
    ? content.care_routines.microneedling_guide ?? null
    : null;
  const scalpGate = useMemo(
    () =>
      evaluateScalpOilGate(
        {
          hairProfileAnswers,
          latestScalpCheckin: latestScalp
            ? { flaking: latestScalp.flaking, itch: latestScalp.itch }
            : null,
        },
        content
      ),
    [hairProfileAnswers, latestScalp, content]
  );

  const patchEval = useMemo(
    () => evaluatePatchTestGate(rawId, patchTests, now(), content),
    [rawId, patchTests, content]
  );
  const activePatchTest = useMemo(
    () =>
      patchTests
        .filter((pt) => pt.routineId === rawId)
        .sort((a, b) => b.startedAt - a.startedAt)[0] ?? null,
    [patchTests, rawId]
  );

  const mixCard = shippedRoutine ? buildMixCardWithFlags(shippedRoutine, flagOverrides) : null;
  const showOtherCautions = !isEntryHiddenWithFlags(
    content.care_routines.other_cautions,
    flagOverrides
  );

  const steps = useMemo(() => {
    if (customRoutine) {
      return customRoutine.steps.map((s) => ({
        label: s.label,
        seconds: s.seconds,
        timer: s.seconds > 0,
        notify_when_done: s.seconds > 0,
        massage_routine: undefined as string | undefined,
      }));
    }
    if (shippedRoutine?.steps) {
      return shippedRoutine.steps;
    }
    if (shippedRoutine?.sequence) {
      return shippedRoutine.sequence.map((label) => ({
        label,
        seconds: 0,
        timer: false,
        notify_when_done: false,
        massage_routine: undefined as string | undefined,
      }));
    }
    return [];
  }, [customRoutine, shippedRoutine]);

  const [stepIndex, setStepIndex] = useState(0);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [showStopRules, setShowStopRules] = useState(false);
  const [lengthsOnlyAccepted, setLengthsOnlyAccepted] = useState(false);
  const [microneedlingCheckState, setMicroneedlingCheckState] = useState<
    'pending' | 'cleared' | 'skipped'
  >('pending');
  const [microneedlingTechnique, setMicroneedlingTechnique] =
    useState<MicroneedlingTechniqueId>('dermaroller');
  const [completed, setCompleted] = useState(false);
  const [startedAt] = useState(() => now());
  const countdownRef = useRef<number | null>(null);

  const timerActive = countdown !== null && countdown > 0;

  useEffect(() => {
    if (!timerActive) {
      deactivateSessionKeepAwake(CARE_KEEP_AWAKE_TAG);
      return undefined;
    }
    void activateSessionKeepAwake(CARE_KEEP_AWAKE_TAG);
    const timer = setInterval(() => {
      const current = countdownRef.current;
      if (current === null || current <= 1) {
        countdownRef.current = 0;
        setCountdown(0);
        void triggerCompletionHaptic(true);
      } else {
        const next = current - 1;
        countdownRef.current = next;
        setCountdown(next);
      }
    }, 1000);
    return () => {
      clearInterval(timer);
      deactivateSessionKeepAwake(CARE_KEEP_AWAKE_TAG);
    };
  }, [timerActive]);

  if (!shippedRoutine && !customRoutine) {
    return (
      <Screen>
        <Text variant="title">{t('routine.notFound.title')}</Text>
        <PillButton label={t('common.back')} onPress={() => goBackOr(router, '/care')} />
      </Screen>
    );
  }

  const title = customRoutine?.name ?? shippedRoutine?.name ?? '';
  const currentStep = steps[stepIndex];

  const startStepTimer = () => {
    if (!currentStep || currentStep.seconds <= 0) return;
    countdownRef.current = currentStep.seconds;
    setCountdown(currentStep.seconds);
    if (currentStep.notify_when_done) {
      void getNotificationAdapter().scheduleCountdownDone(
        `${rawId}-${stepIndex}`,
        currentStep.label,
        currentStep.seconds
      );
    }
  };

  const formatTimer = (secs: number) => {
    const { minutes, seconds } = splitDuration(secs);
    return `${minutes}:${String(seconds).padStart(2, '0')}`;
  };

  const blockedByPatch = isScalpOilRoutine && !patchEval.canRunRoutine;
  const blockedByScalpGate = isScalpOilRoutine && scalpGate.blocked && !lengthsOnlyAccepted;
  const blockedByMicroneedlingGate =
    isMicroneedlingRoutine && microneedlingCheckState !== 'cleared';

  return (
    <Screen testID="care-player-screen" edges={['left', 'right', 'bottom']}>
      <Text variant="title">{title}</Text>

      {isCustom ? <Badge testID="custom-not-reviewed-badge" label={CUSTOM_ROUTINE_LABEL} /> : null}

      {shippedRoutine ? (
        <SectionCard>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s8 }}>
            <GradeBadge
              grade={shippedRoutine.evidence.grade}
              label={t('routine.gradeLabel', {
                grade: shippedRoutine.evidence.grade,
                meaning: content.meta.grade_scale[shippedRoutine.evidence.grade],
              })}
            />
            <Text variant="caption" tone="secondary" style={{ flex: 1 }}>
              {shippedRoutine.evidence.supported}
            </Text>
          </View>
          <Text variant="caption" tone="secondary">
            {shippedRoutine.evidence.not_studied}
          </Text>
        </SectionCard>
      ) : null}

      {profileEffects.oilDefaultChangedByProfile && rawId === 'prewash_coconut' ? (
        <CautionCard
          testID="care-profile-lengths-note"
          title={t('common.basedOnHairProfile')}
          body={t('care.scalpGateTitle')}
          actionLabel={t('common.editHairProfile')}
          onAction={() => router.push('/profile')}
        />
      ) : null}

      {mixCard ? (
        <SectionCard testID="care-mix-card" title={t('care.mixTitle')}>
          <Text>{mixCard.dilution}</Text>
          <Text variant="bodyStrong">{mixCard.rule}</Text>
          <Text variant="label" tone="secondary">
            {t('care.mixAlternative')}
          </Text>
          <Text>{mixCard.alternative}</Text>
          {mixCard.showPharmacistCaution ? (
            <CautionCard
              testID="care-mix-pharmacist-caution"
              title={t('care.mixTitle')}
              body={t('care.mixPharmacistCaution')}
            />
          ) : null}
        </SectionCard>
      ) : null}

      {blockedByScalpGate ? (
        <CautionCard
          testID="scalp-oil-gate-card"
          title={t('care.scalpGateTitle')}
          body={scalpGate.explanation}
          actionLabel={t('care.scalpGateUseLengths')}
          onAction={() => setLengthsOnlyAccepted(true)}
        />
      ) : null}

      {blockedByPatch ? (
        <SectionCard testID="patch-test-card" title={t('care.patchTest.title')}>
          <Text>{content.care_routines.patch_test.flow}</Text>
          {patchEval.state === 'blocked_reaction' ? (
            <>
              <CautionCard
                testID="patch-test-blocked-card"
                title={t('care.patchTest.blockedTitle')}
                body={t('care.patchTest.blockedBody')}
              />
              <CautionCard title={t('dermatologist.title')} body={t('dermatologist.body')} />
            </>
          ) : null}
          {patchEval.state === 'required' ? (
            <PillButton
              testID="patch-test-start"
              label={t('care.patchTest.start')}
              onPress={() => {
                const record = startPatchTest(rawId);
                void getNotificationAdapter().schedulePatchTestChecks(rawId, record.startedAt);
              }}
            />
          ) : null}
          {(patchEval.state === 'waiting_24h' || patchEval.state === 'due_24h') &&
          activePatchTest ? (
            <View style={{ gap: theme.spacing.s8 }}>
              <Badge
                label={
                  patchEval.state === 'due_24h'
                    ? t('care.patchTest.due24')
                    : t('care.patchTest.waiting24')
                }
              />
              <PillButton
                testID="patch-24h-clear"
                label={t('care.patchTest.noReaction')}
                onPress={() => recordPatchTestCheck(activePatchTest.id, '24h', 'no_reaction')}
              />
              <PillButton
                testID="patch-24h-reaction"
                variant="secondary"
                label={t('care.patchTest.hasReaction')}
                onPress={() => recordPatchTestCheck(activePatchTest.id, '24h', 'reaction')}
              />
            </View>
          ) : null}
          {(patchEval.state === 'waiting_48h' || patchEval.state === 'due_48h') &&
          activePatchTest ? (
            <View style={{ gap: theme.spacing.s8 }}>
              <Badge
                label={
                  patchEval.state === 'due_48h'
                    ? t('care.patchTest.due48')
                    : t('care.patchTest.waiting48')
                }
              />
              <PillButton
                testID="patch-48h-clear"
                label={t('care.patchTest.noReaction')}
                onPress={() => recordPatchTestCheck(activePatchTest.id, '48h', 'no_reaction')}
              />
              <PillButton
                testID="patch-48h-reaction"
                variant="secondary"
                label={t('care.patchTest.hasReaction')}
                onPress={() => recordPatchTestCheck(activePatchTest.id, '48h', 'reaction')}
              />
            </View>
          ) : null}
        </SectionCard>
      ) : null}

      {isMicroneedlingRoutine && microneedlingCheckState === 'pending' ? (
        <SectionCard
          testID="microneedling-safety-gate"
          title={t('care.microneedling.safetyGateTitle')}>
          <Text>{t('care.microneedling.safetyGateBody')}</Text>
          <PillButton
            testID="microneedling-check-no"
            label={t('care.microneedling.safetyGateClear')}
            onPress={() => setMicroneedlingCheckState('cleared')}
          />
          <PillButton
            testID="microneedling-check-yes"
            variant="secondary"
            label={t('care.microneedling.safetyGateSkip')}
            onPress={() => setMicroneedlingCheckState('skipped')}
          />
        </SectionCard>
      ) : null}

      {isMicroneedlingRoutine && microneedlingCheckState === 'skipped' ? (
        <CautionCard
          testID="microneedling-skipped-dermatologist"
          title={t('dermatologist.title')}
          body={t('dermatologist.body')}
          actionLabel={t('common.back')}
          onAction={() => goBackOr(router, '/care')}
        />
      ) : null}

      {!blockedByPatch &&
      !blockedByScalpGate &&
      !blockedByMicroneedlingGate &&
      !completed &&
      currentStep ? (
        <SectionCard
          testID={`care-step-${stepIndex}`}
          title={t('routine.stepNumber', { number: stepIndex + 1 })}>
          <ProgressBar
            value={(stepIndex + 1) / steps.length}
            accessibilityLabel={t('onboarding.stepProgress', {
              current: stepIndex + 1,
              total: steps.length,
            })}
          />
          <Text variant="cardTitle">{currentStep.label}</Text>

          {currentStep.massage_routine ? (
            <PillButton
              testID="care-inline-massage"
              variant="secondary"
              leadingIcon={Hand}
              label={t('care.launchMassage')}
              onPress={() =>
                router.push({
                  pathname: '/routine/play/[id]',
                  params: { id: currentStep.massage_routine! },
                })
              }
            />
          ) : null}

          {currentStep.seconds > 0 ? (
            <View style={{ gap: theme.spacing.s8 }}>
              {countdown === null ? (
                <PillButton
                  testID="care-step-start-timer"
                  variant="secondary"
                  leadingIcon={Play}
                  label={formatTimer(currentStep.seconds)}
                  onPress={startStepTimer}
                />
              ) : (
                <Text variant="stat">
                  {countdown > 0 ? formatTimer(countdown) : t('care.timerDone')}
                </Text>
              )}
            </View>
          ) : null}

          <PillButton
            testID="care-step-next"
            label={
              stepIndex + 1 < steps.length ? t('routine.player.nextStep') : t('care.completeRoutine')
            }
            onPress={() => {
              countdownRef.current = null;
              setCountdown(null);
              if (stepIndex + 1 < steps.length) {
                setStepIndex(stepIndex + 1);
              } else {
                logRoutineRun({
                  routineKind: isCustom ? 'custom' : 'care',
                  routineId: rawId,
                  localDate: toLocalDate(new Date()),
                  status: 'completed',
                  regionId: null,
                  durationSeconds: steps.reduce((acc, s) => acc + s.seconds, 0),
                  startedAt,
                  completedAt: now(),
                  stressBefore: null,
                  stressAfter: null,
                });
                setCompleted(true);
              }
            }}
          />

          <PillButton
            testID="care-something-wrong"
            variant="secondary"
            leadingIcon={TriangleAlert}
            label={t('common.somethingFeelsWrong')}
            onPress={() => setShowStopRules((v) => !v)}
          />
        </SectionCard>
      ) : null}

      {showStopRules ? (
        <CautionCard testID="care-stop-rules-card" title={t('care.stopRulesTitle')}>
          {content.care_routines.stop_rules.map((rule) => (
            <Text key={rule}>• {rule}</Text>
          ))}
          <Text variant="caption" tone="caution">
            {t('dermatologist.title')}: {t('dermatologist.body')}
          </Text>
        </CautionCard>
      ) : null}

      {microneedlingGuide && microneedlingCheckState !== 'skipped' ? (
        <MicroneedlingGuidePanel
          guide={microneedlingGuide}
          selectedTechnique={microneedlingTechnique}
          onSelectTechnique={setMicroneedlingTechnique}
        />
      ) : null}

      {showOtherCautions ? (
        <CautionCard testID="care-other-cautions" title={t('care.otherCautionsTitle')}>
          {content.care_routines.other_cautions.draft_list.map((caution) => (
            <Text key={caution}>• {caution}</Text>
          ))}
        </CautionCard>
      ) : null}

      {completed ? (
        <SuccessPanel
          testID="care-completed"
          title={t('routine.player.completedTitle')}
          body={t('routine.player.completedBody')}
          actionLabel={t('common.done')}
          onAction={() => goBackOr(router, '/care')}
        />
      ) : null}

      <NotMedicalAdviceFooter />
    </Screen>
  );
}
