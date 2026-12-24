import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, TextInput, View } from 'react-native';

import { useAppStore } from '@/data/appStore';
import { now, toLocalDate } from '@/db/helpers';
import type { DayOfWeek } from '@/db/schema';
import {
  formatAssessmentStageLabel,
  formatPatternCode,
  readSavedAssessment,
} from '@/features/assessment/norwoodAssessment';
import { listDatabaseHabitCatalog, type WashDaySlotId } from '@/features/habits/catalog';
import { syncAppNotifications } from '@/features/habits/expoNotifications';
import { parseMinutes } from '@/features/habits/reminders';
import { habitLink } from '@/features/habits/linkedHabits';
import { calculateForgivingStreak } from '@/features/habits/streaks';
import { openMission } from '@/features/missions/missionNavigation';
import { MissionsCard } from '@/features/missions/MissionsCard';
import { POINTS, type Mission } from '@/features/missions/missionsLogic';
import { useMissions } from '@/features/missions/useMissions';
import { triggerPulseHaptic } from '@/features/routines/playerFeedback';
import { ActionToast, type ActionToastContent } from '@/features/today/ActionToast';
import { listMassageRoutines } from '@/features/routines/massageRoutineDetail';
import { TodayView } from '@/features/today/TodayView';
import {
  greetingPeriod,
  summarizeToday,
  type TimelineItemInput,
  type TimelineKind,
} from '@/features/today/todaySummary';
import { isMinoxidilSpacingTooClose } from '@/features/treatments/treatmentLogic';
import { isTreatmentOnToday, treatmentSlotsForDay } from '@/features/treatments/treatmentSchedule';
import {
  Badge,
  Chip,
  ListRow,
  PillButton,
  Screen,
  SectionCard,
  Text,
} from '@/ui/components';
import { ArrowDown, ArrowUp, Check, ClipboardCheck, Droplets, Pill, Plus } from '@/ui/icons';
import { useTheme } from '@/ui/theme';

export default function TodayScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { t } = useTranslation();

  const todayDate = new Date();
  const today = toLocalDate(todayDate);
  const dow = todayDate.getDay() as DayOfWeek;

  const hairProfile = useAppStore((s) => s.hairProfile);
  const savedAssessment = readSavedAssessment(hairProfile.answers);
  const habits = useAppStore((s) => s.habits);
  const habitLogs = useAppStore((s) => s.habitLogs);
  const routineRuns = useAppStore((s) => s.routineRuns);
  const treatments = useAppStore((s) => s.treatments);
  const treatmentLogs = useAppStore((s) => s.treatmentLogs);
  const refillReminders = useAppStore((s) => s.refillReminders);
  const notificationSettings = useAppStore((s) => s.notificationSettings);
  const morningCheckins = useAppStore((s) => s.morningCheckins);
  const eveningCheckins = useAppStore((s) => s.eveningCheckins);
  const washDayEnabled = useAppStore((s) => s.washDayEnabled);
  const washDayOrder = useAppStore((s) => s.washDayOrder);
  const toggleHabitDone = useAppStore((s) => s.toggleHabitDone);
  const addHabit = useAppStore((s) => s.addHabit);
  const setWashDayEnabled = useAppStore((s) => s.setWashDayEnabled);
  const reorderWashDaySlot = useAppStore((s) => s.reorderWashDaySlot);
  const logTreatmentTaken = useAppStore((s) => s.logTreatmentTaken);

  const missionNudgeTitle = t('missions.reminder.notification');
  useEffect(() => {
    void syncAppNotifications({
      habits,
      treatments,
      treatmentLogs,
      refillReminders,
      notificationSettings,
      missionNudgeTitle,
    });
  }, [habits, treatments, treatmentLogs, refillReminders, notificationSettings, missionNudgeTitle]);

  const [addHabitOpen, setAddHabitOpen] = useState(false);
  const [toast, setToast] = useState<ActionToastContent | null>(null);
  const showToast = (content: Omit<ActionToastContent, 'key'>) =>
    setToast((previous) => ({ ...content, key: (previous?.key ?? 0) + 1 }));
  const dismissToast = useCallback(() => setToast(null), []);

  // The "Add your first habit" mission opens this screen with `addHabit=1`.
  const { addHabit: addHabitParam } = useLocalSearchParams<{ addHabit?: string }>();
  const addHabitVisible = addHabitOpen || addHabitParam === '1';
  const closeAddHabit = () => {
    setAddHabitOpen(false);
    if (addHabitParam !== undefined) router.setParams({ addHabit: undefined });
  };

  const missions = useMissions();
  const handleOpenMission = (mission: Mission) => {
    if (mission.action === 'add_habit') {
      setAddHabitOpen(true);
    } else if (mission.action !== 'today') {
      openMission(router, mission);
    }
  };
  const [customHabitName, setCustomHabitName] = useState('');
  const [customHabitTime, setCustomHabitTime] = useState('09:00');

  const catalog = listDatabaseHabitCatalog();
  const massageRoutines = listMassageRoutines();

  const activeHabitsToday = habits.filter((h) => !h.archived && h.daysOfWeek.includes(dow));

  const activeTreatmentsToday = treatments.filter((tr) => {
    if (tr.endedAt !== null || tr.paused) return false;
    return isTreatmentOnToday(tr, treatmentLogs, today, dow);
  });

  const hasKetoconazoleToday = activeTreatmentsToday.some(
    (tr) => tr.presetId === 'ketoconazole_shampoo'
  );

  const timeline: TimelineItemInput[] = [];

  for (const h of activeHabitsToday) {
    const done = habitLogs.some(
      (l) => l.habitId === h.id && l.localDate === today && l.status === 'done'
    );
    const kind: TimelineKind =
      h.sourceCollection === 'massage'
        ? 'massage'
        : h.sourceId === 'progress_photo'
          ? 'photos'
          : h.sourceId === 'sleep_checkin' || h.sourceId === 'stress_checkin'
            ? 'checkin'
            : 'habit';
    timeline.push({
      id: `habit:${h.id}`,
      title: h.name,
      kind,
      minutesOfDay: h.timeOfDay ? parseMinutes(h.timeOfDay) : 9 * 60,
      done,
    });
  }

  for (const tr of activeTreatmentsToday) {
    const takenToday = treatmentLogs
      .filter((l) => l.treatmentId === tr.id && l.localDate === today)
      .map((l) => l.takenAt);
    const slots = treatmentSlotsForDay(tr.schedule, takenToday);
    slots.forEach((slot, index) => {
      timeline.push({
        id: slots.length > 1 ? `treatment:${tr.id}:${index}` : `treatment:${tr.id}`,
        title: tr.name,
        kind: 'treatment',
        minutesOfDay: slot.minutesOfDay,
        done: slot.done,
      });
    });
  }

  const routinesPlanned = timeline.length;
  const routinesDone = timeline.filter((item) => item.done).length;

  const massageMinutesDone = Math.round(
    routineRuns
      .filter((r) => r.routineKind === 'massage' && r.status === 'completed' && r.localDate === today)
      .reduce((acc, r) => acc + r.durationSeconds, 0) / 60
  );

  const checkInsDone =
    (morningCheckins.some((c) => c.localDate === today) ? 1 : 0) +
    (eveningCheckins.some((c) => c.localDate === today) ? 1 : 0);

  const summary = summarizeToday({
    routinesPlanned,
    routinesDone,
    massageMinutesPlanned: 0,
    massageMinutesDone,
    checkInsPlanned: 0,
    checkInsDone,
    timeline,
  });

  const streakDates = [
    ...habitLogs.filter((l) => l.status === 'done').map((l) => l.localDate),
    ...routineRuns.filter((r) => r.status === 'completed').map((r) => r.localDate),
    ...treatmentLogs.map((l) => l.localDate),
  ];
  const overallStreak = calculateForgivingStreak({ completedDates: streakDates, today });

  const handleOpenTimelineItem = (timelineId: string) => {
    if (timelineId.startsWith('habit:')) {
      const habitId = timelineId.slice('habit:'.length);
      const habit = habits.find((h) => h.id === habitId);
      const wasDone = habitLogs.some(
        (l) => l.habitId === habitId && l.localDate === today && l.status === 'done'
      );
      // A habit that stands for a check-in, a massage, breathing or photos
      // opens the real thing; finishing it there ticks the habit off.
      const link = habit && !wasDone ? habitLink(habit) : null;
      if (link) {
        switch (link.kind) {
          case 'massage':
            if (massageRoutines.some((r) => r.id === link.routineId)) {
              router.push({ pathname: '/routine/[id]', params: { id: link.routineId } });
              return;
            }
            break;
          case 'photos':
            router.push('/photos');
            return;
          default:
            router.navigate('/calm');
            return;
        }
      }
      toggleHabitDone(habitId, today);
      if (habit && !wasDone) {
        void triggerPulseHaptic(true);
        showToast({
          message: t('today.toast.habitDone', { name: habit.name }),
          points: POINTS.habitDone,
          onUndo: () => toggleHabitDone(habitId, today),
        });
      }
      return;
    }
    if (timelineId.startsWith('treatment:')) {
      const trId = timelineId.split(':')[1] ?? '';
      const treatment = treatments.find((tr) => tr.id === trId);
      const takenAt = now();
      const tooClose =
        treatment?.presetId === 'minoxidil_topical' &&
        treatment.schedule.kind === 'daily' &&
        treatment.schedule.times.length >= 2 &&
        isMinoxidilSpacingTooClose(
          treatmentLogs.filter((l) => l.treatmentId === trId).map((l) => l.takenAt),
          takenAt
        );
      logTreatmentTaken(trId, takenAt);
      if (treatment) {
        void triggerPulseHaptic(true);
        // Medicines are logged, never scored.
        const logged = t('today.toast.treatmentLogged', { name: treatment.name });
        showToast({
          message: tooClose ? `${logged}. ${t('treatments.minoxidilSpacingNotice')}` : logged,
          points: 0,
        });
      }
    }
  };

  const handleUndoTimelineItem = (timelineId: string) => {
    if (!timelineId.startsWith('habit:')) return;
    toggleHabitDone(timelineId.slice('habit:'.length), today);
  };

  const washSlotLabel = (slot: WashDaySlotId): string => {
    switch (slot) {
      case 'massage_or_oil':
        return t('today.washDay.slotMassageOrOil');
      case 'shampoo':
        return hasKetoconazoleToday
          ? t('today.washDay.slotShampooKeto')
          : t('today.washDay.slotShampoo');
      case 'dry':
        return t('today.washDay.slotDry');
      case 'topical_treatment':
        return t('today.washDay.slotTopical');
    }
  };

  return (
    <>
      <TodayView
        summary={summary}
        greeting={greetingPeriod(todayDate)}
        massageRoutines={massageRoutines}
        onOpenProfile={() => router.push('/profile')}
        onOpenRoutine={(id) => router.push({ pathname: '/routine/[id]', params: { id } })}
        onOpenTimelineItem={handleOpenTimelineItem}
        onUndoTimelineItem={handleUndoTimelineItem}
        topSection={
          // Missions, level and this week's active days
          <MissionsCard
            summary={missions.summary}
            week={missions.week}
            onOpenMission={handleOpenMission}
            onOpenAll={() => router.push('/missions')}
          />
        }
        extraSections={
          <View style={{ gap: theme.layout.cardGap }}>
            {/* Habits & forgiving streak */}
            <SectionCard testID="today-habits-card" title={t('today.habits.title')}>
              {overallStreak.currentStreak > 0 ? (
                <Badge
                  label={t('today.habits.streak', { count: overallStreak.currentStreak })}
                />
              ) : null}
              <Text variant="caption" tone="secondary">
                {t('today.habits.streakRule')}
              </Text>
              <PillButton
                testID="today-add-habit"
                variant="secondary"
                leadingIcon={Plus}
                label={t('today.habits.addHabit')}
                onPress={() => setAddHabitOpen(true)}
              />
            </SectionCard>

            {/* Wash-day sequence ("a common sequence", reorderable) */}
            <SectionCard testID="today-wash-day-card" title={t('today.washDay.title')}>
              <Text variant="caption" tone="secondary">
                {t('today.washDay.subtitle')}
              </Text>
              <Chip
                testID="today-wash-day-toggle"
                label={
                  washDayEnabled ? t('today.washDay.toggleOn') : t('today.washDay.toggleOff')
                }
                selected={washDayEnabled}
                onPress={() => setWashDayEnabled(!washDayEnabled)}
              />
              {washDayEnabled ? (
                <View style={{ gap: theme.spacing.s8 }}>
                  {washDayOrder.map((slot, idx) => (
                    <View
                      key={slot}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: theme.spacing.s8,
                        backgroundColor: theme.colors.bgCardRaised,
                        padding: theme.spacing.s12,
                        borderRadius: theme.radius.inner,
                      }}>
                      <Text style={{ flex: 1 }}>
                        {idx + 1}. {washSlotLabel(slot)}
                      </Text>
                      <PillButton
                        variant="secondary"
                        leadingIcon={ArrowUp}
                        label=""
                        accessibilityLabel={t('today.washDay.moveUp')}
                        disabled={idx === 0}
                        onPress={() => reorderWashDaySlot(idx, 'up')}
                      />
                      <PillButton
                        variant="secondary"
                        leadingIcon={ArrowDown}
                        label=""
                        accessibilityLabel={t('today.washDay.moveDown')}
                        disabled={idx === washDayOrder.length - 1}
                        onPress={() => reorderWashDaySlot(idx, 'down')}
                      />
                    </View>
                  ))}
                </View>
              ) : null}
            </SectionCard>

            {/* Quick links to Assessment, Care routines & Treatments */}
            <SectionCard>
              <ListRow
                testID="today-open-assessment"
                icon={ClipboardCheck}
                title={t('assessment.title')}
                caption={
                  savedAssessment
                    ? t('assessment.cardSummaryWithScale', {
                        pattern: formatPatternCode(savedAssessment.pattern),
                        stageLabel: formatAssessmentStageLabel(savedAssessment),
                      })
                    : t('assessment.startAssessment')
                }
                onPress={() => router.push('/assessment')}
              />
              <ListRow
                testID="today-open-care"
                icon={Droplets}
                title={t('today.care.title')}
                caption={t('today.care.openAll')}
                onPress={() => router.push('/care')}
              />
              <ListRow
                testID="today-open-treatments"
                icon={Pill}
                title={t('today.treatments.title')}
                caption={t('today.treatments.openAll')}
                onPress={() => router.push('/treatments')}
              />
            </SectionCard>
          </View>
        }
      />

      <ActionToast toast={toast} onDismiss={dismissToast} />

      <Modal visible={addHabitVisible} animationType="slide" onRequestClose={closeAddHabit}>
        <Screen testID="add-habit-modal" edges={['top', 'left', 'right', 'bottom']}>
          <Text variant="title">{t('today.habits.addHabit')}</Text>

          <SectionCard title={t('today.habits.customHabit')}>
            <TextInput
              testID="custom-habit-name"
              value={customHabitName}
              onChangeText={setCustomHabitName}
              placeholder={t('today.habits.habitNamePlaceholder')}
              placeholderTextColor={theme.colors.textSecondary}
              style={{
                backgroundColor: theme.colors.bgCardRaised,
                color: theme.colors.textPrimary,
                padding: theme.spacing.s12,
                borderRadius: theme.radius.inner,
                minHeight: theme.minTouchTarget,
              }}
            />
            <TextInput
              testID="custom-habit-time"
              value={customHabitTime}
              onChangeText={setCustomHabitTime}
              placeholder={t('today.habits.timePlaceholder')}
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
              testID="custom-habit-save"
              label={t('common.add')}
              disabled={!customHabitName.trim()}
              onPress={() => {
                addHabit({
                  sourceKind: 'user',
                  name: customHabitName.trim(),
                  timeOfDay: /^\d{2}:\d{2}$/.test(customHabitTime) ? customHabitTime : '09:00',
                  reminderEnabled: true,
                });
                setCustomHabitName('');
                closeAddHabit();
              }}
            />
          </SectionCard>

          <SectionCard title={t('today.habits.fromLibrary')}>
            <View style={{ gap: theme.spacing.s8 }}>
              {catalog.map((item) => {
                const alreadyAdded = habits.some((h) => h.sourceId === item.sourceId);
                return (
                  <ListRow
                    key={`${item.collection}:${item.sourceId}`}
                    icon={alreadyAdded ? Check : Plus}
                    title={item.name}
                    onPress={() => {
                      if (!alreadyAdded) {
                        addHabit({
                          sourceKind: 'database',
                          sourceCollection: item.collection,
                          sourceId: item.sourceId,
                          name: item.name,
                          reminderEnabled: true,
                        });
                      }
                      closeAddHabit();
                    }}
                  />
                );
              })}
            </View>
          </SectionCard>

          <PillButton
            variant="secondary"
            label={t('common.close')}
            onPress={() => closeAddHabit()}
          />
        </Screen>
      </Modal>
    </>
  );
}
