import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { useAppStore } from '@/data/appStore';
import { toLocalDate } from '@/db/helpers';
import { parseLocalDate } from '@/features/habits/streaks';
import { IconButton, SectionCard, Text } from '@/ui/components';
import { useFormat } from '@/ui/format';
import { ChevronLeft, ChevronRight } from '@/ui/icons';
import { useTheme } from '@/ui/theme';

import { buildMonthGrid, shiftMonth, type CalendarDayCell } from './calendarLogic';

const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const;

export interface MonthlyCalendarCardProps {
  today?: string;
}

export function MonthlyCalendarCard({ today: todayProp }: MonthlyCalendarCardProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const format = useFormat();
  const today = todayProp ?? toLocalDate(new Date());

  const habitLogs = useAppStore((s) => s.habitLogs);
  const treatmentLogs = useAppStore((s) => s.treatmentLogs);
  const routineRuns = useAppStore((s) => s.routineRuns);
  const lifeEvents = useAppStore((s) => s.lifeEvents);
  const photoSessions = useAppStore((s) => s.photoSessions);

  const [cursor, setCursor] = useState<{ year: number; monthIndex0: number }>(() => {
    const parsed = parseLocalDate(today);
    return { year: parsed.getFullYear(), monthIndex0: parsed.getMonth() };
  });
  const [selectedDate, setSelectedDate] = useState<string>(today);

  const grid = useMemo(
    () =>
      buildMonthGrid(cursor.year, cursor.monthIndex0, {
        habitLogs,
        treatmentLogs,
        routineRuns,
        lifeEvents,
        photoSessions,
        today,
      }),
    [
      cursor.year,
      cursor.monthIndex0,
      habitLogs,
      treatmentLogs,
      routineRuns,
      lifeEvents,
      photoSessions,
      today,
    ]
  );

  const weeks = useMemo(() => {
    const cells: (CalendarDayCell | null)[] = [
      ...Array.from({ length: grid.leadingBlankCount }, () => null),
      ...grid.days,
    ];
    while (cells.length % 7 !== 0) {
      cells.push(null);
    }
    const rows: (CalendarDayCell | null)[][] = [];
    for (let i = 0; i < cells.length; i += 7) {
      rows.push(cells.slice(i, i + 7));
    }
    return rows;
  }, [grid.leadingBlankCount, grid.days]);

  const selectedDay = grid.days.find((d) => d.localDate === selectedDate) ?? null;

  return (
    <SectionCard testID="progress-calendar-card" title={t('progress.calendar.title')}>
      <Text variant="caption" tone="secondary">
        {t('progress.calendar.subtitle')}
      </Text>

      {/* Month header navigation */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: theme.spacing.s8,
        }}>
        <IconButton
          testID="calendar-prev-month"
          icon={ChevronLeft}
          accessibilityLabel={t('progress.calendar.prevMonth')}
          onPress={() => setCursor((prev) => shiftMonth(prev.year, prev.monthIndex0, -1))}
        />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s8 }}>
          <Text testID="calendar-month-label" variant="bodyStrong">
            {format.month(cursor.year, cursor.monthIndex0)}
          </Text>
        </View>
        <IconButton
          testID="calendar-next-month"
          icon={ChevronRight}
          accessibilityLabel={t('progress.calendar.nextMonth')}
          // Nothing can be logged in a month that has not started.
          disabled={grid.days.some((d) => d.localDate >= today)}
          onPress={() => setCursor((prev) => shiftMonth(prev.year, prev.monthIndex0, 1))}
        />
      </View>

      {/* Weekday headers */}
      <View style={{ flexDirection: 'row', gap: theme.spacing.s4 }}>
        {WEEKDAYS.map((day) => (
          <View key={day} style={{ flex: 1, alignItems: 'center' }}>
            <Text variant="caption" tone="secondary">
              {format.weekday(day)}
            </Text>
          </View>
        ))}
      </View>

      {/* 7-column day grid */}
      <View style={{ gap: theme.spacing.s4 }}>
        {weeks.map((week, rowIdx) => (
          <View key={`${grid.label}-w-${rowIdx}`} style={{ flexDirection: 'row', gap: theme.spacing.s4 }}>
            {week.map((day, colIdx) => {
              if (!day) {
                return <View key={`blank-${rowIdx}-${colIdx}`} style={{ flex: 1, minHeight: 44 }} />;
              }
              const isSelected = day.localDate === selectedDate;
              const cellBg = isSelected
                ? theme.colors.accent
                : day.hasActivity
                  ? theme.colors.accentSoft
                  : theme.colors.bgCardRaised;

              return (
                <Pressable
                  key={day.localDate}
                  testID={`calendar-day-${day.localDate}`}
                  onPress={() => setSelectedDate(day.localDate)}
                  accessibilityRole="button"
                  accessibilityLabel={format.fullDay(day.localDate)}
                  accessibilityState={{ selected: isSelected }}
                  style={({ pressed }) => ({
                    flex: 1,
                    minHeight: 44,
                    borderRadius: theme.radius.small,
                    backgroundColor: cellBg,
                    borderWidth: day.isToday && !isSelected ? 1.5 : 0,
                    borderColor: day.isToday && !isSelected ? theme.colors.outline : undefined,
                    alignItems: 'center',
                    justifyContent: 'center',
                    paddingVertical: theme.spacing.s4,
                    gap: 2,
                    opacity: pressed ? 0.75 : 1,
                  })}>
                  <Text
                    variant="label"
                    tone={isSelected ? 'onAccent' : day.hasActivity ? 'default' : 'secondary'}>
                    {day.dayOfMonth}
                  </Text>
                  <View
                    style={{
                      height: 6,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 3,
                    }}>
                    {day.eventsCount > 0 ? (
                      <View
                        testID={`calendar-dot-event-${day.localDate}`}
                        style={{
                          width: 5,
                          height: 5,
                          borderRadius: theme.radius.pill,
                          backgroundColor: isSelected ? theme.colors.textOnAccent : theme.colors.caution,
                        }}
                      />
                    ) : null}
                    {day.photosCount > 0 ? (
                      <View
                        testID={`calendar-dot-photo-${day.localDate}`}
                        style={{
                          width: 5,
                          height: 5,
                          borderRadius: theme.radius.pill,
                          backgroundColor: isSelected
                            ? theme.colors.textOnAccent
                            : theme.colors.accentStroke,
                        }}
                      />
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>

      {/* Calm legend */}
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: theme.spacing.s12,
          alignItems: 'center',
        }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s4 }}>
          <View
            style={{
              width: 10,
              height: 10,
              borderRadius: theme.radius.pill,
              backgroundColor: theme.colors.accentSoft,
              borderWidth: 1,
              borderColor: theme.colors.accentStroke,
            }}
          />
          <Text variant="caption" tone="secondary">
            {t('progress.calendar.legendDone')}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s4 }}>
          <View
            style={{
              width: 8,
              height: 8,
              borderRadius: theme.radius.pill,
              backgroundColor: theme.colors.caution,
            }}
          />
          <Text variant="caption" tone="secondary">
            {t('progress.calendar.legendEvent')}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s4 }}>
          <View
            style={{
              width: 8,
              height: 8,
              borderRadius: theme.radius.pill,
              backgroundColor: theme.colors.accentStroke,
            }}
          />
          <Text variant="caption" tone="secondary">
            {t('progress.calendar.legendPhoto')}
          </Text>
        </View>
      </View>

      {/* Selected day details */}
      {selectedDay ? (
        <View
          testID="calendar-selected-day"
          style={{
            backgroundColor: theme.colors.bgCardRaised,
            borderRadius: theme.radius.inner,
            padding: theme.spacing.s12,
            gap: theme.spacing.s4,
          }}>
          <Text variant="bodyStrong">
            {format.fullDay(selectedDay.localDate)}
          </Text>
          {!selectedDay.hasActivity &&
          selectedDay.eventsCount === 0 &&
          selectedDay.photosCount === 0 ? (
            <Text variant="caption" tone="secondary">
              {t('progress.calendar.emptyDay')}
            </Text>
          ) : (
            <View style={{ gap: theme.spacing.s4 }}>
              {(
                [
                  [selectedDay.habitsDone, t('progress.calendar.habitsLogged', { count: selectedDay.habitsDone })],
                  [selectedDay.treatmentsDone, t('progress.calendar.treatmentsLogged', { count: selectedDay.treatmentsDone })],
                  [selectedDay.routinesDone, t('progress.calendar.routinesLogged', { count: selectedDay.routinesDone })],
                  [selectedDay.eventsCount, t('progress.calendar.eventsCount', { count: selectedDay.eventsCount })],
                  [selectedDay.photosCount, t('progress.calendar.photosCount', { count: selectedDay.photosCount })],
                ] as const
              )
                .filter(([count]) => count > 0)
                .map(([, label]) => (
                  <Text key={label} variant="label">
                    {label}
                  </Text>
                ))}
              {selectedDay.eventLabels.map((label, idx) => (
                <Text
                  key={`${selectedDay.localDate}-ev-${idx}`}
                  variant="caption"
                  tone="secondary">
                  • {label}
                </Text>
              ))}
            </View>
          )}
        </View>
      ) : null}
    </SectionCard>
  );
}
