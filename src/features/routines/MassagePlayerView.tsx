/**
 * Guided massage player (master prompt 5.2).
 *
 * Includes:
 * - Pre-session check (`massage.pre_session_check`) -> Yes skips & shows Dermatologist card
 * - First-session-only notice (`shedding_notice`, `technique_rules`, safe pressure guidance)
 * - Optional device mode for `daily_4` (plain 4-minute timer)
 * - Top-down head map with active zone highlighted
 * - Hold-and-move pulse rhythm indicator for press, pinch, stretch
 * - Step timer + overall progress + pause/resume/next + haptics & voice toggles
 * - Before-and-after stress rating (1-5) for `wind_down`
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { getContent } from '@/content';
import { useAppStore } from '@/data/appStore';
import { now, toLocalDate } from '@/db/helpers';
import {
  Badge,
  CautionCard,
  Chip,
  PillButton,
  PillButtonPair,
  ProgressBar,
  Screen,
  SectionCard,
  SuccessPanel,
  Text,
} from '@/ui/components';
import { Pause, Play, SkipForward, Volume2, VolumeX } from '@/ui/icons';
import { useTheme } from '@/ui/theme';

import { HeadMapSvg } from './HeadMapSvg';
import {
  buildMassageSession,
  getSafePressureGuidance,
  getSafeSheddingNotice,
  type PlayerStep,
} from './massagePlayer';
import { splitDuration } from './massageRoutineDetail';
import {
  activateSessionKeepAwake,
  deactivateSessionKeepAwake,
  speakCue,
  stopSpeech,
  triggerCompletionHaptic,
  triggerPulseHaptic,
  triggerStepHaptic,
} from './playerFeedback';
import { TechniqueIllustration } from './TechniqueIllustration';

type PlayerPhase =
  | 'pre_check'
  | 'skipped'
  | 'first_session'
  | 'stress_before'
  | 'playing'
  | 'stress_after'
  | 'completed';

const KEEP_AWAKE_TAG = 'massage-player';

function formatStepCueText(step: PlayerStep, fallbackLabel: string): string {
  const zonePart = step.zoneLabel ?? fallbackLabel;
  return step.instruction ? `${zonePart}. ${step.instruction}` : zonePart;
}

export interface MassagePlayerViewProps {
  routineId: string;
  onExit: () => void;
}

export function MassagePlayerView({ routineId, onExit }: MassagePlayerViewProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const content = getContent();

  const firstMassageAck = useAppStore((s) => s.onboarding.firstMassageAck);
  const acknowledgeFirstMassage = useAppStore((s) => s.acknowledgeFirstMassage);
  const routineRuns = useAppStore((s) => s.routineRuns);
  const logRoutineRun = useAppStore((s) => s.logRoutineRun);

  const completedRotationRuns = useMemo(
    () =>
      routineRuns.filter(
        (r) =>
          r.routineKind === 'massage' &&
          r.status === 'completed' &&
          (r.routineId === 'ssm_starter' || r.routineId === 'ssm_full')
      ).length,
    [routineRuns]
  );

  const [deviceMode, setDeviceMode] = useState(false);
  const session = useMemo(
    () => buildMassageSession(routineId, completedRotationRuns, { deviceMode }),
    [routineId, completedRotationRuns, deviceMode]
  );

  const [phase, setPhase] = useState<PlayerPhase>('pre_check');
  const [stepIndex, setStepIndex] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(session?.steps[0]?.seconds ?? 0);
  const [running, setRunning] = useState(true);
  const [pulseOn, setPulseOn] = useState(false);
  const [hapticsEnabled, setHapticsEnabled] = useState(true);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [stressBefore, setStressBefore] = useState<number | null>(null);
  const [stressAfter, setStressAfter] = useState<number | null>(null);
  const [startedAt] = useState(() => now());
  const [elapsedTotal, setElapsedTotal] = useState(0);

  const remainingRef = useRef(session?.steps[0]?.seconds ?? 0);
  const hapticsRef = useRef(true);
  const voiceRef = useRef(false);

  const currentStep = session?.steps[stepIndex];

  // Keep screen awake while actively playing
  useEffect(() => {
    if (phase === 'playing' && running) {
      void activateSessionKeepAwake(KEEP_AWAKE_TAG);
      return () => {
        deactivateSessionKeepAwake(KEEP_AWAKE_TAG);
      };
    }
    deactivateSessionKeepAwake(KEEP_AWAKE_TAG);
    return undefined;
  }, [phase, running]);

  // Stop speech & release keep-awake on unmount
  useEffect(() => {
    return () => {
      stopSpeech();
      deactivateSessionKeepAwake(KEEP_AWAKE_TAG);
    };
  }, []);

  // Countdown timer
  useEffect(() => {
    if (phase !== 'playing' || !running || !session) return;
    const timer = setInterval(() => {
      setElapsedTotal((e) => e + 1);
      const nextRemaining = remainingRef.current - 1;
      if (nextRemaining <= 0) {
        if (stepIndex + 1 < session.steps.length) {
          const nextIdx = stepIndex + 1;
          const nextStep = session.steps[nextIdx]!;
          remainingRef.current = nextStep.seconds;
          setStepIndex(nextIdx);
          setRemainingSeconds(nextStep.seconds);
          void triggerStepHaptic(hapticsRef.current);
          speakCue(
            formatStepCueText(nextStep, t('routine.stepNumber', { number: nextIdx + 1 })),
            voiceRef.current
          );
        } else {
          remainingRef.current = 0;
          setRemainingSeconds(0);
          setRunning(false);
          stopSpeech();
          void triggerCompletionHaptic(hapticsRef.current);
          if (session.isStressRoutine) {
            setPhase('stress_after');
          } else {
            logRoutineRun({
              routineKind: 'massage',
              routineId: session.routineId,
              localDate: toLocalDate(new Date()),
              status: 'completed',
              regionId: session.regionOfTheDay,
              durationSeconds: session.totalSeconds,
              startedAt,
              completedAt: now(),
              stressBefore,
              stressAfter: null,
            });
            setPhase('completed');
          }
        }
      } else {
        remainingRef.current = nextRemaining;
        setRemainingSeconds(nextRemaining);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [phase, running, session, stepIndex, logRoutineRun, startedAt, stressBefore, t]);

  // 1.5s hold-and-move pulse for press, pinch, stretch
  useEffect(() => {
    if (phase !== 'playing' || !running || !currentStep?.pulseCue) return;
    const pulse = setInterval(() => {
      setPulseOn((p) => !p);
      void triggerPulseHaptic(hapticsRef.current);
    }, 1500);
    return () => clearInterval(pulse);
  }, [phase, running, currentStep?.pulseCue]);

  if (!session) {
    return (
      <Screen>
        <Text variant="title">{t('routine.notFound.title')}</Text>
        <PillButton label={t('routine.notFound.back')} onPress={onExit} />
      </Screen>
    );
  }

  const formatTimer = (secs: number) => {
    const { minutes, seconds } = splitDuration(secs);
    return `${minutes}:${String(seconds).padStart(2, '0')}`;
  };

  const startPlaying = () => {
    const firstStep = session.steps[0];
    if (firstStep) {
      remainingRef.current = firstStep.seconds;
      setStepIndex(0);
      setRemainingSeconds(firstStep.seconds);
      setRunning(true);
      void triggerStepHaptic(hapticsRef.current);
      speakCue(
        formatStepCueText(firstStep, t('routine.stepNumber', { number: 1 })),
        voiceRef.current
      );
    }
    setPhase('playing');
  };

  const advanceAfterPreCheck = () => {
    if (!firstMassageAck) {
      setPhase('first_session');
    } else if (session.isStressRoutine) {
      setPhase('stress_before');
    } else {
      startPlaying();
    }
  };

  const finishRoutineNow = () => {
    stopSpeech();
    setRunning(false);
    void triggerCompletionHaptic(hapticsRef.current);
    if (session.isStressRoutine) {
      setPhase('stress_after');
      return;
    }
    logRoutineRun({
      routineKind: 'massage',
      routineId: session.routineId,
      localDate: toLocalDate(new Date()),
      status: 'completed',
      regionId: session.regionOfTheDay,
      durationSeconds: Math.max(elapsedTotal, session.totalSeconds),
      startedAt,
      completedAt: now(),
      stressBefore,
      stressAfter: null,
    });
    setPhase('completed');
  };

  const zoneLabelMap = new Map(content.massage.zones.map((z) => [z.id, z.label]));

  return (
    <Screen testID="massage-player" edges={['top', 'left', 'right', 'bottom']}>
      <Text variant="title">{session.name}</Text>

      {phase === 'pre_check' ? (
        <SectionCard testID="massage-pre-check" title={t('routine.player.preCheckTitle')}>
          <Text>{content.massage.pre_session_check.question}</Text>
          <PillButton
            testID="pre-check-no"
            label={t('routine.player.preCheckNo')}
            onPress={advanceAfterPreCheck}
          />
          <PillButton
            testID="pre-check-yes"
            variant="secondary"
            label={t('routine.player.preCheckYes')}
            onPress={() => {
              logRoutineRun({
                routineKind: 'massage',
                routineId: session.routineId,
                localDate: toLocalDate(new Date()),
                status: 'skipped',
                regionId: session.regionOfTheDay,
                durationSeconds: 0,
                startedAt,
                completedAt: now(),
                stressBefore: null,
                stressAfter: null,
              });
              setPhase('skipped');
            }}
          />
        </SectionCard>
      ) : null}

      {phase === 'skipped' ? (
        <View style={{ gap: theme.spacing.s16 }}>
          <CautionCard
            testID="massage-skipped-dermatologist"
            title={t('dermatologist.title')}
            body={t('dermatologist.body')}
          />
          <PillButton label={t('common.back')} variant="secondary" onPress={onExit} />
        </View>
      ) : null}

      {phase === 'first_session' ? (
        <SectionCard testID="massage-first-session" title={t('routine.player.firstSessionTitle')}>
          <Text variant="label" tone="secondary">
            {t('routine.player.pressureTitle')}
          </Text>
          <Text>{getSafePressureGuidance(content)}</Text>

          <Text variant="label" tone="secondary">
            {t('routine.player.rulesTitle')}
          </Text>
          {content.massage.technique_rules.map((rule) => (
            <Text key={rule}>• {rule}</Text>
          ))}

          <Text variant="label" tone="secondary">
            {t('routine.player.sheddingTitle')}
          </Text>
          <Text>{getSafeSheddingNotice(content)}</Text>

          <PillButton
            testID="first-session-ack"
            label={t('routine.player.acknowledgeStart')}
            onPress={() => {
              acknowledgeFirstMassage();
              if (session.isStressRoutine) {
                setPhase('stress_before');
              } else {
                startPlaying();
              }
            }}
          />
        </SectionCard>
      ) : null}

      {phase === 'stress_before' ? (
        <SectionCard
          testID="massage-stress-before"
          title={t('routine.player.stressBeforeTitle')}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.s8 }}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Chip
                key={n}
                label={String(n)}
                selected={stressBefore === n}
                onPress={() => setStressBefore(n)}
              />
            ))}
          </View>
          <PillButton label={t('common.continue')} onPress={startPlaying} />
        </SectionCard>
      ) : null}

      {phase === 'playing' && currentStep ? (
        <View style={{ gap: theme.layout.cardGap }}>
          {session.deviceModeAvailable ? (
            <Chip
              testID="massage-device-mode-toggle"
              label={
                deviceMode ? t('routine.player.handMode') : t('routine.player.deviceMode')
              }
              selected={deviceMode}
              onPress={() => {
                const nextDeviceMode = !deviceMode;
                setDeviceMode(nextDeviceMode);
                setStepIndex(0);
                const nextSession = buildMassageSession(routineId, completedRotationRuns, {
                  deviceMode: nextDeviceMode,
                });
                const firstStep = nextSession?.steps[0];
                const nextSecs = firstStep?.seconds ?? 0;
                remainingRef.current = nextSecs;
                setRemainingSeconds(nextSecs);
                if (firstStep && running) {
                  void triggerStepHaptic(hapticsRef.current);
                  speakCue(
                    formatStepCueText(firstStep, t('routine.stepNumber', { number: 1 })),
                    voiceRef.current
                  );
                }
              }}
            />
          ) : null}

          {session.regionOfTheDay ? (
            <Badge
              label={t('routine.player.regionToday', {
                region: zoneLabelMap.get(session.regionOfTheDay) ?? session.regionOfTheDay,
              })}
            />
          ) : null}

          <SectionCard>
            <View style={{ alignItems: 'center', gap: theme.spacing.s12 }}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: theme.spacing.s16,
                }}>
                <HeadMapSvg activeZone={currentStep.zoneId} />
                <TechniqueIllustration
                  techniqueId={currentStep.techniqueId}
                  size={72}
                  animated
                  active={running}
                  testID="massage-technique-illustration"
                />
              </View>
              <Text variant="cardTitle">
                {currentStep.zoneLabel ?? t('routine.stepNumber', { number: stepIndex + 1 })}
              </Text>
              <Text variant="stat">{formatTimer(remainingSeconds)}</Text>
              {currentStep.pulseCue ? (
                <Badge
                  tone={pulseOn ? 'accent' : 'neutral'}
                  label={t('routine.player.pulseCue')}
                />
              ) : null}
              {currentStep.instruction ? (
                <Text tone="secondary" style={{ textAlign: 'center' }}>
                  {currentStep.instruction}
                </Text>
              ) : null}
              <Text variant="caption" tone="secondary">
                {getSafePressureGuidance(content)}
              </Text>
            </View>
            <ProgressBar
              value={Math.min(1, elapsedTotal / Math.max(1, session.totalSeconds))}
              accessibilityLabel={session.name}
            />
          </SectionCard>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.s8 }}>
            <Chip
              testID="massage-haptics-toggle"
              label={
                hapticsEnabled ? t('routine.player.hapticsOn') : t('routine.player.hapticsOff')
              }
              selected={hapticsEnabled}
              onPress={() => {
                const next = !hapticsEnabled;
                hapticsRef.current = next;
                setHapticsEnabled(next);
              }}
            />
            <Chip
              testID="massage-voice-toggle"
              label={voiceEnabled ? t('routine.player.voiceOn') : t('routine.player.voiceOff')}
              selected={voiceEnabled}
              onPress={() => {
                const next = !voiceEnabled;
                voiceRef.current = next;
                setVoiceEnabled(next);
                if (!next) {
                  stopSpeech();
                } else if (running && currentStep) {
                  speakCue(
                    formatStepCueText(currentStep, t('routine.stepNumber', { number: stepIndex + 1 })),
                    true
                  );
                }
              }}
            />
          </View>

          <PillButtonPair
            previous={{
              label: running ? t('routine.player.pause') : t('routine.player.resume'),
              onPress: () => {
                const nextRunning = !running;
                setRunning(nextRunning);
                if (!nextRunning) {
                  stopSpeech();
                } else if (currentStep) {
                  void triggerStepHaptic(hapticsRef.current);
                  speakCue(
                    formatStepCueText(currentStep, t('routine.stepNumber', { number: stepIndex + 1 })),
                    voiceRef.current
                  );
                }
              },
            }}
            next={{
              label:
                stepIndex + 1 < session.steps.length
                  ? t('routine.player.nextStep')
                  : t('routine.player.finish'),
              onPress: () => {
                if (stepIndex + 1 < session.steps.length) {
                  const nextIdx = stepIndex + 1;
                  const nextStep = session.steps[nextIdx]!;
                  remainingRef.current = nextStep.seconds;
                  setStepIndex(nextIdx);
                  setRemainingSeconds(nextStep.seconds);
                  void triggerStepHaptic(hapticsRef.current);
                  speakCue(
                    formatStepCueText(nextStep, t('routine.stepNumber', { number: nextIdx + 1 })),
                    voiceRef.current
                  );
                } else {
                  finishRoutineNow();
                }
              },
            }}
          />
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: theme.spacing.s8 }}>
            {running ? (
              <Pause size={16} color={theme.colors.textSecondary} />
            ) : (
              <Play size={16} color={theme.colors.textSecondary} />
            )}
            <SkipForward size={16} color={theme.colors.textSecondary} />
            {voiceEnabled ? (
              <Volume2 size={16} color={theme.colors.accentText} />
            ) : (
              <VolumeX size={16} color={theme.colors.textSecondary} />
            )}
          </View>
        </View>
      ) : null}

      {phase === 'stress_after' ? (
        <SectionCard
          testID="massage-stress-after"
          title={t('routine.player.stressAfterTitle')}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.s8 }}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Chip
                key={n}
                label={String(n)}
                selected={stressAfter === n}
                onPress={() => setStressAfter(n)}
              />
            ))}
          </View>
          <PillButton
            label={t('common.done')}
            onPress={() => {
              logRoutineRun({
                routineKind: 'massage',
                routineId: session.routineId,
                localDate: toLocalDate(new Date()),
                status: 'completed',
                regionId: session.regionOfTheDay,
                durationSeconds: Math.max(elapsedTotal, session.totalSeconds),
                startedAt,
                completedAt: now(),
                stressBefore,
                stressAfter,
              });
              setPhase('completed');
            }}
          />
        </SectionCard>
      ) : null}

      {phase === 'completed' ? (
        <SuccessPanel
          testID="massage-completed"
          title={t('routine.player.completedTitle')}
          body={t('routine.player.completedBody')}
          actionLabel={t('common.done')}
          onAction={onExit}
        />
      ) : null}
    </Screen>
  );
}
