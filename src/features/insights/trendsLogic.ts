/**
 * Long-range trends and the treatment timeline shown on Progress.
 *
 * Pure and descriptive: it places what the user logged on a shared time axis.
 * It never compares before and after, scores a treatment or predicts anything.
 */
import type { IntakeSchedule, LifeEventType, SheddingVsUsual } from '@/db/schema';
import { addDays, formatLocalDate, parseLocalDate } from '@/features/habits/streaks';

export const TREND_RANGES = [30, 90, 180, 365] as const;
export type TrendRange = (typeof TREND_RANGES)[number];

export const TREND_METRICS = ['shedding', 'scalp', 'stress', 'sleep', 'treatments'] as const;
export type TrendMetric = (typeof TREND_METRICS)[number];

/** Axis ends per metric. Shedding is less / same / more, stored as -1 / 0 / 1. */
export const METRIC_SCALE: Record<TrendMetric, { min: number; max: number }> = {
  shedding: { min: -1, max: 1 },
  scalp: { min: 0, max: 12 },
  stress: { min: 1, max: 5 },
  sleep: { min: 1, max: 5 },
  treatments: { min: 0, max: 100 },
};

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK = 7;
/** Points further apart than this are not joined, so gaps in logging stay visible. */
const MAX_JOIN_DAYS = 14;
const SHEDDING_VALUE: Record<SheddingVsUsual, number> = { less: -1, same: 0, more: 1 };

export interface TrendsInput {
  today: string;
  range: TrendRange;
  metric: TrendMetric;
  morningCheckins: readonly { localDate: string; sleepQuality: number }[];
  eveningCheckins: readonly { localDate: string; stress: number }[];
  scalpCheckins: readonly {
    localDate: string;
    itch: number;
    flaking: number;
    oiliness: number;
    tenderness: number;
    sheddingVsUsual: SheddingVsUsual;
  }[];
  treatments: readonly {
    id: string;
    name: string;
    schedule: IntakeSchedule;
    courseStartDate: string | null;
    createdAt: number;
    paused: boolean;
    endedAt: number | null;
  }[];
  treatmentLogs: readonly { treatmentId: string; localDate: string }[];
  lifeEvents: readonly { id: string; type: LifeEventType; localDate: string }[];
}

export interface TrendDot {
  /** Position in the window, 0 (start) to 1 (today). */
  x: number;
  /** Position on the metric scale, 0 (lowest) to 1 (highest). */
  y: number;
}

export interface TreatmentSpan {
  id: string;
  name: string;
  startDate: string;
  /** Null while the treatment is still being tracked. */
  endDate: string | null;
  x1: number;
  x2: number;
}

export interface TrendsResult {
  startDate: string;
  /** Runs of dots to join with a line. */
  segments: TrendDot[][];
  /** Check-ins (or treatment logs) behind the chart. */
  entryCount: number;
  spans: TreatmentSpan[];
  events: { id: string; type: LifeEventType; localDate: string; x: number }[];
}

function dayNumber(localDate: string): number {
  return Math.round(parseLocalDate(localDate).getTime() / DAY_MS);
}

/** Scheduled times per week, or null when a weekly share would mislead. */
function timesPerWeek(schedule: IntakeSchedule): number | null {
  switch (schedule.kind) {
    case 'daily':
      return WEEK * Math.max(1, schedule.times.length);
    case 'weekdays':
      return schedule.days.length * Math.max(1, schedule.times.length);
    case 'every_n_days':
      return schedule.intervalDays <= WEEK
        ? (WEEK / Math.max(1, schedule.intervalDays)) * Math.max(1, schedule.times.length)
        : null;
    default:
      return null;
  }
}

export function buildTrends(input: TrendsInput): TrendsResult {
  const { range, metric } = input;
  const end = dayNumber(input.today);
  const start = end - (range - 1);
  const xOf = (day: number) => Math.max(0, Math.min(1, (day - start) / (range - 1)));
  const inWindow = (day: number) => day >= start && day <= end;

  const spans = input.treatments
    .map((tr) => {
      const startDate = tr.courseStartDate ?? formatLocalDate(new Date(tr.createdAt));
      const endDate = tr.endedAt === null ? null : formatLocalDate(new Date(tr.endedAt));
      return {
        treatment: tr,
        startDate,
        endDate,
        from: dayNumber(startDate),
        to: endDate === null ? end : dayNumber(endDate),
      };
    })
    .filter((span) => span.from <= end && span.to >= start && span.to >= span.from)
    .sort((a, b) => a.from - b.from);

  const points: { day: number; value: number }[] = [];
  let entryCount = 0;

  if (metric === 'treatments') {
    const counted = spans.flatMap((span) => {
      const perWeek = span.treatment.paused ? null : timesPerWeek(span.treatment.schedule);
      return perWeek ? [{ ...span, perWeek }] : [];
    });
    const logDays = input.treatmentLogs
      .map((log) => ({ id: log.treatmentId, day: dayNumber(log.localDate) }))
      .filter((log) => inWindow(log.day));

    // Whole weeks counted back from today, so no week is cut short by the window.
    for (let to = end; to - WEEK + 1 >= start; to -= WEEK) {
      const from = to - WEEK + 1;
      let expected = 0;
      let logged = 0;
      for (const span of counted) {
        const activeDays = Math.min(to, span.to) - Math.max(from, span.from) + 1;
        if (activeDays <= 0) continue;
        const due = (span.perWeek * activeDays) / WEEK;
        const taken = logDays.filter(
          (log) => log.id === span.treatment.id && log.day >= from && log.day <= to
        ).length;
        expected += due;
        // Extra logs of one treatment must not hide missed ones of another.
        logged += Math.min(taken, due);
        entryCount += taken;
      }
      if (expected > 0) points.push({ day: to - 3, value: (logged / expected) * 100 });
    }
    points.reverse();
  } else {
    const entries: { day: number; value: number }[] =
      metric === 'sleep'
        ? input.morningCheckins.map((c) => ({ day: dayNumber(c.localDate), value: c.sleepQuality }))
        : metric === 'stress'
          ? input.eveningCheckins.map((c) => ({ day: dayNumber(c.localDate), value: c.stress }))
          : input.scalpCheckins.map((c) => ({
              day: dayNumber(c.localDate),
              value:
                metric === 'shedding'
                  ? SHEDDING_VALUE[c.sheddingVsUsual]
                  : c.itch + c.flaking + c.oiliness + c.tenderness,
            }));
    const visible = entries.filter((e) => inWindow(e.day));
    entryCount = visible.length;

    // One dot per day for a month, weekly averages for longer ranges.
    const bucket = range === 30 ? 1 : WEEK;
    const groups = new Map<number, { day: number; value: number }[]>();
    for (const entry of visible) {
      const key = Math.floor((end - entry.day) / bucket);
      groups.set(key, [...(groups.get(key) ?? []), entry]);
    }
    const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
    for (const [, group] of [...groups].sort(([a], [b]) => b - a)) {
      points.push({
        day: mean(group.map((e) => e.day)),
        value: mean(group.map((e) => e.value)),
      });
    }
  }

  const { min, max } = METRIC_SCALE[metric];
  const segments: TrendDot[][] = [];
  points.forEach((point, i) => {
    const dot = { x: xOf(point.day), y: (point.value - min) / (max - min) };
    const previous = points[i - 1];
    if (previous && point.day - previous.day <= MAX_JOIN_DAYS) segments.at(-1)!.push(dot);
    else segments.push([dot]);
  });

  return {
    startDate: addDays(input.today, -(range - 1)),
    segments,
    entryCount,
    spans: spans.map((span) => ({
      id: span.treatment.id,
      name: span.treatment.name,
      startDate: span.startDate,
      endDate: span.endDate,
      x1: xOf(span.from),
      x2: xOf(span.to),
    })),
    events: input.lifeEvents
      .filter((event) => inWindow(dayNumber(event.localDate)))
      .map((event) => ({
        id: event.id,
        type: event.type,
        localDate: event.localDate,
        x: xOf(dayNumber(event.localDate)),
      }))
      .sort((a, b) => a.x - b.x),
  };
}
