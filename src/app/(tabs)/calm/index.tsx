import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { TextInput, View } from 'react-native';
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
import type { LifeEventType, SheddingOrBreakage, SheddingVsUsual } from '@/db/schema';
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
  ListRow,
  PillButton,
  ProgressRing,
  Screen,
  SectionCard,
  Text,
} from '@/ui/components';
import { Hand, Moon, Plus, Sun, Wind } from '@/ui/icons';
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
  const content = useSyncExternalStore(subscribeContent, getContent, getContent);
  const flagOverrides = useStore(reviewFlagStore, (s) => s.overrides);
  const today = toLocalDate(new Date());

  const healthSummaries = useAppStore((s) => s.healthSummaries);
  const scalpCheckins = useAppStore((s) => s.scalpCheckins);
  const lifeEvents = useAppStore((s) => s.lifeEvents);
  const logMorningCheckin = useAppStore((s) => s.logMorningCheckin);
  const logEveningCheckin = useAppStore((s) => s.logEveningCheckin);
  const logScalpCheckin = useAppStore((s) => s.logScalpCheckin);
  const addLifeEvent = useAppStore((s) => s.addLifeEvent);
  const logBreathingSession = useAppStore((s) => s.logBreathingSession);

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
        logBreathingSession({
          localDate: today,
          ...breathingConfig,
          durationSeconds: breathingConfig.plannedDurationSeconds,
          startedAt: breathingStartedAt,
          completedAt: now(),
          stressBefore: breathStressBefore,
          stressAfter: breathStressAfter,
        });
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
    breathStressAfter,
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

  // Check-ins state
  const [sleepQuality, setSleepQuality] = useState<number>(3);
  const [morningSaved, setMorningSaved] = useState(false);

  const [stressRating, setStressRating] = useState<number>(3);
  const [stressTags, setStressTags] = useState<string[]>([]);
  const [eveningSaved, setEveningSaved] = useState(false);

  const [itch, setItch] = useState(0);
  const [flaking, setFlaking] = useState(0);
  const [oiliness, setOiliness] = useState(0);
  const [tenderness, setTenderness] = useState(0);
  const [sheddingVsUsual, setSheddingVsUsual] = useState<SheddingVsUsual>('same');
  const [sheddingOrBreakage, setSheddingOrBreakage] = useState<SheddingOrBreakage>('not_sure');
  const [scalpSaved, setScalpSaved] = useState(false);

  const [eventType, setEventType] = useState<LifeEventType>('major_stressor');
  const [eventNote, setEventNote] = useState('');

  const doctorTrigger = useMemo(
    () => evaluatePersistentScalpTriggers(scalpCheckins, content),
    [scalpCheckins, content]
  );

  const tagOptions = [
    { id: 'work', label: t('calm.tags.work') },
    { id: 'sleep', label: t('calm.tags.sleep') },
    { id: 'health', label: t('calm.tags.health') },
    { id: 'family', label: t('calm.tags.family') },
    { id: 'money', label: t('calm.tags.money') },
    { id: 'other', label: t('calm.tags.other') },
  ];

  const eventOptions: { id: LifeEventType; label: string }[] = [
    { id: 'illness', label: t('calm.eventTypes.illness') },
    { id: 'major_stressor', label: t('calm.eventTypes.major_stressor') },
    { id: 'diet_change', label: t('calm.eventTypes.diet_change') },
    { id: 'new_medicine', label: t('calm.eventTypes.new_medicine') },
  ];

  const toggleTag = (id: string) => {
    setStressTags((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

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

        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: theme.spacing.s8,
          }}>
          {breathingPresets.length === 0 ? (
            <Badge
              testID="breathing-custom-only-badge"
              tone="neutral"
              label={t('calm.breathing.customOnlyLabel')}
            />
          ) : null}
          <Chip
            testID="breathing-haptics-toggle"
            label={
              breathingHaptics ? t('calm.breathing.hapticsOn') : t('calm.breathing.hapticsOff')
            }
            selected={breathingHaptics}
            onPress={() => setBreathingHaptics((v) => !v)}
          />
        </View>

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
                logBreathingSession({
                  localDate: today,
                  ...breathingConfig,
                  durationSeconds: breathingElapsed,
                  startedAt: breathingStartedAt,
                  completedAt: now(),
                  stressBefore: breathStressBefore,
                  stressAfter: breathStressAfter,
                });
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

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.s8 }}>
              <Chip
                label={`${t('calm.breathing.inhale')}: ${inhale}`}
                selected={false}
                onPress={() => setInhale((v) => (v >= 8 ? 3 : v + 1))}
              />
              <Chip
                label={`${t('calm.breathing.hold')}: ${hold}`}
                selected={false}
                onPress={() => setHold((v) => (v >= 6 ? 0 : v + 1))}
              />
              <Chip
                label={`${t('calm.breathing.exhale')}: ${exhale}`}
                selected={false}
                onPress={() => setExhale((v) => (v >= 10 ? 4 : v + 1))}
              />
              <Chip
                label={`${t('calm.breathing.duration')}: ${durationMin}`}
                selected={false}
                onPress={() => setDurationMin((v) => (v >= 10 ? 2 : v + 1))}
              />
            </View>
            <Text variant="caption" tone="secondary">
              {t('routine.player.stressBeforeTitle')}
            </Text>
            <View style={{ flexDirection: 'row', gap: theme.spacing.s8 }}>
              {[1, 2, 3, 4, 5].map((n) => (
                <Chip
                  key={n}
                  label={String(n)}
                  selected={breathStressBefore === n}
                  onPress={() => setBreathStressBefore(n)}
                />
              ))}
            </View>
            <PillButton
              testID="breathing-start"
              leadingIcon={Wind}
              label={t('calm.breathing.start')}
              onPress={() => {
                breathingElapsedRef.current = 0;
                setBreathingDoneMsg(false);
                setBreathingElapsed(0);
                setBreathingStartedAt(now());
                setBreathingActive(true);
              }}
            />
            {breathingDoneMsg ? (
              <View style={{ gap: theme.spacing.s8 }}>
                <Text variant="caption" tone="accent">
                  {t('calm.breathing.saved')}
                </Text>
                <Text variant="caption" tone="secondary">
                  {t('routine.player.stressAfterTitle')}
                </Text>
                <View style={{ flexDirection: 'row', gap: theme.spacing.s8 }}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Chip
                      key={n}
                      label={String(n)}
                      selected={breathStressAfter === n}
                      onPress={() => setBreathStressAfter(n)}
                    />
                  ))}
                </View>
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

      {/* Morning sleep check-in */}
      <SectionCard testID="calm-morning-card" title={t('calm.morningTitle')}>
        <Text tone="secondary">{t('calm.morningPrompt')}</Text>
        <View style={{ flexDirection: 'row', gap: theme.spacing.s8 }}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Chip
              key={n}
              testID={`morning-sleep-${n}`}
              label={String(n)}
              selected={sleepQuality === n}
              onPress={() => setSleepQuality(n)}
            />
          ))}
        </View>
        <PillButton
          testID="morning-save"
          variant="secondary"
          leadingIcon={Sun}
          label={t('common.save')}
          onPress={() => {
            logMorningCheckin(sleepQuality, today);
            setMorningSaved(true);
          }}
        />
        {morningSaved ? (
          <Text variant="caption" tone="accent">
            {t('calm.morningSaved')}
          </Text>
        ) : null}
      </SectionCard>

      {/* Evening stress check-in */}
      <SectionCard testID="calm-evening-card" title={t('calm.eveningTitle')}>
        <Text tone="secondary">{t('calm.eveningPrompt')}</Text>
        <View style={{ flexDirection: 'row', gap: theme.spacing.s8 }}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Chip
              key={n}
              testID={`evening-stress-${n}`}
              label={String(n)}
              selected={stressRating === n}
              onPress={() => setStressRating(n)}
            />
          ))}
        </View>
        <Text variant="label" tone="secondary">
          {t('calm.eveningTagsTitle')}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.s8 }}>
          {tagOptions.map((tag) => (
            <Chip
              key={tag.id}
              label={tag.label}
              selected={stressTags.includes(tag.id)}
              onPress={() => toggleTag(tag.id)}
            />
          ))}
        </View>
        <PillButton
          testID="evening-save"
          variant="secondary"
          leadingIcon={Moon}
          label={t('common.save')}
          onPress={() => {
            logEveningCheckin(stressRating, stressTags, today);
            setEveningSaved(true);
          }}
        />
        {eveningSaved ? (
          <Text variant="caption" tone="accent">
            {t('calm.eveningSaved')}
          </Text>
        ) : null}
      </SectionCard>

      {/* Weekly scalp check-in */}
      <SectionCard testID="calm-scalp-card" title={t('calm.scalpTitle')}>
        <Text tone="secondary">{t('calm.scalpScaleHint')}</Text>
        {(
          [
            [t('calm.scalpItch'), itch, setItch],
            [t('calm.scalpFlaking'), flaking, setFlaking],
            [t('calm.scalpOiliness'), oiliness, setOiliness],
            [t('calm.scalpTenderness'), tenderness, setTenderness],
          ] as const
        ).map(([label, val, setter]) => (
          <View key={label} style={{ gap: theme.spacing.s4 }}>
            <Text variant="label">{label}</Text>
            <View style={{ flexDirection: 'row', gap: theme.spacing.s8 }}>
              {[0, 1, 2, 3].map((n) => (
                <Chip key={n} label={String(n)} selected={val === n} onPress={() => setter(n)} />
              ))}
            </View>
          </View>
        ))}

        <Text variant="label">{t('calm.sheddingTitle')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.s8 }}>
          <Chip
            label={t('calm.sheddingLess')}
            selected={sheddingVsUsual === 'less'}
            onPress={() => setSheddingVsUsual('less')}
          />
          <Chip
            label={t('calm.sheddingSame')}
            selected={sheddingVsUsual === 'same'}
            onPress={() => setSheddingVsUsual('same')}
          />
          <Chip
            label={t('calm.sheddingMore')}
            selected={sheddingVsUsual === 'more'}
            onPress={() => setSheddingVsUsual('more')}
          />
        </View>

        <Text variant="label">{t('calm.sheddingTypeTitle')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.s8 }}>
          <Chip
            label={t('calm.typeShedding')}
            selected={sheddingOrBreakage === 'shedding'}
            onPress={() => setSheddingOrBreakage('shedding')}
          />
          <Chip
            label={t('calm.typeBreakage')}
            selected={sheddingOrBreakage === 'breakage'}
            onPress={() => setSheddingOrBreakage('breakage')}
          />
          <Chip
            label={t('calm.typeNotSure')}
            selected={sheddingOrBreakage === 'not_sure'}
            onPress={() => setSheddingOrBreakage('not_sure')}
          />
        </View>

        <PillButton
          testID="scalp-save"
          variant="secondary"
          label={t('common.save')}
          onPress={() => {
            logScalpCheckin({
              itch,
              flaking,
              oiliness,
              tenderness,
              sheddingVsUsual,
              sheddingOrBreakage,
              localDate: today,
            });
            setScalpSaved(true);
          }}
        />
        {scalpSaved ? (
          <Text variant="caption" tone="accent">
            {t('calm.scalpSaved')}
          </Text>
        ) : null}
      </SectionCard>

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
        <TextInput
          testID="life-event-note"
          value={eventNote}
          onChangeText={setEventNote}
          placeholder={t('calm.eventNotePlaceholder')}
          placeholderTextColor={theme.colors.textSecondary}
          style={{
            backgroundColor: theme.colors.bgCardRaised,
            color: theme.colors.textPrimary,
            padding: theme.spacing.s12,
            borderRadius: theme.radius.inner,
            minHeight: theme.minTouchTarget,
          }}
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
            icon={Plus}
            title={ev.note ?? ev.type}
            caption={`${ev.localDate} · ${ev.type}`}
          />
        ))}
      </SectionCard>
    </Screen>
  );
}
