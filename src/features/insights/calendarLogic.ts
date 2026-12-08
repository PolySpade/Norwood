/**
 * Calm monthly adherence calendar logic (master prompt 6.x).
 *
 * Pure calendar grid math — zero red "missed" indicators and no streak shaming.
 */

export interface CalendarDayCell {
  localDate: string;
  dayOfMonth: number;
  isToday: boolean;
  habitsDone: number;
  treatmentsDone: number;
  routinesDone: number;
  hasActivity: boolean;
  eventsCount: number;
  photosCount: number;
  eventLabels: string[];
}

export interface MonthGrid {
  year: number;
  monthIndex0: number;
  /** `YYYY-MM` label. */
  label: string;
  leadingBlankCount: number;
  days: CalendarDayCell[];
}

export interface BuildMonthGridInput {
  habitLogs: readonly { localDate: string; status: string }[];
  treatmentLogs: readonly { localDate: string }[];
  routineRuns: readonly { localDate: string; status: string }[];
  lifeEvents: readonly { localDate: string; type: string; note: string | null }[];
  photoSessions: readonly { localDate: string }[];
  today: string;
}

/** Shift `(year, monthIndex0)` by `delta` months without day-overflow bugs. */
export function shiftMonth(
  year: number,
  monthIndex0: number,
  delta: number
): { year: number; monthIndex0: number } {
  const totalMonths = year * 12 + monthIndex0 + delta;
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonthIndex0 = ((totalMonths % 12) + 12) % 12;
  return { year: nextYear, monthIndex0: nextMonthIndex0 };
}

function incrementCount(map: Map<string, number>, key: string): void {
  map.set(key, (map.get(key) ?? 0) + 1);
}

/** Build a Sunday-start month grid with per-day activity, event, and photo counts. */
export function buildMonthGrid(
  year: number,
  monthIndex0: number,
  data: BuildMonthGridInput
): MonthGrid {
  const normalized = shiftMonth(year, monthIndex0, 0);
  const normYear = normalized.year;
  const normMonth0 = normalized.monthIndex0;

  const yearStr = String(normYear).padStart(4, '0');
  const monthStr = String(normMonth0 + 1).padStart(2, '0');
  const label = `${yearStr}-${monthStr}`;
  const monthPrefix = `${label}-`;

  // Use noon to avoid local DST midnight edge cases.
  const firstDayOfMonth = new Date(normYear, normMonth0, 1, 12, 0, 0, 0);
  const leadingBlankCount = firstDayOfMonth.getDay();
  const daysInMonth = new Date(normYear, normMonth0 + 1, 0, 12, 0, 0, 0).getDate();

  const habitsByDate = new Map<string, number>();
  for (const log of data.habitLogs) {
    if (log.status === 'done' && log.localDate.startsWith(monthPrefix)) {
      incrementCount(habitsByDate, log.localDate);
    }
  }

  const treatmentsByDate = new Map<string, number>();
  for (const log of data.treatmentLogs) {
    if (log.localDate.startsWith(monthPrefix)) {
      incrementCount(treatmentsByDate, log.localDate);
    }
  }

  const routinesByDate = new Map<string, number>();
  for (const run of data.routineRuns) {
    if (run.status === 'completed' && run.localDate.startsWith(monthPrefix)) {
      incrementCount(routinesByDate, run.localDate);
    }
  }

  const eventsByDate = new Map<string, string[]>();
  for (const ev of data.lifeEvents) {
    if (!ev.localDate.startsWith(monthPrefix)) continue;
    const list = eventsByDate.get(ev.localDate) ?? [];
    const trimmedNote = ev.note?.trim();
    list.push(trimmedNote ? `${ev.type}: ${trimmedNote}` : ev.type);
    eventsByDate.set(ev.localDate, list);
  }

  const photosByDate = new Map<string, number>();
  for (const session of data.photoSessions) {
    if (session.localDate.startsWith(monthPrefix)) {
      incrementCount(photosByDate, session.localDate);
    }
  }

  const days: CalendarDayCell[] = [];
  for (let dayOfMonth = 1; dayOfMonth <= daysInMonth; dayOfMonth++) {
    const localDate = `${monthPrefix}${String(dayOfMonth).padStart(2, '0')}`;
    const habitsDone = habitsByDate.get(localDate) ?? 0;
    const treatmentsDone = treatmentsByDate.get(localDate) ?? 0;
    const routinesDone = routinesByDate.get(localDate) ?? 0;
    const eventLabels = eventsByDate.get(localDate) ?? [];
    const photosCount = photosByDate.get(localDate) ?? 0;

    days.push({
      localDate,
      dayOfMonth,
      isToday: localDate === data.today,
      habitsDone,
      treatmentsDone,
      routinesDone,
      hasActivity: habitsDone > 0 || treatmentsDone > 0 || routinesDone > 0,
      eventsCount: eventLabels.length,
      photosCount,
      eventLabels,
    });
  }

  return {
    year: normYear,
    monthIndex0: normMonth0,
    label,
    leadingBlankCount,
    days,
  };
}
