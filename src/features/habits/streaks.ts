/**
 * Forgiving streak calculator (master prompt 5.1).
 *
 * Rule: one missed scheduled day per calendar week (Monday-Sunday) does not
 * break a streak. Two or more missed scheduled days in the same week break it.
 */
import type { DayOfWeek } from '@/db/schema';

/** Parse `YYYY-MM-DD` into a local Date at noon (avoids DST midnight edges). */
export function parseLocalDate(localDate: string): Date {
  const [y, m, d] = localDate.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

export function formatLocalDate(date: Date): string {
  const y = String(date.getFullYear()).padStart(4, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(localDate: string, delta: number): string {
  const date = parseLocalDate(localDate);
  date.setDate(date.getDate() + delta);
  return formatLocalDate(date);
}

/** Monday-start week key (`YYYY-MM-DD` of that week's Monday). */
export function weekStartKey(localDate: string): string {
  const date = parseLocalDate(localDate);
  const dow = date.getDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
  const offset = dow === 0 ? -6 : 1 - dow;
  date.setDate(date.getDate() + offset);
  return formatLocalDate(date);
}

export interface StreakOptions {
  /** Completed local dates (`YYYY-MM-DD`). */
  completedDates: readonly string[];
  /** Reference "today" local date (`YYYY-MM-DD`). */
  today: string;
  /** Scheduled days of week; defaults to every day `[0..6]`. */
  scheduledDays?: readonly DayOfWeek[];
  /** Earliest date to evaluate back to (e.g. habit creation date). Optional. */
  startDate?: string;
}

export interface StreakResult {
  /** Number of completed scheduled sessions in the active forgiving streak. */
  currentStreak: number;
  /** Forgiven missed days used in the current week (0 or 1). */
  forgivenMissesThisWeek: number;
  /** Completed sessions in the current Monday-Sunday week. */
  completedThisWeek: number;
}

const ALL_DAYS: readonly DayOfWeek[] = [0, 1, 2, 3, 4, 5, 6];

/**
 * Walk backwards from `today` through scheduled days.
 * - If today is not yet completed, we do not penalize today (the user still has
 *   the rest of today to complete it); we start checking misses from yesterday.
 * - Within each Monday-Sunday week, 1 missed scheduled day is forgiven.
 * - A 2nd missed scheduled day in the same week terminates the streak.
 */
export function calculateForgivingStreak(options: StreakOptions): StreakResult {
  const completedSet = new Set(options.completedDates);
  const scheduledSet = new Set<DayOfWeek>(
    options.scheduledDays && options.scheduledDays.length > 0 ? options.scheduledDays : ALL_DAYS
  );

  const currentWeek = weekStartKey(options.today);
  let completedThisWeek = 0;
  for (const date of completedSet) {
    if (date <= options.today && weekStartKey(date) === currentWeek) {
      completedThisWeek += 1;
    }
  }

  if (completedSet.size === 0) {
    return { currentStreak: 0, forgivenMissesThisWeek: 0, completedThisWeek };
  }

  const earliestCompleted = [...completedSet].sort()[0]!;
  const floorDate =
    options.startDate && options.startDate < earliestCompleted
      ? options.startDate
      : earliestCompleted;

  const missesByWeek = new Map<string, number>();
  let currentStreak = 0;
  let cursor = options.today;

  // Guard against unbounded loops (max 10 years).
  for (let i = 0; i < 3660 && cursor >= floorDate; i++) {
    const dow = parseLocalDate(cursor).getDay() as DayOfWeek;
    const isScheduled = scheduledSet.has(dow);
    const isCompleted = completedSet.has(cursor);

    if (isCompleted) {
      currentStreak += 1;
    } else if (isScheduled) {
      // Today still in progress does not count as a miss yet.
      if (cursor !== options.today) {
        const wk = weekStartKey(cursor);
        const misses = (missesByWeek.get(wk) ?? 0) + 1;
        if (misses > 1) {
          break;
        }
        missesByWeek.set(wk, misses);
      }
    }

    cursor = addDays(cursor, -1);
  }

  return {
    currentStreak,
    forgivenMissesThisWeek: missesByWeek.get(currentWeek) ?? 0,
    completedThisWeek,
  };
}
