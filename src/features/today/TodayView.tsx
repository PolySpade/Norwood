import {
  Camera,
  Circle,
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
  Screen,
  SectionCard,
  Text,
} from '@/ui/components';
import { useTheme } from '@/ui/theme';

import {
  timeOfDay,
  type GreetingPeriod,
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
  /** True when a tap opens a screen instead of ticking the item off. */
  opensScreen?: (id: string) => boolean;
  /** Today's date, already formatted. */
  dateLabel?: string;
  /** Already translated, e.g. "5 day streak". */
  streakLabel?: string;
  /** Buttons at the end of the plan card. */
  planActions?: ReactNode;
  /** Rendered above today's plan, for something that needs attention first. */
  notice?: ReactNode;
  /** Rendered under today's plan. */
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
  opensScreen,
  dateLabel,
  streakLabel,
  planActions,
  notice,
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

  const formatTime = (minutesOfDay: number) =>
    timeOfDay(minutesOfDay).toLocaleTimeString(i18n.language, {
      hour: 'numeric',
      minute: '2-digit',
    });

  const { routines } = summary;

  return (
    <Screen testID="today-screen">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s12 }}>
        <View style={{ flex: 1, gap: theme.spacing.s4 }}>
          {dateLabel ? (
            <Text variant="label" tone="secondary">
              {dateLabel}
            </Text>
          ) : null}
          <Text variant="title">{greetingText}</Text>
        </View>
        <IconButton
          testID="today-profile"
          variant="round"
          icon={User}
          accessibilityLabel={t('today.openProfile')}
          onPress={onOpenProfile}
        />
      </View>

      {notice}

      <SectionCard testID="today-up-next-card" title={t('today.progress.title')}>
        <ProgressBar
          testID="today-progress-bar"
          value={routines.fraction}
          accessibilityLabel={t('today.progress.accessibilityLabel', {
            done: routines.done,
            planned: routines.planned,
          })}
        />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: theme.spacing.s12 }}>
          <Text variant="label" tone="secondary">
            {routines.planned > 0
              ? t('today.progress.count', { done: routines.done, planned: routines.planned })
              : t('today.progress.empty')}
          </Text>
          {streakLabel ? (
            <Text variant="label" tone="accent">
              {streakLabel}
            </Text>
          ) : null}
        </View>

        {routines.planned > 0 && summary.upNext.length === 0 ? (
          <Text testID="today-all-done" variant="bodyStrong">
            {t('today.upNext.allDone')}
          </Text>
        ) : null}

        {summary.upNext.length > 0 ? (
          <View style={{ gap: theme.spacing.s8 }}>
            {summary.upNext.map((item) => {
              const time = formatTime(item.minutesOfDay);
              const opens = opensScreen?.(item.id) ?? false;
              return (
                <ListRow
                  key={item.id}
                  testID={`today-up-next-${item.id}`}
                  icon={KIND_ICONS[item.kind]}
                  title={item.title}
                  caption={time}
                  // An empty circle ticks it off here; a chevron opens the activity.
                  trailing={
                    opens || !onOpenTimelineItem ? undefined : (
                      <Circle size={26} strokeWidth={1.75} color={theme.colors.outline} />
                    )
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
        ) : null}

        {summary.doneToday.length > 0 ? (
          <View testID="today-done-card" style={{ gap: theme.spacing.s8 }}>
            <Text variant="label" tone="secondary">
              {t('today.doneToday.title')}
            </Text>
            {summary.doneToday.map((item) => {
              // Medicine logs stay; only habits can be un-ticked from here.
              const canUndo = item.kind !== 'treatment' && onUndoTimelineItem !== undefined;
              return (
                <ListRow
                  key={item.id}
                  testID={`today-done-${item.id}`}
                  icon={KIND_ICONS[item.kind]}
                  title={item.title}
                  caption={canUndo ? t('today.doneToday.undoHint') : undefined}
                  selected
                  onPress={canUndo ? () => onUndoTimelineItem(item.id) : undefined}
                />
              );
            })}
          </View>
        ) : null}

        {planActions}
      </SectionCard>

      {topSection}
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
