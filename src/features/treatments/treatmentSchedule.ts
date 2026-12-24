/**
 * When a treatment is due, and which of today's times have been logged.
 * Pure and clock-free. Scheduling only: no doses.
 */
import type { IntakeSchedule } from '@/db/schema';
import { parseMinutes } from '@/features/habits/reminders';
import { addDays } from '@/features/habits/streaks';

const DEFAULT_TREATMENT_MINUTES = 20 * 60;

interface ScheduledTreatment {
  id: string;
  schedule: IntakeSchedule;
  courseStartDate?: string | null;
}

interface TreatmentLogDate {
  treatmentId: string;
  localDate: string;
}

function latestLogDate(
  treatmentId: string,
  logs: readonly TreatmentLogDate[],
  through: string
): string | null {
  let latest: string | null = null;
  for (const log of logs) {
    if (log.treatmentId !== treatmentId || log.localDate > through) continue;
    if (latest === null || log.localDate > latest) latest = log.localDate;
  }
  return latest;
}

/** Next due date of an every-N-days treatment: N days after the last log, or the start date. */
function intervalDueDate(
  treatment: ScheduledTreatment,
  intervalDays: number,
  logs: readonly TreatmentLogDate[],
  through: string,
  today: string
): string {
  const last = latestLogDate(treatment.id, logs, through);
  if (last === null) return treatment.courseStartDate ?? today;
  return addDays(last, Math.max(1, Math.round(intervalDays)));
}

/**
 * Whether a treatment belongs on Today. An every-N-days treatment stays due
 * until it is logged, and stays listed (as done) on the day it was logged.
 */
export function isTreatmentOnToday(
  treatment: ScheduledTreatment,
  logs: readonly TreatmentLogDate[],
  today: string,
  dayOfWeek: number
): boolean {
  const { schedule } = treatment;
  if (schedule.kind === 'weekdays') return schedule.days.some((day) => day === dayOfWeek);
  if (schedule.kind !== 'every_n_days') return true;
  if (logs.some((l) => l.treatmentId === treatment.id && l.localDate === today)) return true;
  return intervalDueDate(treatment, schedule.intervalDays, logs, today, today) <= today;
}

/**
 * Dates to remind on for an every-N-days treatment. It repeats for three days
 * because the treatment stays due until logged, then falls back to the interval
 * in case the app is not opened. Logging it re-plans the dates.
 */
export function intervalReminderDates(
  treatment: ScheduledTreatment,
  intervalDays: number,
  logs: readonly TreatmentLogDate[],
  today: string
): string[] {
  const interval = Math.max(1, Math.round(intervalDays));
  const due = intervalDueDate(treatment, interval, logs, today, today);
  const first = due > today ? due : today;
  return [...new Set([0, 1, 2, interval, interval * 2])]
    .sort((a, b) => a - b)
    .map((offset) => addDays(first, offset));
}

export interface TreatmentSlot {
  minutesOfDay: number;
  done: boolean;
}

/**
 * One slot per scheduled time today. Each log fills the nearest open slot, so
 * an evening log does not tick off a missed morning.
 */
export function treatmentSlotsForDay(
  schedule: IntakeSchedule,
  takenAtToday: readonly number[]
): TreatmentSlot[] {
  const times = schedule.kind === 'as_directed' ? [] : schedule.times;
  const slots: TreatmentSlot[] = (
    times.length > 0 ? times.map(parseMinutes) : [DEFAULT_TREATMENT_MINUTES]
  )
    .sort((a, b) => a - b)
    .map((minutesOfDay) => ({ minutesOfDay, done: false }));

  for (const takenAt of [...takenAtToday].sort((a, b) => a - b)) {
    const at = new Date(takenAt);
    const minutes = at.getHours() * 60 + at.getMinutes();
    let nearest: TreatmentSlot | null = null;
    for (const slot of slots) {
      if (slot.done) continue;
      if (
        nearest === null ||
        Math.abs(slot.minutesOfDay - minutes) < Math.abs(nearest.minutesOfDay - minutes)
      ) {
        nearest = slot;
      }
    }
    if (nearest) nearest.done = true;
  }
  return slots;
}
