import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useStore } from 'zustand';

import {
  getContent,
  reviewFlagStore,
  stressToolView,
  subscribeContent,
  type ContentDocument,
  type FlagOverride,
} from '@/content';
import { useAppStore } from '@/data/appStore';
import { now, toLocalDate } from '@/db/helpers';
import type { LifeEventType } from '@/db/schema';
import {
  EveningCheckinCard,
  MorningCheckinCard,
  ScalpCheckinCard,
} from '@/features/calm/CheckinCards';
import {
  clampBreathingConfig,
  DEFAULT_BREATHING_CONFIG,
  evaluatePersistentScalpTriggers,
  formatSleepMinutes,
  getBreathPhaseAt,
  listVisibleBreathingPresets,
} from '@/features/calm/calmLogic';
import {
  activateSessionKeepAwake,
  deactivateSessionKeepAwake,
  triggerCompletionHaptic,
  triggerPulseHaptic,
} from '@/features/routines/playerFeedback';
import {
  Badge,
  CautionCard,
  Chip,
  Disclosure,
  IconButton,
  ListRow,
  PillButton,
  ProgressRing,
  RatingScale,
  Screen,
  SectionCard,
  SwitchRow,
  Text,
  TextField,
} from '@/ui/components';
import { useFormat } from '@/ui/format';
import { Calendar, Hand, Minus, Plus, Wind } from '@/ui/icons';
import { useTheme } from '@/ui/theme';

const BREATHING_KEEP_AWAKE_TAG = 'calm-paced-breathing';

function resolveBreathingView(
  doc: ContentDocument,
  _overrides: Readonly<Record<string, FlagOverride>>
) {
  const tool = doc.stress_and_recovery_tools.find((x) => x.id === 'paced_breathing');
  return tool ? stressToolView(tool) : null;
}

export default function CalmScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { t } = useTranslation();
  const format = useFormat();
  const content = useSyncExternalStore(subscribeContent, getContent, getContent);
  const flagOverrides = useStore(reviewFlagStore, (s) => s.overrides);
  const currentTime = new Date();
  const today = toLocalDate(currentTime);
  // The check-in that is due now comes first; the other one sits lower down.
  const morningFirst = currentTime.getHours() < 15;

  const healthSummaries = useAppStore((s) => s.healthSummaries);
  const scalpCheckins = useAppStore((s) => s.scalpCheckins);
  const lifeEvents = useAppStore((s) => s.lifeEvents);
  const addLifeEvent = useAppStore((s) => s.addLifeEvent);
  const logBreathingSession = useAppStore((s) => s.logBreathingSession);
  const setBreathingStressAfter = useAppStore((s) => s.setBreathingStressAfter);

  // Decision 1: stress tools stay usable; evidence text is hidden while flagged.
  const breathingView = resolveBreathingView(content, flagOverrides);
  const breathingPresets = listVisibleBreathingPresets(content, flagOverrides);

  const todayWearable = useMemo(
    () => healthSummaries.find((h) => h.localDate === today) ?? null,
    [healthSummaries, today]
  );

  // Breathing state
  const [inhale, setInhale] = useState(DEFAULT_BREATHING_CONFIG.inhaleSeconds);
  const [hold, setHold] = useState(DEFAULT_BREATHING_CONFIG.holdSeconds);
  const [exhale, setExhale] = useState(DEFAULT_BREATHING_CONFIG.exhaleSeconds);
  const [durationMin, setDurationMin] = useState(3);
  const [breathingHaptics, setBreathingHaptics] = useState(true);
  const [breathStressBefore, setBreathStressBefore] = useState<number | null>(null);
  const [breathStressAfter, setBreathStressAfter] = useState<number | null>(null);
  const [breathingActive, setBreathingActive] = useState(false);
  const [breathingElapsed, setBreathingElapsed] = useState(0);
  const [breathingStartedAt, setBreathingStartedAt] = useState(0);
  const [breathingDoneMsg, setBreathingDoneMsg] = useState(false);
  const [savedSessionId, setSavedSessionId] = useState<string | null>(null);

  const breathingHapticsRef = useRef(breathingHaptics);
  const breathingElapsedRef = useRef(0);

  useEffect(() => {
    breathingHapticsRef.current = breathingHaptics;
  }, [breathingHaptics]);

  const breathingConfig = useMemo(
    () =>
      clampBreathingConfig({
        inhaleSeconds: inhale,
        holdSeconds: hold,
        exhaleSeconds: exhale,
        plannedDurationSeconds: durationMin * 60,
      }),
    [inhale, hold, exhale, durationMin]
  );

  useEffect(() => {
    if (!breathingActive) return;
    void activateSessionKeepAwake(BREATHING_KEEP_AWAKE_TAG);
    return () => {
      deactivateSessionKeepAwake(BREATHING_KEEP_AWAKE_TAG);
    };
  }, [breathingActive]);

  useEffect(() => {
    if (!breathingActive) return;
    const timer = setInterval(() => {
      const prevElapsed = breathingElapsedRef.current;
      const next = prevElapsed + 1;
      breathingElapsedRef.current = next;
      if (next >= breathingConfig.plannedDurationSeconds) {
        setBreathingElapsed(breathingConfig.plannedDurationSeconds);
        setBreathingActive(false);
        const session = logBreathingSession({
          localDate: today,
          ...breathingConfig,
          durationSeconds: breathingConfig.plannedDurationSeconds,
          startedAt: breathingStartedAt,
          completedAt: now(),
          stressBefore: breathStressBefore,
          stressAfter: null,
        });
        setSavedSessionId(session.id);
        setBreathingDoneMsg(true);
        void triggerCompletionHaptic(breathingHapticsRef.current);
        return;
      }
      const prevPhase = getBreathPhaseAt(breathingConfig, prevElapsed).phase;
      const nextPhase = getBreathPhaseAt(breathingConfig, next).phase;
      if (nextPhase !== prevPhase) {
        void triggerPulseHaptic(breathingHapticsRef.current);
      }
      setBreathingElapsed(next);
    }, 1000);
    return () => clearInterval(timer);
  }, [
    breathingActive,
    breathingConfig,
    breathingStartedAt,
    breathStressBefore,
    logBreathingSession,
    today,
  ]);

  const breathPhase = getBreathPhaseAt(breathingConfig, breathingElapsed);
  const breathPhaseLabel =
    breathPhase.phase === 'inhale'
      ? t('calm.breathing.phaseInhale')
      : breathPhase.phase === 'hold'
        ? t('calm.breathing.phaseHold')
        : t('calm.breathing.phaseExhale');

  const [eventType, setEventType] = useState<LifeEventType>('major_stressor');
  const [eventNote, setEventNote] = useState('');

  const doctorTrigger = useMemo(
    () => evaluatePersistentScalpTriggers(scalpCheckins, content),
    [scalpCheckins, content]
  );

  const eventOptions: { id: LifeEventType; label: string }[] = [
    { id: 'illness', label: t('calm.eventTypes.illness') },
    { id: 'major_stressor', label: t('calm.eventTypes.major_stressor') },
    { id: 'diet_change', label: t('calm.eventTypes.diet_change') },
    { id: 'new_medicine', label: t('calm.eventTypes.new_medicine') },
  ];

  return (
    <Screen testID="calm-screen">
      <Text variant="title">{t('calm.title')}</Text>

      {todayWearable ? (
        <Badge
          testID="calm-wearable-context"
          label={t('calm.wearableContext', {
            sleep:
              todayWearable.sleepMinutes !== null
                ? formatSleepMinutes(todayWearable.sleepMinutes)
                : '–',
            rhr:
              todayWearable.restingHeartRate !== null
                ? `${todayWearable.restingHeartRate} bpm`
                : '–',
          })}
        />
      ) : null}

      {doctorTrigger.shouldShowDermatologistCard ? (
        <CautionCard
          testID="calm-persistent-dermatologist"
          title={t('dermatologist.title')}
          body={t('dermatologist.body')}>
          {doctorTrigger.reasons.map((r) => (
            <Text key={r} variant="caption">
              • {r}
            </Text>
          ))}
        </CautionCard>
      ) : null}

      {morningFirst ? <MorningCheckinCard today={today} /> : <EveningCheckinCard today={today} />}
      {/* Paced breathing player (no hair claims!) */}
      <SectionCard
        testID="calm-breathing-card"
        title={breathingView?.name ?? t('calm.breathing.title')}>
        <Text tone="secondary">{t('calm.breathing.subtitle')}</Text>
        {breathingView?.evidence ? (
          <Text variant="caption" tone="secondary">
            {breathingView.evidence.in_app}
          </Text>
        ) : null}

        {breathingPresets.length === 0 ? (
          <Badge
            testID="breathing-custom-only-badge"
            tone="neutral"
            label={t('calm.breathing.customOnlyLabel')}
          />
        ) : null}

        {breathingActive ? (
          <View style={{ alignItems: 'center', gap: theme.spacing.s12 }}>
            <ProgressRing
              rings={[
                {
                  value: breathingElapsed / Math.max(1, breathingConfig.plannedDurationSeconds),
                  accessibilityLabel: breathPhaseLabel,
                },
                {
                  value: breathPhase.phaseProgress,
                  accessibilityLabel: breathPhaseLabel,
                },
              ]}
            />
            <Text variant="cardTitle">{breathPhaseLabel}</Text>
            <Text variant="stat">{breathPhase.phaseRemainingSeconds}s</Text>
            <PillButton
              testID="breathing-stop"
              variant="secondary"
              label={t('calm.breathing.stop')}
              onPress={() => {
                setBreathingActive(false);
                const session = logBreathingSession({
                  localDate: today,
                  ...breathingConfig,
                  durationSeconds: breathingElapsed,
                  startedAt: breathingStartedAt,
                  completedAt: now(),
                  stressBefore: breathStressBefore,
                  stressAfter: null,
                });
                setSavedSessionId(session.id);
                setBreathingDoneMsg(true);
              }}
            />
          </View>
        ) : (
          <View style={{ gap: theme.spacing.s12 }}>
            {breathingPresets.length > 0 ? (
              <View testID="breathing-presets-section" style={{ gap: theme.spacing.s8 }}>
                <Text variant="label" tone="secondary">
                  {t('calm.breathing.presetsTitle')}
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.s8 }}>
                  {breathingPresets.map((preset) => {
                    const selected =
                      inhale === preset.inhaleSeconds &&
                      hold === preset.holdSeconds &&
                      exhale === preset.exhaleSeconds &&
                      durationMin === preset.durationMinutes;
                    return (
                      <Chip
                        key={preset.id}
                        testID={`breathing-preset-${preset.id}`}
                        label={preset.label}
                        selected={selected}
                        onPress={() => {
                          setInhale(preset.inhaleSeconds);
                          setHold(preset.holdSeconds);
                          setExhale(preset.exhaleSeconds);
                          setDurationMin(preset.durationMinutes);
                        }}
                      />
                    );
                  })}
                </View>
              </View>
            ) : null}

            <Disclosure
              testID="breathing-custom"
              title={t('calm.breathing.customise')}
              caption={t('calm.breathing.pattern', {
                inhale,
                hold,
                exhale,
                minutes: durationMin,
              })}>
              {(
                [
                  [t('calm.breathing.inhale'), inhale, setInhale, 3, 8],
                  [t('calm.breathing.hold'), hold, setHold, 0, 6],
                  [t('calm.breathing.exhale'), exhale, setExhale, 4, 10],
                  [t('calm.breathing.duration'), durationMin, setDurationMin, 2, 10],
                ] as const
              ).map(([label, value, setValue, min, max]) => (
                <View key={label} style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Text style={{ flex: 1 }}>{label}</Text>
                  <IconButton
                    icon={Minus}
                    variant="round"
                    accessibilityLabel={t('calm.breathing.less', { label })}
                    disabled={value <= min}
                    onPress={() => setValue(value - 1)}
                  />
                  <Text variant="bodyStrong" style={{ minWidth: 32, textAlign: 'center' }}>
                    {value}
                  </Text>
                  <IconButton
                    icon={Plus}
                    variant="round"
                    accessibilityLabel={t('calm.breathing.more', { label })}
                    disabled={value >= max}
                    onPress={() => setValue(value + 1)}
                  />
                </View>
              ))}
              <SwitchRow
                testID="breathing-haptics-toggle"
                title={t('calm.breathing.haptics')}
                value={breathingHaptics}
                onChange={setBreathingHaptics}
              />
            </Disclosure>
            <Text variant="label" tone="secondary">
              {t('routine.player.stressBeforeTitle')}
            </Text>
            <RatingScale
              testID="breathing-before"
              label={t('routine.player.stressBeforeTitle')}
              values={[1, 2, 3, 4, 5]}
              value={breathStressBefore}
              onChange={setBreathStressBefore}
              lowLabel={t('calm.scale.stressLow')}
              highLabel={t('calm.scale.stressHigh')}
            />
            <PillButton
              testID="breathing-start"
              leadingIcon={Wind}
              label={t('calm.breathing.start')}
              onPress={() => {
                breathingElapsedRef.current = 0;
                setBreathingDoneMsg(false);
                setBreathStressAfter(null);
                setSavedSessionId(null);
                setBreathingElapsed(0);
                setBreathingStartedAt(now());
                setBreathingActive(true);
              }}
            />
            {breathingDoneMsg ? (
              <View style={{ gap: theme.spacing.s8 }}>
                <Text variant="bodyStrong" tone="accent">
                  {t('calm.breathing.saved')}
                </Text>
                <Text variant="label" tone="secondary">
                  {t('routine.player.stressAfterTitle')}
                </Text>
                <RatingScale
                  testID="breathing-after"
                  label={t('routine.player.stressAfterTitle')}
                  values={[1, 2, 3, 4, 5]}
                  value={breathStressAfter}
                  onChange={(value) => {
                    setBreathStressAfter(value);
                    if (savedSessionId) setBreathingStressAfter(savedSessionId, value);
                  }}
                  lowLabel={t('calm.scale.stressLow')}
                  highLabel={t('calm.scale.stressHigh')}
                />
              </View>
            ) : null}
          </View>
        )}

        <ListRow
          icon={Hand}
          title={
            content.massage.routines.find((r) => r.id === 'wind_down')?.name ??
            'Wind-down head and neck'
          }
          onPress={() => router.push({ pathname: '/routine/[id]', params: { id: 'wind_down' } })}
        />
      </SectionCard>

      {morningFirst ? <EveningCheckinCard today={today} /> : <MorningCheckinCard today={today} />}

      <ScalpCheckinCard today={today} />

      {/* Major life event log */}
      <SectionCard testID="calm-events-card" title={t('calm.eventsTitle')}>
        <Text tone="secondary">{t('calm.eventsSubtitle')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.s8 }}>
          {eventOptions.map((opt) => (
            <Chip
              key={opt.id}
              label={opt.label}
              selected={eventType === opt.id}
              onPress={() => setEventType(opt.id)}
            />
          ))}
        </View>
        <TextField
          testID="life-event-note"
          value={eventNote}
          onChangeText={setEventNote}
          placeholder={t('calm.eventNotePlaceholder')}
        />
        <PillButton
          testID="life-event-add"
          variant="secondary"
          leadingIcon={Plus}
          label={t('calm.addEvent')}
          onPress={() => {
            addLifeEvent(eventType, eventNote, today);
            setEventNote('');
          }}
        />
        {lifeEvents.slice(0, 5).map((ev) => (
          <ListRow
            key={ev.id}
            icon={Calendar}
            title={eventOptions.find((opt) => opt.id === ev.type)?.label ?? ev.type}
            caption={ev.note ? `${format.day(ev.localDate)} · ${ev.note}` : format.day(ev.localDate)}
          />
        ))}
      </SectionCard>
    </Screen>
  );
}
