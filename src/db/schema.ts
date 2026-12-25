/**
 * Local database schema: the on-device source of truth.
 *
 * Conventions
 * - Every table has `id` (UUID text, generated in app code), `created_at`,
 *   `updated_at` and `deleted_at`. Timestamps are integer epoch milliseconds.
 *   Deletion is soft: set `deleted_at`, filter with `notDeleted()`.
 * - `local_date` columns hold the device-local calendar day as `YYYY-MM-DD`.
 * - Ids that point into the bundled content database (habit sources, routine
 *   ids, preset ids, view ids, question ids) are plain text, not foreign keys:
 *   the content lives outside SQLite and is versioned separately.
 * - Rating scales are enforced with CHECK constraints: 1-5 for sleep quality
 *   and stress, 0-3 for scalp symptoms.
 * - There is NO dose column anywhere, by product rule. Treatments and
 *   supplements hold a name and a schedule (when), never how much. Do not add
 *   one; `__tests__/db/schema.test.ts` fails the build if a column name looks
 *   like a dose.
 *
 * After changing this file run `npm run db:generate` and commit `drizzle/`.
 */
import { sql, type SQL } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
  type AnySQLiteColumn,
} from 'drizzle-orm/sqlite-core';

import { newId, now } from './helpers';

// ---------------------------------------------------------------------------
// Value lists (single source for TypeScript unions and CHECK constraints)
// ---------------------------------------------------------------------------

export const SEX_VALUES = ['female', 'male', 'prefer_not_to_say'] as const;
export const HABIT_SOURCE_KINDS = ['database', 'user'] as const;
export const HABIT_LOG_STATUSES = ['done', 'skipped'] as const;
export const ROUTINE_KINDS = ['massage', 'care', 'custom'] as const;
export const ROUTINE_RUN_STATUSES = ['in_progress', 'completed', 'abandoned', 'skipped'] as const;
export const PATCH_CHECK_RESULTS = ['no_reaction', 'reaction'] as const;
export const PATCH_TEST_OUTCOMES = ['pending', 'passed', 'reaction', 'abandoned'] as const;
export const SHEDDING_VS_USUAL_VALUES = ['less', 'same', 'more'] as const;
export const SHEDDING_OR_BREAKAGE_VALUES = ['shedding', 'breakage', 'not_sure'] as const;
export const LIFE_EVENT_TYPES = ['illness', 'major_stressor', 'diet_change', 'new_medicine'] as const;
export const HEALTH_PROVIDERS = ['apple_healthkit', 'health_connect', 'google_health'] as const;
/** iOS (HealthKit) reports SDNN, Android (Health Connect) reports RMSSD. They are not comparable. */
export const HRV_METRIC_KINDS = ['sdnn', 'rmssd'] as const;
export const CONTENT_SOURCES = ['bundled', 'remote'] as const;

export type Sex = (typeof SEX_VALUES)[number];
export type HabitSourceKind = (typeof HABIT_SOURCE_KINDS)[number];
export type HabitLogStatus = (typeof HABIT_LOG_STATUSES)[number];
export type RoutineKind = (typeof ROUTINE_KINDS)[number];
export type RoutineRunStatus = (typeof ROUTINE_RUN_STATUSES)[number];
export type PatchCheckResult = (typeof PATCH_CHECK_RESULTS)[number];
export type PatchTestOutcome = (typeof PATCH_TEST_OUTCOMES)[number];
export type SheddingVsUsual = (typeof SHEDDING_VS_USUAL_VALUES)[number];
export type SheddingOrBreakage = (typeof SHEDDING_OR_BREAKAGE_VALUES)[number];
export type LifeEventType = (typeof LIFE_EVENT_TYPES)[number];
export type HealthProvider = (typeof HEALTH_PROVIDERS)[number];
export type HrvMetricKind = (typeof HRV_METRIC_KINDS)[number];
export type ContentSource = (typeof CONTENT_SOURCES)[number];

// ---------------------------------------------------------------------------
// JSON column shapes
// ---------------------------------------------------------------------------

/** Hair profile answers keyed by question id from the content database. */
export type HairProfileAnswers = Record<string, string | string[]>;

/** Day of week, 0 = Sunday ... 6 = Saturday (same as `Date#getDay`). */
export type DayOfWeek = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/**
 * When a treatment or supplement is due. Describes timing only, never how
 * much to take or apply. Times are local `HH:MM` strings.
 */
export type IntakeSchedule =
  | { kind: 'daily'; times: string[] }
  | { kind: 'weekdays'; days: DayOfWeek[]; times: string[] }
  | { kind: 'every_n_days'; intervalDays: number; times: string[] }
  | { kind: 'as_directed' };

// ---------------------------------------------------------------------------
// Shared column and constraint builders
// ---------------------------------------------------------------------------

const baseColumns = () => ({
  id: text('id').primaryKey().$defaultFn(newId),
  createdAt: integer('created_at').notNull().$defaultFn(now),
  updatedAt: integer('updated_at').notNull().$defaultFn(now).$onUpdateFn(now),
  /** Soft delete marker, epoch ms. NULL means the row is live. */
  deletedAt: integer('deleted_at'),
});

/** NULL passes a CHECK, so these also work on nullable columns. */
const between = (column: AnySQLiteColumn, min: number, max: number): SQL =>
  sql`${column} between ${sql.raw(String(min))} and ${sql.raw(String(max))}`;

const atLeast = (column: AnySQLiteColumn, min: number): SQL =>
  sql`${column} >= ${sql.raw(String(min))}`;

/** Values come from the constant lists above, never from user input. */
const oneOf = (column: AnySQLiteColumn, values: readonly string[]): SQL =>
  sql`${column} in (${sql.raw(values.map((value) => `'${value}'`).join(', '))})`;

const isLocalDateText = (column: AnySQLiteColumn): SQL =>
  sql`${column} glob '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'`;

const isTimeOfDayText = (column: AnySQLiteColumn): SQL =>
  sql`${column} glob '[0-2][0-9]:[0-5][0-9]'`;

const live = sql`deleted_at is null`;

// ---------------------------------------------------------------------------
// Profile
// ---------------------------------------------------------------------------

/** One live row per device. Health data: stays local. */
export const hairProfile = sqliteTable(
  'hair_profile',
  {
    ...baseColumns(),
    answers: text('answers', { mode: 'json' }).$type<HairProfileAnswers>().notNull(),
    /** Quick pick the user started from, if any. */
    quickPickId: text('quick_pick_id'),
    /** Decision 3: skippable. NULL = skipped. Finasteride is listed only for 'male'. */
    sex: text('sex', { enum: SEX_VALUES }),
    completedAt: integer('completed_at'),
  },
  (t) => [check('hair_profile_sex_valid', oneOf(t.sex, SEX_VALUES))]
);

// ---------------------------------------------------------------------------
// Habits
// ---------------------------------------------------------------------------

export const habit = sqliteTable(
  'habit',
  {
    ...baseColumns(),
    sourceKind: text('source_kind', { enum: HABIT_SOURCE_KINDS }).notNull(),
    /** Content collection the habit came from, e.g. `interventions`, `system_habits`. */
    sourceCollection: text('source_collection'),
    /** Id of the entry in the content database. Required when source_kind = 'database'. */
    sourceId: text('source_id'),
    /** Required for user-defined habits. Database habits take their name from content. */
    name: text('name'),
    timerSeconds: integer('timer_seconds'),
    archived: integer('archived', { mode: 'boolean' }).notNull().default(false),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [
    check('habit_source_kind_valid', oneOf(t.sourceKind, HABIT_SOURCE_KINDS)),
    check(
      'habit_source_complete',
      sql`(${t.sourceKind} = 'database' and ${t.sourceId} is not null) or (${t.sourceKind} = 'user' and ${t.name} is not null)`
    ),
    check('habit_timer_seconds_positive', atLeast(t.timerSeconds, 1)),
    index('habit_source_idx').on(t.sourceKind, t.sourceId),
  ]
);

export const habitSchedule = sqliteTable(
  'habit_schedule',
  {
    ...baseColumns(),
    habitId: text('habit_id')
      .notNull()
      .references(() => habit.id, { onDelete: 'cascade' }),
    /** JSON array of days, 0 = Sunday ... 6 = Saturday. */
    daysOfWeek: text('days_of_week', { mode: 'json' }).$type<DayOfWeek[]>().notNull(),
    /** Local `HH:MM`, or NULL for "any time today". */
    timeOfDay: text('time_of_day'),
    reminderEnabled: integer('reminder_enabled', { mode: 'boolean' }).notNull().default(false),
  },
  (t) => [
    check('habit_schedule_time_of_day_format', isTimeOfDayText(t.timeOfDay)),
    index('habit_schedule_habit_id_idx').on(t.habitId),
  ]
);

export const habitLog = sqliteTable(
  'habit_log',
  {
    ...baseColumns(),
    habitId: text('habit_id')
      .notNull()
      .references(() => habit.id, { onDelete: 'cascade' }),
    localDate: text('local_date').notNull(),
    status: text('status', { enum: HABIT_LOG_STATUSES }).notNull(),
    loggedAt: integer('logged_at').notNull(),
  },
  (t) => [
    check('habit_log_local_date_format', isLocalDateText(t.localDate)),
    check('habit_log_status_valid', oneOf(t.status, HABIT_LOG_STATUSES)),
    uniqueIndex('habit_log_habit_date_live_uq').on(t.habitId, t.localDate).where(live),
    index('habit_log_local_date_idx').on(t.localDate),
  ]
);

// ---------------------------------------------------------------------------
// Routines (massage, care, custom)
// ---------------------------------------------------------------------------

export const routineRun = sqliteTable(
  'routine_run',
  {
    ...baseColumns(),
    routineKind: text('routine_kind', { enum: ROUTINE_KINDS }).notNull(),
    /** Content id for massage and care routines, the user's routine id for custom ones. */
    routineId: text('routine_id').notNull(),
    /** A massage run launched inline from a care routine step points at the care run. */
    parentRunId: text('parent_run_id').references((): AnySQLiteColumn => routineRun.id, {
      onDelete: 'set null',
    }),
    localDate: text('local_date').notNull(),
    status: text('status', { enum: ROUTINE_RUN_STATUSES }).notNull().default('in_progress'),
    /** Region of the day for press-pinch-stretch massage routines. */
    regionId: text('region_id'),
    startedAt: integer('started_at').notNull(),
    completedAt: integer('completed_at'),
    /** 1-5. Used by `wind_down`, same rating as the breathing player. */
    stressBefore: integer('stress_before'),
    /** 1-5. */
    stressAfter: integer('stress_after'),
  },
  (t) => [
    check('routine_run_routine_kind_valid', oneOf(t.routineKind, ROUTINE_KINDS)),
    check('routine_run_status_valid', oneOf(t.status, ROUTINE_RUN_STATUSES)),
    check('routine_run_local_date_format', isLocalDateText(t.localDate)),
    check('routine_run_stress_before_range', between(t.stressBefore, 1, 5)),
    check('routine_run_stress_after_range', between(t.stressAfter, 1, 5)),
    index('routine_run_local_date_idx').on(t.localDate),
    index('routine_run_routine_idx').on(t.routineKind, t.routineId),
    index('routine_run_parent_run_id_idx').on(t.parentRunId),
  ]
);

export const routineStepLog = sqliteTable(
  'routine_step_log',
  {
    ...baseColumns(),
    runId: text('run_id')
      .notNull()
      .references(() => routineRun.id, { onDelete: 'cascade' }),
    /** Zero-based position of the step within the run. */
    stepIndex: integer('step_index').notNull(),
    /** Step id from content, when the step has one. */
    stepId: text('step_id'),
    startedAt: integer('started_at').notNull(),
    completedAt: integer('completed_at'),
    /** Timer length the step asked for, NULL for untimed steps. */
    plannedSeconds: integer('planned_seconds'),
    /** Time actually spent, excluding pauses. */
    elapsedSeconds: integer('elapsed_seconds'),
    skipped: integer('skipped', { mode: 'boolean' }).notNull().default(false),
  },
  (t) => [
    check('routine_step_log_step_index_min', atLeast(t.stepIndex, 0)),
    check('routine_step_log_planned_seconds_min', atLeast(t.plannedSeconds, 0)),
    check('routine_step_log_elapsed_seconds_min', atLeast(t.elapsedSeconds, 0)),
    index('routine_step_log_run_id_idx').on(t.runId, t.stepIndex),
  ]
);

// ---------------------------------------------------------------------------
// Treatments, side effects, patch tests, supplements
// ---------------------------------------------------------------------------

/** No dose field, by product rule: the user follows their label or doctor. */
export const treatment = sqliteTable(
  'treatment',
  {
    ...baseColumns(),
    /** Id from `treatment_presets` in the content database. */
    presetId: text('preset_id').notNull(),
    /** User-entered name for "other prescription" and generic presets. */
    name: text('name'),
    /** Product form picked in setup, e.g. solution or foam. */
    variant: text('variant'),
    /** Product strength option picked in setup (a label on the bottle, not a dose instruction). */
    strength: text('strength'),
    schedule: text('schedule', { mode: 'json' }).$type<IntakeSchedule>().notNull(),
    reminderEnabled: integer('reminder_enabled', { mode: 'boolean' }).notNull().default(true),
    /** When the user confirmed the preset's gate. NULL = no gate or not confirmed. */
    gateConfirmedAt: integer('gate_confirmed_at'),
    /** Local date the current course started; drives course counters and checkpoints. */
    courseStartDate: text('course_start_date'),
    paused: integer('paused', { mode: 'boolean' }).notNull().default(false),
    /** When the user stopped the treatment. Kept for the doctor export. */
    endedAt: integer('ended_at'),
    /** Answer to the week-4 flaking question (ketoconazole). NULL = not answered. */
    week4FlakingImproved: integer('week4_flaking_improved', { mode: 'boolean' }),
  },
  (t) => [
    check('treatment_course_start_date_format', isLocalDateText(t.courseStartDate)),
    index('treatment_preset_id_idx').on(t.presetId),
  ]
);

export const treatmentLog = sqliteTable(
  'treatment_log',
  {
    ...baseColumns(),
    treatmentId: text('treatment_id')
      .notNull()
      .references(() => treatment.id, { onDelete: 'cascade' }),
    takenAt: integer('taken_at').notNull(),
    localDate: text('local_date').notNull(),
  },
  (t) => [
    check('treatment_log_local_date_format', isLocalDateText(t.localDate)),
    index('treatment_log_treatment_date_idx').on(t.treatmentId, t.localDate),
    index('treatment_log_local_date_idx').on(t.localDate),
  ]
);

/** Free text plus date. The app records and never interprets. */
export const sideEffect = sqliteTable(
  'side_effect',
  {
    ...baseColumns(),
    note: text('note').notNull(),
    localDate: text('local_date').notNull(),
    treatmentId: text('treatment_id').references(() => treatment.id, { onDelete: 'set null' }),
  },
  (t) => [
    check('side_effect_local_date_format', isLocalDateText(t.localDate)),
    index('side_effect_local_date_idx').on(t.localDate),
    index('side_effect_treatment_id_idx').on(t.treatmentId),
  ]
);

export const patchTest = sqliteTable(
  'patch_test',
  {
    ...baseColumns(),
    /** Care routine the test unlocks, e.g. `rosemary_coconut_scalp`. */
    routineId: text('routine_id').notNull(),
    startedAt: integer('started_at').notNull(),
    check24hResult: text('check_24h_result', { enum: PATCH_CHECK_RESULTS }),
    check24hAt: integer('check_24h_at'),
    check48hResult: text('check_48h_result', { enum: PATCH_CHECK_RESULTS }),
    check48hAt: integer('check_48h_at'),
    /** 'reaction' blocks the routine. */
    outcome: text('outcome', { enum: PATCH_TEST_OUTCOMES }).notNull().default('pending'),
  },
  (t) => [
    check('patch_test_check_24h_result_valid', oneOf(t.check24hResult, PATCH_CHECK_RESULTS)),
    check('patch_test_check_48h_result_valid', oneOf(t.check48hResult, PATCH_CHECK_RESULTS)),
    check('patch_test_outcome_valid', oneOf(t.outcome, PATCH_TEST_OUTCOMES)),
    index('patch_test_routine_id_idx').on(t.routineId),
  ]
);

/** Name and schedule only, by product rule. */
export const supplement = sqliteTable('supplement', {
  ...baseColumns(),
  name: text('name').notNull(),
  schedule: text('schedule', { mode: 'json' }).$type<IntakeSchedule>().notNull(),
});

// ---------------------------------------------------------------------------
// Check-ins and events
// ---------------------------------------------------------------------------

export const checkinMorning = sqliteTable(
  'checkin_morning',
  {
    ...baseColumns(),
    localDate: text('local_date').notNull(),
    /** 1-5. */
    sleepQuality: integer('sleep_quality').notNull(),
    /** Prefill from a connected wearable; NULL when none. */
    wearableSleepMinutes: integer('wearable_sleep_minutes'),
  },
  (t) => [
    check('checkin_morning_local_date_format', isLocalDateText(t.localDate)),
    check('checkin_morning_sleep_quality_range', between(t.sleepQuality, 1, 5)),
    check('checkin_morning_wearable_sleep_minutes_min', atLeast(t.wearableSleepMinutes, 0)),
    uniqueIndex('checkin_morning_local_date_live_uq').on(t.localDate).where(live),
  ]
);

export const checkinEvening = sqliteTable(
  'checkin_evening',
  {
    ...baseColumns(),
    localDate: text('local_date').notNull(),
    /** 1-5. */
    stress: integer('stress').notNull(),
    /** JSON array of tag ids. */
    tags: text('tags', { mode: 'json' }).$type<string[]>().notNull().default([]),
  },
  (t) => [
    check('checkin_evening_local_date_format', isLocalDateText(t.localDate)),
    check('checkin_evening_stress_range', between(t.stress, 1, 5)),
    uniqueIndex('checkin_evening_local_date_live_uq').on(t.localDate).where(live),
  ]
);

/** Weekly. Symptom scales are 0-3. */
export const scalpCheckin = sqliteTable(
  'scalp_checkin',
  {
    ...baseColumns(),
    localDate: text('local_date').notNull(),
    itch: integer('itch').notNull(),
    flaking: integer('flaking').notNull(),
    oiliness: integer('oiliness').notNull(),
    tenderness: integer('tenderness').notNull(),
    sheddingVsUsual: text('shedding_vs_usual', { enum: SHEDDING_VS_USUAL_VALUES }).notNull(),
    /** What the user thinks it is. NULL = not answered. */
    sheddingOrBreakage: text('shedding_or_breakage', { enum: SHEDDING_OR_BREAKAGE_VALUES }),
  },
  (t) => [
    check('scalp_checkin_local_date_format', isLocalDateText(t.localDate)),
    check('scalp_checkin_itch_range', between(t.itch, 0, 3)),
    check('scalp_checkin_flaking_range', between(t.flaking, 0, 3)),
    check('scalp_checkin_oiliness_range', between(t.oiliness, 0, 3)),
    check('scalp_checkin_tenderness_range', between(t.tenderness, 0, 3)),
    check('scalp_checkin_shedding_vs_usual_valid', oneOf(t.sheddingVsUsual, SHEDDING_VS_USUAL_VALUES)),
    check(
      'scalp_checkin_shedding_or_breakage_valid',
      oneOf(t.sheddingOrBreakage, SHEDDING_OR_BREAKAGE_VALUES)
    ),
    index('scalp_checkin_local_date_idx').on(t.localDate),
  ]
);

/** Shown as markers on trend charts. */
export const lifeEvent = sqliteTable(
  'life_event',
  {
    ...baseColumns(),
    type: text('type', { enum: LIFE_EVENT_TYPES }).notNull(),
    localDate: text('local_date').notNull(),
    note: text('note'),
  },
  (t) => [
    check('life_event_type_valid', oneOf(t.type, LIFE_EVENT_TYPES)),
    check('life_event_local_date_format', isLocalDateText(t.localDate)),
    index('life_event_local_date_idx').on(t.localDate),
  ]
);

// ---------------------------------------------------------------------------
// Photos
// ---------------------------------------------------------------------------

export const photoSession = sqliteTable(
  'photo_session',
  {
    ...baseColumns(),
    localDate: text('local_date').notNull(),
    /** Private journal note. */
    journalNote: text('journal_note'),
  },
  (t) => [
    check('photo_session_local_date_format', isLocalDateText(t.localDate)),
    index('photo_session_local_date_idx').on(t.localDate),
  ]
);

/** The image itself is an encrypted file in private app storage; only its path is stored. */
export const photo = sqliteTable(
  'photo',
  {
    ...baseColumns(),
    sessionId: text('session_id')
      .notNull()
      .references(() => photoSession.id, { onDelete: 'cascade' }),
    /** One of `photo_protocol.views` in the content database. */
    viewId: text('view_id').notNull(),
    encryptedFilePath: text('encrypted_file_path').notNull(),
    capturedAt: integer('captured_at').notNull(),
  },
  (t) => [
    uniqueIndex('photo_session_view_live_uq').on(t.sessionId, t.viewId).where(live),
    index('photo_view_id_idx').on(t.viewId),
  ]
);

// ---------------------------------------------------------------------------
// Stress tools
// ---------------------------------------------------------------------------

export const breathingSession = sqliteTable(
  'breathing_session',
  {
    ...baseColumns(),
    localDate: text('local_date').notNull(),
    /** Content preset id; NULL for custom timings (decision 4: custom only for now). */
    presetId: text('preset_id'),
    inhaleSeconds: integer('inhale_seconds').notNull(),
    holdSeconds: integer('hold_seconds').notNull().default(0),
    exhaleSeconds: integer('exhale_seconds').notNull(),
    /** Length the user chose: 2-10 minutes, i.e. 120-600. */
    plannedDurationSeconds: integer('planned_duration_seconds').notNull(),
    /** Time actually completed; NULL while in progress. */
    durationSeconds: integer('duration_seconds'),
    startedAt: integer('started_at').notNull(),
    completedAt: integer('completed_at'),
    /** 1-5. */
    stressBefore: integer('stress_before'),
    /** 1-5. */
    stressAfter: integer('stress_after'),
  },
  (t) => [
    check('breathing_session_local_date_format', isLocalDateText(t.localDate)),
    check('breathing_session_inhale_seconds_min', atLeast(t.inhaleSeconds, 1)),
    check('breathing_session_hold_seconds_min', atLeast(t.holdSeconds, 0)),
    check('breathing_session_exhale_seconds_min', atLeast(t.exhaleSeconds, 1)),
    check('breathing_session_planned_duration_range', between(t.plannedDurationSeconds, 120, 600)),
    check('breathing_session_duration_seconds_min', atLeast(t.durationSeconds, 0)),
    check('breathing_session_stress_before_range', between(t.stressBefore, 1, 5)),
    check('breathing_session_stress_after_range', between(t.stressAfter, 1, 5)),
    index('breathing_session_local_date_idx').on(t.localDate),
  ]
);

// ---------------------------------------------------------------------------
// Wearable data (daily summaries only)
// ---------------------------------------------------------------------------

export const healthDailySummary = sqliteTable(
  'health_daily_summary',
  {
    ...baseColumns(),
    provider: text('provider', { enum: HEALTH_PROVIDERS }).notNull(),
    localDate: text('local_date').notNull(),
    sleepMinutes: integer('sleep_minutes'),
    sleepDeepMinutes: integer('sleep_deep_minutes'),
    sleepRemMinutes: integer('sleep_rem_minutes'),
    sleepLightMinutes: integer('sleep_light_minutes'),
    sleepAwakeMinutes: integer('sleep_awake_minutes'),
    /** Beats per minute. */
    restingHeartRate: integer('resting_heart_rate'),
    /** Milliseconds. Only meaningful together with `hrv_metric`. */
    hrvValue: real('hrv_value'),
    hrvMetric: text('hrv_metric', { enum: HRV_METRIC_KINDS }),
    steps: integer('steps'),
  },
  (t) => [
    check('health_daily_summary_provider_valid', oneOf(t.provider, HEALTH_PROVIDERS)),
    check('health_daily_summary_local_date_format', isLocalDateText(t.localDate)),
    check('health_daily_summary_hrv_metric_valid', oneOf(t.hrvMetric, HRV_METRIC_KINDS)),
    check(
      'health_daily_summary_hrv_pair',
      sql`(${t.hrvValue} is null) = (${t.hrvMetric} is null)`
    ),
    check('health_daily_summary_sleep_minutes_min', atLeast(t.sleepMinutes, 0)),
    check('health_daily_summary_steps_min', atLeast(t.steps, 0)),
    uniqueIndex('health_daily_summary_provider_date_live_uq')
      .on(t.provider, t.localDate)
      .where(live),
    index('health_daily_summary_local_date_idx').on(t.localDate),
  ]
);

// ---------------------------------------------------------------------------
// Compliance and content
// ---------------------------------------------------------------------------

/**
 * Philippine DPA: consent is recorded, separate per purpose and withdrawable.
 * Append-friendly: each decision is a new row and history is kept. The current
 * state of a purpose is its newest live row; withdrawing stamps `withdrawn_at`
 * on that row (or appends a `granted = false` row).
 */
export const consentRecord = sqliteTable(
  'consent_record',
  {
    ...baseColumns(),
    purpose: text('purpose').notNull(),
    granted: integer('granted', { mode: 'boolean' }).notNull(),
    /** Version of the policy text the user saw. */
    policyVersion: text('policy_version').notNull(),
    recordedAt: integer('recorded_at').notNull(),
    withdrawnAt: integer('withdrawn_at'),
  },
  (t) => [index('consent_record_purpose_recorded_at_idx').on(t.purpose, t.recordedAt)]
);

export const contentVersion = sqliteTable(
  'content_version',
  {
    ...baseColumns(),
    version: text('version').notNull(),
    source: text('source', { enum: CONTENT_SOURCES }).notNull(),
    appliedAt: integer('applied_at').notNull(),
  },
  (t) => [
    check('content_version_source_valid', oneOf(t.source, CONTENT_SOURCES)),
    index('content_version_applied_at_idx').on(t.appliedAt),
  ]
);

// ---------------------------------------------------------------------------
// Custom routines, supply/refill reminders & local preferences
// ---------------------------------------------------------------------------

export interface StoredCustomRoutineStep {
  label: string;
  seconds: number;
}

export const customRoutine = sqliteTable('custom_routine', {
  ...baseColumns(),
  name: text('name').notNull(),
  steps: text('steps', { mode: 'json' }).$type<StoredCustomRoutineStep[]>().notNull(),
});

/** Supply cadence reminder only (name and day interval — no dose or store links). */
export const refillReminder = sqliteTable(
  'refill_reminder',
  {
    ...baseColumns(),
    name: text('name').notNull(),
    cadenceDays: integer('cadence_days').notNull(),
    lastRestockedDate: text('last_restocked_date').notNull(),
    treatmentId: text('treatment_id').references(() => treatment.id, { onDelete: 'set null' }),
    reminderEnabled: integer('reminder_enabled', { mode: 'boolean' }).notNull().default(true),
  },
  (t) => [
    check('refill_reminder_cadence_days_positive', atLeast(t.cadenceDays, 1)),
    check('refill_reminder_last_restocked_date_format', isLocalDateText(t.lastRestockedDate)),
    index('refill_reminder_treatment_id_idx').on(t.treatmentId),
  ]
);

export const appPreference = sqliteTable(
  'app_preference',
  {
    ...baseColumns(),
    key: text('key').notNull(),
    value: text('value', { mode: 'json' }).$type<unknown>().notNull(),
  },
  (t) => [uniqueIndex('app_preference_key_live_uq').on(t.key).where(live)]
);

// ---------------------------------------------------------------------------
// Row types
// ---------------------------------------------------------------------------

export type HairProfile = typeof hairProfile.$inferSelect;
export type NewHairProfile = typeof hairProfile.$inferInsert;
export type Habit = typeof habit.$inferSelect;
export type NewHabit = typeof habit.$inferInsert;
export type HabitSchedule = typeof habitSchedule.$inferSelect;
export type NewHabitSchedule = typeof habitSchedule.$inferInsert;
export type HabitLog = typeof habitLog.$inferSelect;
export type NewHabitLog = typeof habitLog.$inferInsert;
export type RoutineRun = typeof routineRun.$inferSelect;
export type NewRoutineRun = typeof routineRun.$inferInsert;
export type RoutineStepLog = typeof routineStepLog.$inferSelect;
export type NewRoutineStepLog = typeof routineStepLog.$inferInsert;
export type Treatment = typeof treatment.$inferSelect;
export type NewTreatment = typeof treatment.$inferInsert;
export type TreatmentLog = typeof treatmentLog.$inferSelect;
export type NewTreatmentLog = typeof treatmentLog.$inferInsert;
export type SideEffect = typeof sideEffect.$inferSelect;
export type NewSideEffect = typeof sideEffect.$inferInsert;
export type PatchTest = typeof patchTest.$inferSelect;
export type NewPatchTest = typeof patchTest.$inferInsert;
export type Supplement = typeof supplement.$inferSelect;
export type NewSupplement = typeof supplement.$inferInsert;
export type CheckinMorning = typeof checkinMorning.$inferSelect;
export type NewCheckinMorning = typeof checkinMorning.$inferInsert;
export type CheckinEvening = typeof checkinEvening.$inferSelect;
export type NewCheckinEvening = typeof checkinEvening.$inferInsert;
export type ScalpCheckin = typeof scalpCheckin.$inferSelect;
export type NewScalpCheckin = typeof scalpCheckin.$inferInsert;
export type LifeEvent = typeof lifeEvent.$inferSelect;
export type NewLifeEvent = typeof lifeEvent.$inferInsert;
export type PhotoSession = typeof photoSession.$inferSelect;
export type NewPhotoSession = typeof photoSession.$inferInsert;
export type Photo = typeof photo.$inferSelect;
export type NewPhoto = typeof photo.$inferInsert;
export type BreathingSession = typeof breathingSession.$inferSelect;
export type NewBreathingSession = typeof breathingSession.$inferInsert;
export type HealthDailySummary = typeof healthDailySummary.$inferSelect;
export type NewHealthDailySummary = typeof healthDailySummary.$inferInsert;
export type ConsentRecord = typeof consentRecord.$inferSelect;
export type NewConsentRecord = typeof consentRecord.$inferInsert;
export type ContentVersion = typeof contentVersion.$inferSelect;
export type NewContentVersion = typeof contentVersion.$inferInsert;
export type CustomRoutineRow = typeof customRoutine.$inferSelect;
export type NewCustomRoutineRow = typeof customRoutine.$inferInsert;
export type RefillReminderRow = typeof refillReminder.$inferSelect;
export type NewRefillReminderRow = typeof refillReminder.$inferInsert;
export type AppPreferenceRow = typeof appPreference.$inferSelect;
export type NewAppPreferenceRow = typeof appPreference.$inferInsert;
