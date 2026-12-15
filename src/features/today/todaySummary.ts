/**
 * Turns today's counts and timeline into what the Today screen renders.
 * Pure and clock-free: the caller supplies the data and, where needed, the
 * current time. Habits, routine runs and check-ins arrive in phases 3-7; until
 * then the screen is fed `EMPTY_TODAY_INPUT` and shows zeros and empty states.
 */

export type TimelineKind = 'habit' | 'massage' | 'care' | 'treatment' | 'checkin' | 'photos';

export type TimelineItemInput = {
  id: string;
  /** Display name, already resolved (from the database or the user's own). */
  title: string;
  kind: TimelineKind;
  /** Minutes since local midnight, 0-1439. */
  minutesOfDay: number;
  done: boolean;
};

export type TodayInput = {
  routinesPlanned: number;
  routinesDone: number;
  massageMinutesPlanned: number;
  massageMinutesDone: number;
  checkInsPlanned: number;
  checkInsDone: number;
  timeline: readonly TimelineItemInput[];
};

export const EMPTY_TODAY_INPUT: TodayInput = {
  routinesPlanned: 0,
  routinesDone: 0,
  massageMinutesPlanned: 0,
  massageMinutesDone: 0,
  checkInsPlanned: 0,
  checkInsDone: 0,
  timeline: [],
};

export type Tally = {
  done: number;
  planned: number;
  /** done / planned, clamped to 0-1. Zero when nothing is planned. */
  fraction: number;
};

export type UpNextItem = {
  id: string;
  title: string;
  kind: TimelineKind;
  minutesOfDay: number;
};

export type TodaySummary = {
  /** True when nothing is planned and nothing is on the timeline. */
  isEmpty: boolean;
  routines: Tally & { percent: number };
  massageMinutes: Tally;
  checkIns: Tally;
  /** Not-yet-done timeline items, earliest first. */
  upNext: UpNextItem[];
  /** Timeline items already done today, earliest first. */
  doneToday: UpNextItem[];
};

function count(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

function tally(doneRaw: number, plannedRaw: number): Tally {
  const done = count(doneRaw);
  const planned = count(plannedRaw);
  const fraction = planned === 0 ? 0 : Math.min(1, done / planned);
  return { done, planned, fraction };
}

function clampMinutesOfDay(value: number): number {
  return Math.min(1439, count(value));
}

export function summarizeToday(input: TodayInput): TodaySummary {
  const routines = tally(input.routinesDone, input.routinesPlanned);
  const massageMinutes = tally(input.massageMinutesDone, input.massageMinutesPlanned);
  const checkIns = tally(input.checkInsDone, input.checkInsPlanned);

  const ordered = (done: boolean): UpNextItem[] =>
    input.timeline
      .filter((item) => item.done === done)
      .map(({ id, title, kind, minutesOfDay }) => ({
        id,
        title,
        kind,
        minutesOfDay: clampMinutesOfDay(minutesOfDay),
      }))
      .sort((a, b) => a.minutesOfDay - b.minutesOfDay || a.id.localeCompare(b.id));
  const upNext = ordered(false);
  const doneToday = ordered(true);

  const isEmpty =
    routines.planned === 0 &&
    massageMinutes.planned === 0 &&
    checkIns.planned === 0 &&
    routines.done === 0 &&
    massageMinutes.done === 0 &&
    checkIns.done === 0 &&
    input.timeline.length === 0;

  return {
    isEmpty,
    routines: { ...routines, percent: Math.round(routines.fraction * 100) },
    massageMinutes,
    checkIns,
    upNext,
    doneToday,
  };
}

export type GreetingPeriod = 'morning' | 'afternoon' | 'evening';

/** Which greeting to show, from the device clock only. No name is collected. */
export function greetingPeriod(now: Date): GreetingPeriod {
  const hour = now.getHours();
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 18) return 'afternoon';
  return 'evening';
}

/** A Date on an arbitrary day at the given minutes since midnight, for time formatting. */
export function timeOfDay(minutesOfDay: number): Date {
  const minutes = clampMinutesOfDay(minutesOfDay);
  return new Date(2000, 0, 1, Math.floor(minutes / 60), minutes % 60);
}
