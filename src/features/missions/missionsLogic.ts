/**
 * Missions, points and badges.
 *
 * Everything here is derived from logs the app already keeps, so nothing new is
 * stored: exporting or deleting data covers it automatically.
 *
 * Rules this follows (master prompt: tone, 5.2 massage tracking, 5.5 presets):
 * - Calm and factual. A mission is an invitation; nothing is lost, counted down
 *   or shamed when it is left undone, and points never go down.
 * - No hair-outcome claims. Points reward showing up, not a result.
 * - Medicines earn nothing. Taking, logging or adding a treatment never gives
 *   points or completes a mission, so the app never nudges anyone toward a dose.
 * - No hours target for massage: massage missions count sessions only.
 */
import {
  addDays,
  parseLocalDate,
  weekStartKey,
} from "@/features/habits/streaks";

export type MissionGroup = "daily" | "weekly" | "monthly" | "journey";

export type MissionId =
  | "daily_routines"
  | "daily_massage"
  | "daily_checkin"
  | "daily_breathing"
  | "weekly_massage"
  | "weekly_active_days"
  | "weekly_checkins"
  | "monthly_photos"
  | "journey_assessment"
  | "journey_first_habit"
  | "journey_first_massage"
  | "journey_first_breathing"
  | "journey_first_photos"
  | "journey_treatment_setup";

/** Where tapping a mission takes the user. */
export type MissionTarget =
  | "today"
  | "massage"
  | "calm"
  | "photos"
  | "assessment"
  | "add_habit"
  | "treatment_setup";

export interface Mission {
  id: MissionId;
  group: MissionGroup;
  progress: number;
  target: number;
  done: boolean;
  /** Points the activity behind this mission earns in total; 0 for setup steps. */
  points: number;
  action: MissionTarget;
}

export type BadgeId =
  | "first_massage"
  | "massage_10"
  | "massage_50"
  | "checkins_10"
  | "checkins_50"
  | "breathing_10"
  | "photos_first"
  | "photos_3"
  | "active_days_7"
  | "active_days_30"
  | "active_days_100"
  | "assessment_done";

export interface BadgeStatus {
  id: BadgeId;
  earned: boolean;
  progress: number;
  target: number;
}

export type LevelNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

export interface LevelStatus {
  /** 1-based, up to `MAX_LEVEL`. */
  level: LevelNumber;
  totalPoints: number;
  /** Points earned since the current level began. */
  pointsIntoLevel: number;
  /** Points between the current level and the next. */
  pointsForNextLevel: number;
  fraction: number;
}

export interface MissionsInput {
  /** `YYYY-MM-DD`. */
  today: string;
  habits: readonly {
    id: string;
    daysOfWeek: readonly number[];
    archived: boolean;
  }[];
  habitLogs: readonly { habitId: string; localDate: string; status: string }[];
  routineRuns: readonly {
    routineKind: string;
    localDate: string;
    status: string;
  }[];
  morningCheckins: readonly { localDate: string }[];
  eveningCheckins: readonly { localDate: string }[];
  breathingSessions: readonly {
    localDate: string;
    completedAt: number | null;
  }[];
  photoSessions: readonly { localDate: string }[];
  /** True once the hairline self-check has been saved. */
  assessmentSaved: boolean;
  /** Treatments picked in onboarding that have no reminder set up yet. */
  pendingTreatmentSetups: number;
}

export interface MissionsSummary {
  level: LevelStatus;
  daily: Mission[];
  weekly: Mission[];
  monthly: Mission[];
  journey: Mission[];
  badges: BadgeStatus[];
  /** Points earned today. */
  pointsToday: number;
  /** Days with at least one logged activity, all time. */
  activeDays: number;
}

/** Points per logged activity. Treatments are deliberately absent. */
export const POINTS = {
  habitDone: 10,
  massageSession: 20,
  careRoutine: 15,
  checkin: 5,
  breathingSession: 10,
  photoSession: 30,
  assessment: 40,
} as const;

export const WEEKLY_MASSAGE_TARGET = 3;
export const WEEKLY_ACTIVE_DAYS_TARGET = 5;
export const WEEKLY_CHECKIN_DAYS_TARGET = 4;
export const MAX_LEVEL = 10;

/** Total points needed to reach `level` (level 1 = 0, 2 = 100, 3 = 300, 4 = 600...). */
export function pointsToReachLevel(level: number): number {
  const n = Math.max(1, Math.floor(level));
  return 50 * n * (n - 1);
}

export function levelForPoints(totalPoints: number): LevelStatus {
  const points = Math.max(0, Math.floor(totalPoints));
  let reached = 1;
  while (reached < MAX_LEVEL && points >= pointsToReachLevel(reached + 1)) {
    reached += 1;
  }
  const level = reached as LevelNumber;
  const floor = pointsToReachLevel(level);
  if (level >= MAX_LEVEL) {
    return {
      level,
      totalPoints: points,
      pointsIntoLevel: points - floor,
      pointsForNextLevel: 0,
      fraction: 1,
    };
  }
  const span = pointsToReachLevel(level + 1) - floor;
  return {
    level,
    totalPoints: points,
    pointsIntoLevel: points - floor,
    pointsForNextLevel: span,
    fraction: (points - floor) / span,
  };
}

interface Activity {
  localDate: string;
  points: number;
  kind: "habit" | "massage" | "care" | "checkin" | "breathing" | "photos";
}

function collectActivities(input: MissionsInput): Activity[] {
  const out: Activity[] = [];
  // One habit counts once per day, however often it is toggled.
  const habitDays = new Set<string>();
  for (const log of input.habitLogs) {
    if (log.status !== "done") continue;
    const key = `${log.habitId}|${log.localDate}`;
    if (habitDays.has(key)) continue;
    habitDays.add(key);
    out.push({
      localDate: log.localDate,
      points: POINTS.habitDone,
      kind: "habit",
    });
  }
  for (const run of input.routineRuns) {
    if (run.status !== "completed") continue;
    if (run.routineKind === "massage") {
      out.push({
        localDate: run.localDate,
        points: POINTS.massageSession,
        kind: "massage",
      });
    } else {
      out.push({
        localDate: run.localDate,
        points: POINTS.careRoutine,
        kind: "care",
      });
    }
  }
  // One morning and one evening check-in count per day.
  for (const date of new Set(input.morningCheckins.map((c) => c.localDate))) {
    out.push({ localDate: date, points: POINTS.checkin, kind: "checkin" });
  }
  for (const date of new Set(input.eveningCheckins.map((c) => c.localDate))) {
    out.push({ localDate: date, points: POINTS.checkin, kind: "checkin" });
  }
  for (const session of input.breathingSessions) {
    if (session.completedAt === null) continue;
    out.push({
      localDate: session.localDate,
      points: POINTS.breathingSession,
      kind: "breathing",
    });
  }
  for (const date of new Set(input.photoSessions.map((p) => p.localDate))) {
    out.push({ localDate: date, points: POINTS.photoSession, kind: "photos" });
  }
  // Anything dated after today (clock changes) is ignored.
  return out.filter((a) => a.localDate <= input.today);
}

function mission(
  id: MissionId,
  group: MissionGroup,
  progress: number,
  target: number,
  points: number,
  action: MissionTarget,
): Mission {
  const capped = Math.min(Math.max(0, progress), target);
  return {
    id,
    group,
    progress: capped,
    target,
    done: capped >= target,
    points,
    action,
  };
}

function badge(id: BadgeId, progress: number, target: number): BadgeStatus {
  const capped = Math.min(Math.max(0, progress), target);
  return { id, earned: capped >= target, progress: capped, target };
}

export function buildMissions(input: MissionsInput): MissionsSummary {
  const { today } = input;
  const activities = collectActivities(input);
  const weekKey = weekStartKey(today);
  const monthKey = today.slice(0, 7);
  const inWeek = (date: string) => weekStartKey(date) === weekKey;

  const count = (kind: Activity["kind"], when?: (date: string) => boolean) =>
    activities.filter(
      (a) => a.kind === kind && (when ? when(a.localDate) : true),
    ).length;
  const days = (
    kind: Activity["kind"] | null,
    when?: (date: string) => boolean,
  ) =>
    new Set(
      activities
        .filter(
          (a) =>
            (kind ? a.kind === kind : true) &&
            (when ? when(a.localDate) : true),
        )
        .map((a) => a.localDate),
    ).size;
  const isToday = (date: string) => date === today;

  const totalPoints =
    activities.reduce((sum, a) => sum + a.points, 0) +
    (input.assessmentSaved ? POINTS.assessment : 0);
  const pointsToday = activities
    .filter((a) => a.localDate === today)
    .reduce((sum, a) => sum + a.points, 0);

  // ----------------------------------------------------------------- daily
  const dow = parseLocalDate(today).getDay();
  const plannedToday = input.habits.filter(
    (h) => !h.archived && h.daysOfWeek.includes(dow),
  );
  const plannedIds = new Set(plannedToday.map((h) => h.id));
  const doneTodayIds = new Set(
    input.habitLogs
      .filter(
        (l) =>
          l.localDate === today &&
          l.status === "done" &&
          plannedIds.has(l.habitId),
      )
      .map((l) => l.habitId),
  );

  const daily: Mission[] = [];
  if (plannedToday.length > 0) {
    daily.push(
      mission(
        "daily_routines",
        "daily",
        doneTodayIds.size,
        plannedToday.length,
        plannedToday.length * POINTS.habitDone,
        "today",
      ),
    );
  }
  daily.push(
    mission(
      "daily_massage",
      "daily",
      count("massage", isToday),
      1,
      POINTS.massageSession,
      "massage",
    ),
    mission(
      "daily_checkin",
      "daily",
      count("checkin", isToday),
      2,
      POINTS.checkin * 2,
      "calm",
    ),
    mission(
      "daily_breathing",
      "daily",
      count("breathing", isToday),
      1,
      POINTS.breathingSession,
      "calm",
    ),
  );

  // ---------------------------------------------------------------- weekly
  const weekly: Mission[] = [
    mission(
      "weekly_massage",
      "weekly",
      count("massage", inWeek),
      WEEKLY_MASSAGE_TARGET,
      WEEKLY_MASSAGE_TARGET * POINTS.massageSession,
      "massage",
    ),
    mission(
      "weekly_active_days",
      "weekly",
      days(null, inWeek),
      WEEKLY_ACTIVE_DAYS_TARGET,
      0,
      "today",
    ),
    mission(
      "weekly_checkins",
      "weekly",
      days("checkin", inWeek),
      WEEKLY_CHECKIN_DAYS_TARGET,
      0,
      "calm",
    ),
  ];

  // --------------------------------------------------------------- monthly
  const monthly: Mission[] = [
    mission(
      "monthly_photos",
      "monthly",
      count("photos", (date) => date.slice(0, 7) === monthKey),
      1,
      POINTS.photoSession,
      "photos",
    ),
  ];

  // --------------------------------------------------------------- journey
  const journey: Mission[] = [
    mission(
      "journey_assessment",
      "journey",
      input.assessmentSaved ? 1 : 0,
      1,
      POINTS.assessment,
      "assessment",
    ),
    mission(
      "journey_first_habit",
      "journey",
      input.habits.some((h) => !h.archived) ? 1 : 0,
      1,
      0,
      "add_habit",
    ),
    mission(
      "journey_first_massage",
      "journey",
      count("massage"),
      1,
      POINTS.massageSession,
      "massage",
    ),
    mission(
      "journey_first_breathing",
      "journey",
      count("breathing"),
      1,
      POINTS.breathingSession,
      "calm",
    ),
    mission(
      "journey_first_photos",
      "journey",
      count("photos"),
      1,
      POINTS.photoSession,
      "photos",
    ),
  ];
  if (input.pendingTreatmentSetups > 0) {
    // A setup step, not a reward: it only appears while picks are waiting.
    journey.push(
      mission("journey_treatment_setup", "journey", 0, 1, 0, "treatment_setup"),
    );
  }

  // ---------------------------------------------------------------- badges
  const activeDays = days(null);
  const badges: BadgeStatus[] = [
    badge("assessment_done", input.assessmentSaved ? 1 : 0, 1),
    badge("first_massage", count("massage"), 1),
    badge("massage_10", count("massage"), 10),
    badge("massage_50", count("massage"), 50),
    badge("checkins_10", count("checkin"), 10),
    badge("checkins_50", count("checkin"), 50),
    badge("breathing_10", count("breathing"), 10),
    badge("photos_first", count("photos"), 1),
    badge("photos_3", count("photos"), 3),
    badge("active_days_7", activeDays, 7),
    badge("active_days_30", activeDays, 30),
    badge("active_days_100", activeDays, 100),
  ];

  return {
    level: levelForPoints(totalPoints),
    daily,
    weekly,
    monthly,
    journey,
    badges,
    pointsToday,
    activeDays,
  };
}

/** Every mission in display order. */
export function allMissions(summary: MissionsSummary): Mission[] {
  return [
    ...summary.daily,
    ...summary.weekly,
    ...summary.monthly,
    ...summary.journey,
  ];
}

/**
 * The few missions worth showing on Today: unfinished daily ones first, then
 * unfinished journey steps, then this week's.
 */
export function pickFeaturedMissions(
  summary: MissionsSummary,
  limit = 3,
): Mission[] {
  const open = (list: Mission[]) => list.filter((m) => !m.done);
  const ordered = [
    ...open(summary.journey).slice(0, 1),
    ...open(summary.daily),
    ...open(summary.weekly),
    ...open(summary.monthly),
    ...open(summary.journey).slice(1),
  ];
  return ordered.slice(0, limit);
}

/** Ids of missions and badges that are complete, used to spot new completions. */
export function completedKeys(summary: MissionsSummary): string[] {
  return [
    ...allMissions(summary)
      .filter((m) => m.done)
      .map((m) => `mission:${m.id}`),
    ...summary.badges.filter((b) => b.earned).map((b) => `badge:${b.id}`),
  ];
}

/** The seven days of the current Monday-Sunday week with whether each had activity. */
export function weekActivityStrip(
  input: MissionsInput,
): {
  localDate: string;
  active: boolean;
  isToday: boolean;
  isFuture: boolean;
}[] {
  const activeDates = new Set(collectActivities(input).map((a) => a.localDate));
  const start = weekStartKey(input.today);
  return Array.from({ length: 7 }, (_, i) => {
    const localDate = addDays(start, i);
    return {
      localDate,
      active: activeDates.has(localDate),
      isToday: localDate === input.today,
      isFuture: localDate > input.today,
    };
  });
}
