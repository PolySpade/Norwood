/**
 * Monthly review & personal observations engine (master prompt 6.3).
 *
 * Strict rules:
 * - Personal patterns require AT LEAST 4 weeks (28 days) of data.
 * - Every observation includes its sample size (`n`).
 * - Phrased strictly as descriptive observations — NEVER states or implies
 *   that any pattern explains, causes, or predicts the user's hair loss.
 * - Life events are attached as markers on every trend timeline.
 */
import type { LifeEventType } from '@/db/schema';
import { addDays, parseLocalDate } from '@/features/habits/streaks';

export const MIN_OBSERVATION_DAYS = 28;
export const MONTHLY_WINDOW_DAYS = 30;

export interface AdherenceEntry {
  id: string;
  name: string;
  kind: 'habit' | 'treatment';
  completedDays: number;
  scheduledDays: number;
  /** 0-100 rounded integer. */
  percent: number;
}

export interface TrendPoint {
  localDate: string;
  sleepQuality: number | null;
  stress: number | null;
  scalpTotal: number | null;
  wearableSleepMinutes: number | null;
  restingHeartRate: number | null;
  events: { id: string; type: LifeEventType; note: string | null }[];
}

export interface PersonalObservation {
  id: string;
  /** Sample size in days. */
  sampleSize: number;
  /** Numeric metrics for i18n formatting (never causal or predictive). */
  groupAValue: number;
  groupACount: number;
  groupBValue: number;
  groupBCount: number;
  kind: 'breathing_vs_stress' | 'sleep_vs_stress';
}

export interface MonthlyReviewInput {
  today: string;
  habits: readonly { id: string; name: string; scheduledDaysPerWeek: number }[];
  habitLogs: readonly { habitId: string; localDate: string; status: 'done' | 'skipped' }[];
  treatments: readonly {
    id: string;
    name: string;
    scheduledDaysPerWeek: number;
    /** Scheduled times per day; a day counts in full only when each is logged. */
    timesPerDay?: number;
  }[];
  treatmentLogs: readonly { treatmentId: string; localDate: string }[];
  morningCheckins: readonly { localDate: string; sleepQuality: number }[];
  eveningCheckins: readonly { localDate: string; stress: number }[];
  scalpCheckins: readonly {
    localDate: string;
    itch: number;
    flaking: number;
    oiliness: number;
    tenderness: number;
  }[];
  breathingSessions: readonly { localDate: string; completedAt: number | null }[];
  healthSummaries: readonly {
    localDate: string;
    sleepMinutes: number | null;
    restingHeartRate: number | null;
  }[];
  lifeEvents: readonly { id: string; type: LifeEventType; localDate: string; note: string | null }[];
  photoSessionCount: number;
}

export interface MonthlyReviewResult {
  windowStart: string;
  windowEnd: string;
  adherence: AdherenceEntry[];
  trends: TrendPoint[];
  /** Distinct days with any check-in or log in the dataset. */
  totalTrackedDays: number;
  hasEnoughDataForObservations: boolean;
  observations: PersonalObservation[];
  photoSessionCount: number;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function avg(nums: readonly number[]): number {
  if (nums.length === 0) return 0;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

export function buildMonthlyReview(input: MonthlyReviewInput): MonthlyReviewResult {
  const windowEnd = input.today;
  const windowStart = addDays(windowEnd, -(MONTHLY_WINDOW_DAYS - 1));

  // 1. Adherence per habit & treatment over the 30-day window
  const adherence: AdherenceEntry[] = [];

  for (const h of input.habits) {
    const doneDates = new Set(
      input.habitLogs
        .filter(
          (l) =>
            l.habitId === h.id &&
            l.status === 'done' &&
            l.localDate >= windowStart &&
            l.localDate <= windowEnd
        )
        .map((l) => l.localDate)
    );
    const expected = Math.max(1, Math.round((h.scheduledDaysPerWeek / 7) * MONTHLY_WINDOW_DAYS));
    adherence.push({
      id: h.id,
      name: h.name,
      kind: 'habit',
      completedDays: doneDates.size,
      scheduledDays: expected,
      percent: Math.min(100, Math.round((doneDates.size / expected) * 100)),
    });
  }

  for (const t of input.treatments) {
    const logsByDate = new Map<string, number>();
    for (const l of input.treatmentLogs) {
      if (l.treatmentId !== t.id || l.localDate < windowStart || l.localDate > windowEnd) continue;
      logsByDate.set(l.localDate, (logsByDate.get(l.localDate) ?? 0) + 1);
    }
    const timesPerDay = Math.max(1, t.timesPerDay ?? 1);
    const logged = [...logsByDate.values()].reduce((sum, n) => sum + Math.min(n, timesPerDay), 0);
    const expected = Math.max(1, Math.round((t.scheduledDaysPerWeek / 7) * MONTHLY_WINDOW_DAYS));
    adherence.push({
      id: t.id,
      name: t.name,
      kind: 'treatment',
      completedDays: logsByDate.size,
      scheduledDays: expected,
      percent: Math.min(100, Math.round((logged / (expected * timesPerDay)) * 100)),
    });
  }

  // 2. Daily trend points with life-event markers
  const morningByDate = new Map(input.morningCheckins.map((m) => [m.localDate, m.sleepQuality]));
  const eveningByDate = new Map(input.eveningCheckins.map((e) => [e.localDate, e.stress]));
  const scalpByDate = new Map(
    input.scalpCheckins.map((s) => [s.localDate, s.itch + s.flaking + s.oiliness + s.tenderness])
  );
  const healthByDate = new Map(input.healthSummaries.map((h) => [h.localDate, h]));
  const eventsByDate = new Map<string, { id: string; type: LifeEventType; note: string | null }[]>();
  for (const ev of input.lifeEvents) {
    const list = eventsByDate.get(ev.localDate) ?? [];
    list.push({ id: ev.id, type: ev.type, note: ev.note });
    eventsByDate.set(ev.localDate, list);
  }

  const trends: TrendPoint[] = [];
  for (let i = 0; i < MONTHLY_WINDOW_DAYS; i++) {
    const date = addDays(windowStart, i);
    const health = healthByDate.get(date);
    trends.push({
      localDate: date,
      sleepQuality: morningByDate.get(date) ?? null,
      stress: eveningByDate.get(date) ?? null,
      scalpTotal: scalpByDate.get(date) ?? null,
      wearableSleepMinutes: health?.sleepMinutes ?? null,
      restingHeartRate: health?.restingHeartRate ?? null,
      events: eventsByDate.get(date) ?? [],
    });
  }

  // 3. Personal observations (strictly >= 28 distinct days span & >= 28 logged days)
  const allDates = new Set<string>([
    ...input.morningCheckins.map((m) => m.localDate),
    ...input.eveningCheckins.map((e) => e.localDate),
    ...input.habitLogs.map((l) => l.localDate),
  ]);
  const sortedDates = [...allDates].sort();
  const spanDays =
    sortedDates.length >= 2
      ? Math.floor(
          (parseLocalDate(sortedDates[sortedDates.length - 1]!).getTime() -
            parseLocalDate(sortedDates[0]!).getTime()) /
            (24 * 60 * 60 * 1000)
        ) + 1
      : sortedDates.length;

  const totalTrackedDays = allDates.size;
  const hasEnoughDataForObservations =
    totalTrackedDays >= MIN_OBSERVATION_DAYS && spanDays >= MIN_OBSERVATION_DAYS;

  const observations: PersonalObservation[] = [];

  if (hasEnoughDataForObservations) {
    // Observation 1: Evening stress on days with vs without a completed breathing session
    const breathingDates = new Set(
      input.breathingSessions.filter((b) => b.completedAt !== null).map((b) => b.localDate)
    );
    const stressWithBreathing: number[] = [];
    const stressWithoutBreathing: number[] = [];
    for (const e of input.eveningCheckins) {
      if (breathingDates.has(e.localDate)) stressWithBreathing.push(e.stress);
      else stressWithoutBreathing.push(e.stress);
    }
    if (stressWithBreathing.length >= 5 && stressWithoutBreathing.length >= 5) {
      observations.push({
        id: 'breathing_vs_stress',
        kind: 'breathing_vs_stress',
        sampleSize: stressWithBreathing.length + stressWithoutBreathing.length,
        groupAValue: round1(avg(stressWithBreathing)),
        groupACount: stressWithBreathing.length,
        groupBValue: round1(avg(stressWithoutBreathing)),
        groupBCount: stressWithoutBreathing.length,
      });
    }

    // Observation 2: Evening stress on higher-sleep-rating days (4-5) vs lower (1-3)
    const stressAfterGoodSleep: number[] = [];
    const stressAfterLowerSleep: number[] = [];
    for (const e of input.eveningCheckins) {
      const sleep = morningByDate.get(e.localDate);
      if (sleep === undefined) continue;
      if (sleep >= 4) stressAfterGoodSleep.push(e.stress);
      else stressAfterLowerSleep.push(e.stress);
    }
    if (stressAfterGoodSleep.length >= 5 && stressAfterLowerSleep.length >= 5) {
      observations.push({
        id: 'sleep_vs_stress',
        kind: 'sleep_vs_stress',
        sampleSize: stressAfterGoodSleep.length + stressAfterLowerSleep.length,
        groupAValue: round1(avg(stressAfterGoodSleep)),
        groupACount: stressAfterGoodSleep.length,
        groupBValue: round1(avg(stressAfterLowerSleep)),
        groupBCount: stressAfterLowerSleep.length,
      });
    }
  }

  return {
    windowStart,
    windowEnd,
    adherence,
    trends,
    totalTrackedDays,
    hasEnoughDataForObservations,
    observations,
    photoSessionCount: input.photoSessionCount,
  };
}
