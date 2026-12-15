import {
  Camera,
  Check,
  ClipboardCheck,
  Droplets,
  Hand,
  ListChecks,
  Pill,
  User,
  type LucideIcon,
} from '@/ui/icons';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { MassageRoutineListItem } from '@/features/routines/massageRoutineDetail';
import {
  IconButton,
  ListRow,
  ProgressBar,
  ProgressRing,
  Screen,
  SectionCard,
  StatNumber,
  Text,
} from '@/ui/components';
import { useTheme } from '@/ui/theme';

import {
  timeOfDay,
  type GreetingPeriod,
  type Tally,
  type TimelineKind,
  type TodaySummary,
} from './todaySummary';

export type TodayViewProps = {
  summary: TodaySummary;
  greeting: GreetingPeriod;
  /** Massage routines from the content database. */
  massageRoutines: readonly MassageRoutineListItem[];
  onOpenProfile: () => void;
  onOpenRoutine: (id: string) => void;
  /** Phase 3: opens or toggles a timeline item. Rows are not pressable without it. */
  onOpenTimelineItem?: (id: string) => void;
  /** Un-ticks a done item. Done rows are not pressable without it. */
  onUndoTimelineItem?: (id: string) => void;
  /** Rendered directly under the greeting, above the progress card. */
  topSection?: ReactNode;
  /** Additional sections rendered below the massage routines card. */
  extraSections?: ReactNode;
};

const KIND_ICONS: Record<TimelineKind, LucideIcon> = {
  habit: ListChecks,
  massage: Hand,
  care: Droplets,
  treatment: Pill,
  checkin: ClipboardCheck,
  photos: Camera,
};

/**
 * The Today screen, drawn from a summary. Presentational: it reads no clock
 * and no database, so it can be shown empty or populated (tests, style gallery).
 */
export function TodayView({
  summary,
  greeting,
  massageRoutines,
  onOpenProfile,
  onOpenRoutine,
  onOpenTimelineItem,
  onUndoTimelineItem,
  topSection,
  extraSections,
}: TodayViewProps) {
  const theme = useTheme();
  const { t, i18n } = useTranslation();

  const greetingText = {
    morning: t('today.greeting.morning'),
    afternoon: t('today.greeting.afternoon'),
    evening: t('today.greeting.evening'),
  }[greeting];

  const describe = (label: string, tally: Tally) =>
    tally.planned > 0
      ? t('today.stats.summary', { label, done: tally.done, planned: tally.planned })
      : t('today.stats.summaryNoTarget', { label, done: tally.done });

  const target = (tally: Tally) =>
    tally.planned > 0 ? t('today.stats.target', { planned: tally.planned }) : undefined;

  const stats = [
    { key: 'routines', label: t('today.stats.routines'), tally: summary.routines },
    { key: 'massage', label: t('today.stats.massage'), tally: summary.massageMinutes },
    { key: 'checkIns', label: t('today.stats.checkIns'), tally: summary.checkIns },
  ];

  const formatTime = (minutesOfDay: number) =>
    timeOfDay(minutesOfDay).toLocaleTimeString(i18n.language, {
      hour: 'numeric',
      minute: '2-digit',
    });

  const { routines } = summary;

  return (
    <Screen testID="today-screen">
      {/* The right-hand header button from the style prompt is left out until
          there is a real action for it (notifications and settings do not exist). */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s8 }}>
        <IconButton
          testID="today-profile"
          variant="round"
          icon={User}
          accessibilityLabel={t('today.openProfile')}
          onPress={onOpenProfile}
        />
        <Text variant="title" style={{ flex: 1 }}>
          {greetingText}
        </Text>
      </View>

      {topSection}

      <SectionCard testID="today-progress-card" title={t('today.progress.title')}>
        <ProgressBar
          testID="today-progress-bar"
          value={routines.fraction}
          label={
            routines.planned > 0
              ? t('today.progress.percent', { percent: routines.percent })
              : undefined
          }
          accessibilityLabel={t('today.progress.accessibilityLabel', {
            done: routines.done,
            planned: routines.planned,
          })}
        />
        <Text variant="caption" tone="secondary">
          {routines.planned > 0
            ? t('today.progress.count', { done: routines.done, planned: routines.planned })
            : t('today.progress.empty')}
        </Text>
      </SectionCard>

      <SectionCard testID="today-stats-card" title={t('today.stats.title')}>
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: theme.spacing.s16,
          }}>
          <View style={{ flexGrow: 1, flexShrink: 1, gap: theme.spacing.s12 }}>
            {stats.map((stat) => (
              <StatNumber
                key={stat.key}
                testID={`today-stat-${stat.key}`}
                value={String(stat.tally.done)}
                unit={target(stat.tally)}
                caption={stat.label}
                accessibilityLabel={describe(stat.label, stat.tally)}
              />
            ))}
          </View>
          <ProgressRing
            testID="today-rings"
            rings={stats.map((stat) => ({
              value: stat.tally.fraction,
              accessibilityLabel: describe(stat.label, stat.tally),
            }))}
          />
        </View>
      </SectionCard>

      <SectionCard testID="today-up-next-card" title={t('today.upNext.title')}>
        {summary.upNext.length === 0 ? (
          <Text tone="secondary">{t('today.upNext.empty')}</Text>
        ) : (
          <View style={{ gap: theme.spacing.s8 }}>
            {summary.upNext.map((item) => {
              const time = formatTime(item.minutesOfDay);
              return (
                <ListRow
                  key={item.id}
                  testID={`today-up-next-${item.id}`}
                  icon={KIND_ICONS[item.kind]}
                  title={item.title}
                  trailing={
                    <Text variant="label" tone="secondary">
                      {time}
                    </Text>
                  }
                  accessibilityLabel={t('today.upNext.rowAccessibilityLabel', {
                    title: item.title,
                    time,
                  })}
                  onPress={onOpenTimelineItem ? () => onOpenTimelineItem(item.id) : undefined}
                />
              );
            })}
          </View>
        )}
      </SectionCard>

      {summary.doneToday.length > 0 ? (
        <SectionCard testID="today-done-card" title={t('today.doneToday.title')}>
          <View style={{ gap: theme.spacing.s8 }}>
            {summary.doneToday.map((item) => {
              // Medicine logs stay; only habits can be un-ticked from here.
              const canUndo = item.kind !== 'treatment' && onUndoTimelineItem !== undefined;
              return (
                <ListRow
                  key={item.id}
                  testID={`today-done-${item.id}`}
                  icon={Check}
                  title={item.title}
                  caption={canUndo ? t('today.doneToday.undoHint') : undefined}
                  selected
                  onPress={canUndo ? () => onUndoTimelineItem(item.id) : undefined}
                />
              );
            })}
          </View>
        </SectionCard>
      ) : null}

      {massageRoutines.length > 0 ? (
        <SectionCard testID="today-massage-card" title={t('today.massage.title')}>
          <View style={{ gap: theme.spacing.s8 }}>
            {massageRoutines.map((routine) => (
              <ListRow
                key={routine.id}
                testID={`today-massage-${routine.id}`}
                icon={Hand}
                title={routine.name}
                caption={t('today.massage.rowCaption', {
                  length: t('routine.length', { minutes: routine.minutes }),
                  frequency: routine.frequency,
                })}
                onPress={() => onOpenRoutine(routine.id)}
              />
            ))}
          </View>
        </SectionCard>
      ) : null}
      {extraSections}
    </Screen>
  );
}
