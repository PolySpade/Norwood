/**
 * Local SQLite persistence bridge for `useAppStore`.
 *
 * Pure Drizzle SQLite (no React Native / Expo imports): works identically with
 * `expo-sqlite` on device (`src/db/client.ts`) and `better-sqlite3` in tests
 * (`src/db/test-utils.ts`).
 *
 * Maps directly to all 24 tables in `src/db/schema.ts` and respects every
 * CHECK constraint, unique live index, and soft-delete convention.
 */
import { and, asc, eq, isNull } from 'drizzle-orm';
import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';

import { getBundledContentVersion } from '@/content';
import { notDeleted, now, softDeleteValues } from '@/db/helpers';
import * as schema from '@/db/schema';
import { createCustomRoutineRecord } from '@/features/careRoutines/careLogic';
import type { WashDaySlotId } from '@/features/habits/catalog';
import type { NotificationSettings } from '@/features/habits/reminders';
import { readableTreatmentName } from '@/features/treatments/treatmentLogic';
import {
  initialAppSnapshot,
  useAppStore,
  type AppDataSnapshot,
  type ConsentPurpose,
  type HabitItem,
  type HabitLogEntry,
  type LanguagePreference,
  type OnboardingState,
  type RoutineRunEntry,
  type TreatmentItem,
} from './appStore';

export type SyncSqliteDb = BaseSQLiteDatabase<'sync', unknown, typeof schema>;

const CONSENT_PURPOSES_SET = new Set<string>([
  'local_health_data',
  'photo_storage',
  'wearable_sync',
  'analytics',
]);

function isConsentPurpose(value: string): value is ConsentPurpose {
  return CONSENT_PURPOSES_SET.has(value);
}

/** Record bundled or remote content version in `content_version` if not already latest. */
export function recordContentVersionInSqlite(
  db: SyncSqliteDb,
  version: string = getBundledContentVersion(),
  source: schema.ContentSource = 'bundled'
): void {
  const rows = db
    .select()
    .from(schema.contentVersion)
    .where(notDeleted(schema.contentVersion))
    .orderBy(asc(schema.contentVersion.appliedAt))
    .all();
  const latest = rows[rows.length - 1];
  if (latest && latest.version === version && latest.source === source) {
    return;
  }
  db.insert(schema.contentVersion)
    .values({ version, source, appliedAt: now() })
    .run();
}

/** Read every live row from local SQLite into an `AppDataSnapshot`. */
export function loadSnapshotFromSqlite(db: SyncSqliteDb): AppDataSnapshot {
  const base = initialAppSnapshot();

  // 1. Hair profile (latest live row)
  const profiles = db
    .select()
    .from(schema.hairProfile)
    .where(notDeleted(schema.hairProfile))
    .orderBy(asc(schema.hairProfile.updatedAt))
    .all();
  const latestProfile = profiles[profiles.length - 1];
  if (latestProfile) {
    base.hairProfile = {
      answers: latestProfile.answers,
      quickPickId: latestProfile.quickPickId,
      sex: latestProfile.sex,
      completedAt: latestProfile.completedAt,
    };
  }

  // 2. Consents (append-only history)
  const consentRows = db
    .select()
    .from(schema.consentRecord)
    .where(notDeleted(schema.consentRecord))
    .orderBy(asc(schema.consentRecord.recordedAt))
    .all();
  base.consents = consentRows
    .filter((r) => isConsentPurpose(r.purpose))
    .map((r) => ({
      id: r.id,
      purpose: r.purpose as ConsentPurpose,
      granted: r.granted,
      policyVersion: r.policyVersion,
      recordedAt: r.recordedAt,
      withdrawnAt: r.withdrawnAt,
    }));

  const hasLocalConsent = base.consents.some(
    (c) => c.purpose === 'local_health_data' && c.granted && c.withdrawnAt === null
  );
  if (latestProfile?.completedAt || hasLocalConsent) {
    base.onboarding = {
      ...base.onboarding,
      completed: Boolean(latestProfile?.completedAt),
      isAdult: true,
      notMedicalDeviceAck: true,
    };
  }

  // 3. Habits + schedules + logs
  const habitRows = db
    .select()
    .from(schema.habit)
    .where(notDeleted(schema.habit))
    .orderBy(asc(schema.habit.sortOrder), asc(schema.habit.createdAt))
    .all();
  const scheduleRows = db
    .select()
    .from(schema.habitSchedule)
    .where(notDeleted(schema.habitSchedule))
    .all();
  const scheduleByHabit = new Map(scheduleRows.map((s) => [s.habitId, s]));

  base.habits = habitRows.map((h): HabitItem => {
    const sched = scheduleByHabit.get(h.id);
    return {
      id: h.id,
      sourceKind: h.sourceKind,
      sourceCollection: h.sourceCollection,
      sourceId: h.sourceId,
      name: h.name ?? h.sourceId ?? 'Habit',
      daysOfWeek: sched?.daysOfWeek ?? [0, 1, 2, 3, 4, 5, 6],
      timeOfDay: sched?.timeOfDay ?? null,
      reminderEnabled: sched?.reminderEnabled ?? false,
      timerSeconds: h.timerSeconds,
      archived: h.archived,
      sortOrder: h.sortOrder,
      createdAt: h.createdAt,
    };
  });

  const habitLogRows = db
    .select()
    .from(schema.habitLog)
    .where(notDeleted(schema.habitLog))
    .orderBy(asc(schema.habitLog.loggedAt))
    .all();
  base.habitLogs = habitLogRows.map(
    (l): HabitLogEntry => ({
      id: l.id,
      habitId: l.habitId,
      localDate: l.localDate,
      status: l.status,
      count: l.status === 'done' ? 1 : 0,
      loggedAt: l.loggedAt,
    })
  );

  // 4. Routine runs
  const runRows = db
    .select()
    .from(schema.routineRun)
    .where(notDeleted(schema.routineRun))
    .orderBy(asc(schema.routineRun.startedAt))
    .all();
  base.routineRuns = runRows.map((r): RoutineRunEntry => {
    const durationSeconds =
      r.completedAt !== null ? Math.max(0, Math.round((r.completedAt - r.startedAt) / 1000)) : 0;
    return {
      id: r.id,
      routineKind: r.routineKind,
      routineId: r.routineId,
      localDate: r.localDate,
      status: r.status,
      regionId: r.regionId,
      durationSeconds,
      startedAt: r.startedAt,
      completedAt: r.completedAt,
      stressBefore: r.stressBefore,
      stressAfter: r.stressAfter,
    };
  });

  if (base.routineRuns.some((r) => r.routineKind === 'massage')) {
    base.onboarding.firstMassageAck = true;
  }

  // 5. Treatments + logs + side effects
  const treatmentRows = db
    .select()
    .from(schema.treatment)
    .where(notDeleted(schema.treatment))
    .orderBy(asc(schema.treatment.createdAt))
    .all();
  base.treatments = treatmentRows.map(
    (tr): TreatmentItem => ({
      id: tr.id,
      presetId: tr.presetId,
      name: readableTreatmentName(tr.name, tr.presetId),
      variant: tr.variant,
      strength: tr.strength === '1_otc' || tr.strength === '2_rx' ? tr.strength : null,
      schedule: tr.schedule,
      reminderEnabled: tr.reminderEnabled,
      gateConfirmedAt: tr.gateConfirmedAt,
      courseStartDate: tr.courseStartDate,
      paused: tr.paused,
      endedAt: tr.endedAt,
      week4FlakingImproved: tr.week4FlakingImproved,
      createdAt: tr.createdAt,
    })
  );

  const treatmentLogRows = db
    .select()
    .from(schema.treatmentLog)
    .where(notDeleted(schema.treatmentLog))
    .orderBy(asc(schema.treatmentLog.takenAt))
    .all();
  base.treatmentLogs = treatmentLogRows.map((l) => ({
    id: l.id,
    treatmentId: l.treatmentId,
    takenAt: l.takenAt,
    localDate: l.localDate,
  }));

  const sideEffectRows = db
    .select()
    .from(schema.sideEffect)
    .where(notDeleted(schema.sideEffect))
    .orderBy(asc(schema.sideEffect.createdAt))
    .all();
  base.sideEffects = sideEffectRows
    .map((se) => ({
      id: se.id,
      note: se.note,
      localDate: se.localDate,
      treatmentId: se.treatmentId,
      createdAt: se.createdAt,
    }))
    .reverse();

  // 6. Patch tests
  const patchRows = db
    .select()
    .from(schema.patchTest)
    .where(notDeleted(schema.patchTest))
    .orderBy(asc(schema.patchTest.startedAt))
    .all();
  base.patchTests = patchRows.map((pt) => ({
    id: pt.id,
    routineId: pt.routineId,
    startedAt: pt.startedAt,
    check24hResult: pt.check24hResult,
    check24hAt: pt.check24hAt,
    check48hResult: pt.check48hResult,
    check48hAt: pt.check48hAt,
    outcome: pt.outcome,
  }));

  // 7. Supplements (name & schedule only — no dose)
  const supplementRows = db
    .select()
    .from(schema.supplement)
    .where(notDeleted(schema.supplement))
    .orderBy(asc(schema.supplement.createdAt))
    .all();
  base.supplements = supplementRows.map((sup) => ({
    id: sup.id,
    name: sup.name,
    schedule: sup.schedule,
    createdAt: sup.createdAt,
  }));

  // 8. Check-ins & life events
  const morningRows = db
    .select()
    .from(schema.checkinMorning)
    .where(notDeleted(schema.checkinMorning))
    .orderBy(asc(schema.checkinMorning.localDate))
    .all();
  base.morningCheckins = morningRows.map((m) => ({
    id: m.id,
    localDate: m.localDate,
    sleepQuality: m.sleepQuality,
    wearableSleepMinutes: m.wearableSleepMinutes,
    createdAt: m.createdAt,
  }));

  const eveningRows = db
    .select()
    .from(schema.checkinEvening)
    .where(notDeleted(schema.checkinEvening))
    .orderBy(asc(schema.checkinEvening.localDate))
    .all();
  base.eveningCheckins = eveningRows.map((e) => ({
    id: e.id,
    localDate: e.localDate,
    stress: e.stress,
    tags: e.tags,
    createdAt: e.createdAt,
  }));

  const scalpRows = db
    .select()
    .from(schema.scalpCheckin)
    .where(notDeleted(schema.scalpCheckin))
    .orderBy(asc(schema.scalpCheckin.localDate))
    .all();
  base.scalpCheckins = scalpRows.map((s) => ({
    id: s.id,
    localDate: s.localDate,
    itch: s.itch,
    flaking: s.flaking,
    oiliness: s.oiliness,
    tenderness: s.tenderness,
    sheddingVsUsual: s.sheddingVsUsual,
    sheddingOrBreakage: s.sheddingOrBreakage,
  }));

  const eventRows = db
    .select()
    .from(schema.lifeEvent)
    .where(notDeleted(schema.lifeEvent))
    .orderBy(asc(schema.lifeEvent.createdAt))
    .all();
  base.lifeEvents = eventRows
    .map((ev) => ({
      id: ev.id,
      type: ev.type,
      localDate: ev.localDate,
      note: ev.note,
      createdAt: ev.createdAt,
    }))
    .reverse();

  // 9. Photos
  const sessionRows = db
    .select()
    .from(schema.photoSession)
    .where(notDeleted(schema.photoSession))
    .orderBy(asc(schema.photoSession.createdAt))
    .all();
  base.photoSessions = sessionRows
    .map((ps) => ({
      id: ps.id,
      localDate: ps.localDate,
      journalNote: ps.journalNote,
      createdAt: ps.createdAt,
    }))
    .reverse();

  const photoRows = db
    .select()
    .from(schema.photo)
    .where(notDeleted(schema.photo))
    .orderBy(asc(schema.photo.capturedAt))
    .all();
  base.photos = photoRows.map((p) => ({
    id: p.id,
    sessionId: p.sessionId,
    viewId: p.viewId,
    encryptedFilePath: p.encryptedFilePath,
    capturedAt: p.capturedAt,
  }));

  // 10. Breathing sessions
  const breathRows = db
    .select()
    .from(schema.breathingSession)
    .where(notDeleted(schema.breathingSession))
    .orderBy(asc(schema.breathingSession.startedAt))
    .all();
  base.breathingSessions = breathRows.map((b) => ({
    id: b.id,
    localDate: b.localDate,
    inhaleSeconds: b.inhaleSeconds,
    holdSeconds: b.holdSeconds,
    exhaleSeconds: b.exhaleSeconds,
    plannedDurationSeconds: b.plannedDurationSeconds,
    durationSeconds: b.durationSeconds ?? 0,
    startedAt: b.startedAt,
    completedAt: b.completedAt,
    stressBefore: b.stressBefore,
    stressAfter: b.stressAfter,
  }));

  // 11. Wearable daily summaries
  const healthRows = db
    .select()
    .from(schema.healthDailySummary)
    .where(notDeleted(schema.healthDailySummary))
    .orderBy(asc(schema.healthDailySummary.localDate))
    .all();
  base.healthSummaries = healthRows.map((h) => ({
    provider: h.provider,
    localDate: h.localDate,
    sleepMinutes: h.sleepMinutes,
    sleepDeepMinutes: h.sleepDeepMinutes,
    sleepRemMinutes: h.sleepRemMinutes,
    sleepLightMinutes: h.sleepLightMinutes,
    sleepAwakeMinutes: h.sleepAwakeMinutes,
    restingHeartRate: h.restingHeartRate,
    hrvValue: h.hrvValue,
    hrvMetric: h.hrvMetric,
    steps: h.steps,
  }));

  // 12. Custom routines
  const customRows = db
    .select()
    .from(schema.customRoutine)
    .where(notDeleted(schema.customRoutine))
    .orderBy(asc(schema.customRoutine.createdAt))
    .all();
  base.customRoutines = customRows
    .filter((c) => c.name.trim().length > 0 && c.steps.length > 0)
    .map((c) => createCustomRoutineRecord(c.id, c.name, c.steps, c.createdAt));

  // 13. Supply & refill reminders
  const refillRows = db
    .select()
    .from(schema.refillReminder)
    .where(notDeleted(schema.refillReminder))
    .orderBy(asc(schema.refillReminder.createdAt))
    .all();
  base.refillReminders = refillRows.map((r) => ({
    id: r.id,
    name: r.name,
    cadenceDays: r.cadenceDays,
    lastRestockedDate: r.lastRestockedDate,
    treatmentId: r.treatmentId,
    reminderEnabled: r.reminderEnabled,
    createdAt: r.createdAt,
  }));

  // 14. App preferences (onboarding flags, wash day, notifications, biometric lock, language, tier, provider)
  const prefRows = db
    .select()
    .from(schema.appPreference)
    .where(notDeleted(schema.appPreference))
    .all();
  for (const pref of prefRows) {
    switch (pref.key) {
      case 'onboarding':
        if (pref.value && typeof pref.value === 'object') {
          base.onboarding = { ...base.onboarding, ...(pref.value as Partial<OnboardingState>) };
        }
        break;
      case 'wash_day':
        if (pref.value && typeof pref.value === 'object') {
          const val = pref.value as { enabled?: boolean; order?: WashDaySlotId[] };
          if (typeof val.enabled === 'boolean') base.washDayEnabled = val.enabled;
          if (Array.isArray(val.order)) base.washDayOrder = val.order;
        }
        break;
      case 'notification_settings':
        if (pref.value && typeof pref.value === 'object') {
          base.notificationSettings = {
            ...base.notificationSettings,
            ...(pref.value as Partial<NotificationSettings>),
          };
        }
        break;
      case 'biometric_lock_enabled':
        if (typeof pref.value === 'boolean') base.biometricLockEnabled = pref.value;
        break;
      case 'language':
        if (pref.value === 'system' || pref.value === 'en' || pref.value === 'fil') {
          base.language = pref.value as LanguagePreference;
        }
        break;
      case 'subscription_tier':
        if (pref.value === 'free' || pref.value === 'paid') {
          base.subscriptionTier = pref.value;
        }
        break;
      case 'connected_health_provider':
        if (
          pref.value === null ||
          pref.value === 'apple_healthkit' ||
          pref.value === 'health_connect' ||
          pref.value === 'google_health'
        ) {
          base.connectedHealthProvider = pref.value;
        }
        break;
    }
  }

  return base;
}

/**
 * Reconciles the current `AppDataSnapshot` into the local SQLite database inside
 * a single transaction. Missing live rows are soft-deleted (`deleted_at` stamped),
 * preserving auditability and foreign-key integrity.
 */
export function persistSnapshotToSqlite(db: SyncSqliteDb, snapshot: AppDataSnapshot): void {
  const ts = now();

  db.transaction((tx) => {
    // 1. Hair profile
    const liveProfiles = tx
      .select()
      .from(schema.hairProfile)
      .where(notDeleted(schema.hairProfile))
      .all();
    const hasProfileData =
      Object.keys(snapshot.hairProfile.answers).length > 0 ||
      snapshot.hairProfile.quickPickId !== null ||
      snapshot.hairProfile.sex !== null ||
      snapshot.hairProfile.completedAt !== null;

    if (!hasProfileData) {
      if (liveProfiles.length > 0) {
        tx.update(schema.hairProfile)
          .set(softDeleteValues(ts))
          .where(isNull(schema.hairProfile.deletedAt))
          .run();
      }
    } else if (liveProfiles.length === 0) {
      tx.insert(schema.hairProfile)
        .values({
          answers: snapshot.hairProfile.answers,
          quickPickId: snapshot.hairProfile.quickPickId,
          sex: snapshot.hairProfile.sex,
          completedAt: snapshot.hairProfile.completedAt,
        })
        .run();
    } else {
      const target = liveProfiles[liveProfiles.length - 1]!;
      tx.update(schema.hairProfile)
        .set({
          answers: snapshot.hairProfile.answers,
          quickPickId: snapshot.hairProfile.quickPickId,
          sex: snapshot.hairProfile.sex,
          completedAt: snapshot.hairProfile.completedAt,
          updatedAt: ts,
        })
        .where(eq(schema.hairProfile.id, target.id))
        .run();
    }

    // 2. Consents
    const consentIds = new Set(snapshot.consents.map((c) => c.id));
    for (const existing of tx
      .select()
      .from(schema.consentRecord)
      .where(notDeleted(schema.consentRecord))
      .all()) {
      if (!consentIds.has(existing.id)) {
        tx.update(schema.consentRecord)
          .set(softDeleteValues(ts))
          .where(eq(schema.consentRecord.id, existing.id))
          .run();
      }
    }
    for (const c of snapshot.consents) {
      const existing = tx
        .select()
        .from(schema.consentRecord)
        .where(eq(schema.consentRecord.id, c.id))
        .get();
      if (!existing) {
        tx.insert(schema.consentRecord)
          .values({
            id: c.id,
            purpose: c.purpose,
            granted: c.granted,
            policyVersion: c.policyVersion,
            recordedAt: c.recordedAt,
            withdrawnAt: c.withdrawnAt,
          })
          .run();
      } else if (existing.withdrawnAt !== c.withdrawnAt || existing.granted !== c.granted) {
        tx.update(schema.consentRecord)
          .set({ granted: c.granted, withdrawnAt: c.withdrawnAt, updatedAt: ts })
          .where(eq(schema.consentRecord.id, c.id))
          .run();
      }
    }

    // 3. Habits & schedules
    const habitIds = new Set(snapshot.habits.map((h) => h.id));
    for (const existing of tx.select().from(schema.habit).where(notDeleted(schema.habit)).all()) {
      if (!habitIds.has(existing.id)) {
        tx.update(schema.habit)
          .set(softDeleteValues(ts))
          .where(eq(schema.habit.id, existing.id))
          .run();
        tx.update(schema.habitSchedule)
          .set(softDeleteValues(ts))
          .where(and(eq(schema.habitSchedule.habitId, existing.id), isNull(schema.habitSchedule.deletedAt)))
          .run();
      }
    }
    for (const h of snapshot.habits) {
      const existing = tx.select().from(schema.habit).where(eq(schema.habit.id, h.id)).get();
      const sourceKind = h.sourceKind === 'database' && h.sourceId ? 'database' : 'user';
      if (!existing) {
        tx.insert(schema.habit)
          .values({
            id: h.id,
            sourceKind,
            sourceCollection: h.sourceCollection,
            sourceId: sourceKind === 'database' ? h.sourceId : null,
            name: h.name,
            timerSeconds: h.timerSeconds && h.timerSeconds >= 1 ? h.timerSeconds : null,
            archived: h.archived,
            sortOrder: h.sortOrder,
          })
          .run();
        tx.insert(schema.habitSchedule)
          .values({
            habitId: h.id,
            daysOfWeek: h.daysOfWeek,
            timeOfDay: h.timeOfDay,
            reminderEnabled: h.reminderEnabled,
          })
          .run();
      } else {
        tx.update(schema.habit)
          .set({
            name: h.name,
            archived: h.archived,
            sortOrder: h.sortOrder,
            updatedAt: ts,
          })
          .where(eq(schema.habit.id, h.id))
          .run();
        tx.update(schema.habitSchedule)
          .set({
            daysOfWeek: h.daysOfWeek,
            timeOfDay: h.timeOfDay,
            reminderEnabled: h.reminderEnabled,
            updatedAt: ts,
          })
          .where(eq(schema.habitSchedule.habitId, h.id))
          .run();
      }
    }

    // 4. Habit logs (unique live habitId + localDate)
    const liveLogIds = new Set(snapshot.habitLogs.map((l) => l.id));
    for (const existing of tx
      .select()
      .from(schema.habitLog)
      .where(notDeleted(schema.habitLog))
      .all()) {
      if (!liveLogIds.has(existing.id)) {
        tx.update(schema.habitLog)
          .set(softDeleteValues(ts))
          .where(eq(schema.habitLog.id, existing.id))
          .run();
      }
    }
    for (const l of snapshot.habitLogs) {
      if (!habitIds.has(l.habitId)) continue;
      const existing = tx.select().from(schema.habitLog).where(eq(schema.habitLog.id, l.id)).get();
      if (!existing) {
        tx.update(schema.habitLog)
          .set(softDeleteValues(ts))
          .where(
            and(
              eq(schema.habitLog.habitId, l.habitId),
              eq(schema.habitLog.localDate, l.localDate),
              isNull(schema.habitLog.deletedAt)
            )
          )
          .run();
        tx.insert(schema.habitLog)
          .values({
            id: l.id,
            habitId: l.habitId,
            localDate: l.localDate,
            status: l.status,
            loggedAt: l.loggedAt,
          })
          .run();
      }
    }

    // 5. Routine runs
    const runIds = new Set(snapshot.routineRuns.map((r) => r.id));
    for (const existing of tx
      .select()
      .from(schema.routineRun)
      .where(notDeleted(schema.routineRun))
      .all()) {
      if (!runIds.has(existing.id)) {
        tx.update(schema.routineRun)
          .set(softDeleteValues(ts))
          .where(eq(schema.routineRun.id, existing.id))
          .run();
      }
    }
    for (const r of snapshot.routineRuns) {
      const existing = tx
        .select()
        .from(schema.routineRun)
        .where(eq(schema.routineRun.id, r.id))
        .get();
      if (!existing) {
        const completedAt =
          r.completedAt ?? (r.durationSeconds > 0 ? r.startedAt + r.durationSeconds * 1000 : null);
        tx.insert(schema.routineRun)
          .values({
            id: r.id,
            routineKind: r.routineKind,
            routineId: r.routineId,
            localDate: r.localDate,
            status: r.status,
            regionId: r.regionId,
            startedAt: r.startedAt,
            completedAt,
            stressBefore: r.stressBefore,
            stressAfter: r.stressAfter,
          })
          .run();
      }
    }

    // 6. Treatments & logs
    const treatmentIds = new Set(snapshot.treatments.map((t) => t.id));
    for (const existing of tx
      .select()
      .from(schema.treatment)
      .where(notDeleted(schema.treatment))
      .all()) {
      if (!treatmentIds.has(existing.id)) {
        tx.update(schema.treatment)
          .set(softDeleteValues(ts))
          .where(eq(schema.treatment.id, existing.id))
          .run();
      }
    }
    for (const tr of snapshot.treatments) {
      const existing = tx
        .select()
        .from(schema.treatment)
        .where(eq(schema.treatment.id, tr.id))
        .get();
      if (!existing) {
        tx.insert(schema.treatment)
          .values({
            id: tr.id,
            presetId: tr.presetId,
            name: tr.name,
            variant: tr.variant,
            strength: tr.strength,
            schedule: tr.schedule,
            reminderEnabled: tr.reminderEnabled,
            gateConfirmedAt: tr.gateConfirmedAt,
            courseStartDate: tr.courseStartDate,
            paused: tr.paused,
            endedAt: tr.endedAt,
            week4FlakingImproved: tr.week4FlakingImproved,
          })
          .run();
      } else {
        tx.update(schema.treatment)
          .set({
            schedule: tr.schedule,
            paused: tr.paused,
            reminderEnabled: tr.reminderEnabled,
            endedAt: tr.endedAt,
            week4FlakingImproved: tr.week4FlakingImproved,
            updatedAt: ts,
          })
          .where(eq(schema.treatment.id, tr.id))
          .run();
      }
    }

    const treatmentLogIds = new Set(snapshot.treatmentLogs.map((l) => l.id));
    for (const existing of tx
      .select()
      .from(schema.treatmentLog)
      .where(notDeleted(schema.treatmentLog))
      .all()) {
      if (!treatmentLogIds.has(existing.id)) {
        tx.update(schema.treatmentLog)
          .set(softDeleteValues(ts))
          .where(eq(schema.treatmentLog.id, existing.id))
          .run();
      }
    }
    for (const l of snapshot.treatmentLogs) {
      if (!treatmentIds.has(l.treatmentId)) continue;
      const existing = tx
        .select()
        .from(schema.treatmentLog)
        .where(eq(schema.treatmentLog.id, l.id))
        .get();
      if (!existing) {
        tx.insert(schema.treatmentLog)
          .values({
            id: l.id,
            treatmentId: l.treatmentId,
            takenAt: l.takenAt,
            localDate: l.localDate,
          })
          .run();
      }
    }

    // 7. Side effects
    const sideEffectIds = new Set(snapshot.sideEffects.map((s) => s.id));
    for (const existing of tx
      .select()
      .from(schema.sideEffect)
      .where(notDeleted(schema.sideEffect))
      .all()) {
      if (!sideEffectIds.has(existing.id)) {
        tx.update(schema.sideEffect)
          .set(softDeleteValues(ts))
          .where(eq(schema.sideEffect.id, existing.id))
          .run();
      }
    }
    for (const se of snapshot.sideEffects) {
      const existing = tx
        .select()
        .from(schema.sideEffect)
        .where(eq(schema.sideEffect.id, se.id))
        .get();
      if (!existing) {
        tx.insert(schema.sideEffect)
          .values({
            id: se.id,
            note: se.note,
            localDate: se.localDate,
            treatmentId: se.treatmentId && treatmentIds.has(se.treatmentId) ? se.treatmentId : null,
          })
          .run();
      }
    }

    // 8. Patch tests
    const patchIds = new Set(snapshot.patchTests.map((p) => p.id));
    for (const existing of tx
      .select()
      .from(schema.patchTest)
      .where(notDeleted(schema.patchTest))
      .all()) {
      if (!patchIds.has(existing.id)) {
        tx.update(schema.patchTest)
          .set(softDeleteValues(ts))
          .where(eq(schema.patchTest.id, existing.id))
          .run();
      }
    }
    for (const pt of snapshot.patchTests) {
      const existing = tx
        .select()
        .from(schema.patchTest)
        .where(eq(schema.patchTest.id, pt.id))
        .get();
      if (!existing) {
        tx.insert(schema.patchTest)
          .values({
            id: pt.id,
            routineId: pt.routineId,
            startedAt: pt.startedAt,
            check24hResult: pt.check24hResult,
            check24hAt: pt.check24hAt,
            check48hResult: pt.check48hResult,
            check48hAt: pt.check48hAt,
            outcome: pt.outcome,
          })
          .run();
      } else if (
        existing.outcome !== pt.outcome ||
        existing.check24hResult !== pt.check24hResult ||
        existing.check48hResult !== pt.check48hResult
      ) {
        tx.update(schema.patchTest)
          .set({
            check24hResult: pt.check24hResult,
            check24hAt: pt.check24hAt,
            check48hResult: pt.check48hResult,
            check48hAt: pt.check48hAt,
            outcome: pt.outcome,
            updatedAt: ts,
          })
          .where(eq(schema.patchTest.id, pt.id))
          .run();
      }
    }

    // 9. Supplements
    const supIds = new Set(snapshot.supplements.map((s) => s.id));
    for (const existing of tx
      .select()
      .from(schema.supplement)
      .where(notDeleted(schema.supplement))
      .all()) {
      if (!supIds.has(existing.id)) {
        tx.update(schema.supplement)
          .set(softDeleteValues(ts))
          .where(eq(schema.supplement.id, existing.id))
          .run();
      }
    }
    for (const sup of snapshot.supplements) {
      const existing = tx
        .select()
        .from(schema.supplement)
        .where(eq(schema.supplement.id, sup.id))
        .get();
      if (!existing) {
        tx.insert(schema.supplement)
          .values({ id: sup.id, name: sup.name, schedule: sup.schedule })
          .run();
      }
    }

    // 10. Morning check-ins (unique live localDate)
    const morningIds = new Set(snapshot.morningCheckins.map((m) => m.id));
    for (const existing of tx
      .select()
      .from(schema.checkinMorning)
      .where(notDeleted(schema.checkinMorning))
      .all()) {
      if (!morningIds.has(existing.id)) {
        tx.update(schema.checkinMorning)
          .set(softDeleteValues(ts))
          .where(eq(schema.checkinMorning.id, existing.id))
          .run();
      }
    }
    for (const m of snapshot.morningCheckins) {
      const existing = tx
        .select()
        .from(schema.checkinMorning)
        .where(eq(schema.checkinMorning.id, m.id))
        .get();
      if (!existing) {
        tx.update(schema.checkinMorning)
          .set(softDeleteValues(ts))
          .where(
            and(
              eq(schema.checkinMorning.localDate, m.localDate),
              isNull(schema.checkinMorning.deletedAt)
            )
          )
          .run();
        tx.insert(schema.checkinMorning)
          .values({
            id: m.id,
            localDate: m.localDate,
            sleepQuality: m.sleepQuality,
            wearableSleepMinutes: m.wearableSleepMinutes,
          })
          .run();
      }
    }

    // 11. Evening check-ins (unique live localDate)
    const eveningIds = new Set(snapshot.eveningCheckins.map((e) => e.id));
    for (const existing of tx
      .select()
      .from(schema.checkinEvening)
      .where(notDeleted(schema.checkinEvening))
      .all()) {
      if (!eveningIds.has(existing.id)) {
        tx.update(schema.checkinEvening)
          .set(softDeleteValues(ts))
          .where(eq(schema.checkinEvening.id, existing.id))
          .run();
      }
    }
    for (const e of snapshot.eveningCheckins) {
      const existing = tx
        .select()
        .from(schema.checkinEvening)
        .where(eq(schema.checkinEvening.id, e.id))
        .get();
      if (!existing) {
        tx.update(schema.checkinEvening)
          .set(softDeleteValues(ts))
          .where(
            and(
              eq(schema.checkinEvening.localDate, e.localDate),
              isNull(schema.checkinEvening.deletedAt)
            )
          )
          .run();
        tx.insert(schema.checkinEvening)
          .values({ id: e.id, localDate: e.localDate, stress: e.stress, tags: e.tags })
          .run();
      }
    }

    // 12. Scalp check-ins
    const scalpIds = new Set(snapshot.scalpCheckins.map((s) => s.id));
    for (const existing of tx
      .select()
      .from(schema.scalpCheckin)
      .where(notDeleted(schema.scalpCheckin))
      .all()) {
      if (!scalpIds.has(existing.id)) {
        tx.update(schema.scalpCheckin)
          .set(softDeleteValues(ts))
          .where(eq(schema.scalpCheckin.id, existing.id))
          .run();
      }
    }
    for (const s of snapshot.scalpCheckins) {
      const existing = tx
        .select()
        .from(schema.scalpCheckin)
        .where(eq(schema.scalpCheckin.id, s.id))
        .get();
      if (!existing) {
        tx.insert(schema.scalpCheckin)
          .values({
            id: s.id,
            localDate: s.localDate,
            itch: s.itch,
            flaking: s.flaking,
            oiliness: s.oiliness,
            tenderness: s.tenderness,
            sheddingVsUsual: s.sheddingVsUsual,
            sheddingOrBreakage: s.sheddingOrBreakage,
          })
          .run();
      }
    }

    // 13. Life events
    const eventIds = new Set(snapshot.lifeEvents.map((ev) => ev.id));
    for (const existing of tx
      .select()
      .from(schema.lifeEvent)
      .where(notDeleted(schema.lifeEvent))
      .all()) {
      if (!eventIds.has(existing.id)) {
        tx.update(schema.lifeEvent)
          .set(softDeleteValues(ts))
          .where(eq(schema.lifeEvent.id, existing.id))
          .run();
      }
    }
    for (const ev of snapshot.lifeEvents) {
      const existing = tx
        .select()
        .from(schema.lifeEvent)
        .where(eq(schema.lifeEvent.id, ev.id))
        .get();
      if (!existing) {
        tx.insert(schema.lifeEvent)
          .values({ id: ev.id, type: ev.type, localDate: ev.localDate, note: ev.note })
          .run();
      }
    }

    // 14. Photo sessions & photos
    const sessionIds = new Set(snapshot.photoSessions.map((ps) => ps.id));
    for (const existing of tx
      .select()
      .from(schema.photoSession)
      .where(notDeleted(schema.photoSession))
      .all()) {
      if (!sessionIds.has(existing.id)) {
        tx.update(schema.photoSession)
          .set(softDeleteValues(ts))
          .where(eq(schema.photoSession.id, existing.id))
          .run();
      }
    }
    for (const ps of snapshot.photoSessions) {
      const existing = tx
        .select()
        .from(schema.photoSession)
        .where(eq(schema.photoSession.id, ps.id))
        .get();
      if (!existing) {
        tx.insert(schema.photoSession)
          .values({ id: ps.id, localDate: ps.localDate, journalNote: ps.journalNote })
          .run();
      } else if (existing.journalNote !== ps.journalNote) {
        tx.update(schema.photoSession)
          .set({ journalNote: ps.journalNote, updatedAt: ts })
          .where(eq(schema.photoSession.id, ps.id))
          .run();
      }
    }

    const photoIds = new Set(snapshot.photos.map((p) => p.id));
    for (const existing of tx.select().from(schema.photo).where(notDeleted(schema.photo)).all()) {
      if (!photoIds.has(existing.id)) {
        tx.update(schema.photo)
          .set(softDeleteValues(ts))
          .where(eq(schema.photo.id, existing.id))
          .run();
      }
    }
    for (const p of snapshot.photos) {
      if (!sessionIds.has(p.sessionId)) continue;
      const existing = tx.select().from(schema.photo).where(eq(schema.photo.id, p.id)).get();
      if (!existing) {
        tx.insert(schema.photo)
          .values({
            id: p.id,
            sessionId: p.sessionId,
            viewId: p.viewId,
            encryptedFilePath: p.encryptedFilePath,
            capturedAt: p.capturedAt,
          })
          .run();
      }
    }

    // 15. Breathing sessions
    const breathIds = new Set(snapshot.breathingSessions.map((b) => b.id));
    for (const existing of tx
      .select()
      .from(schema.breathingSession)
      .where(notDeleted(schema.breathingSession))
      .all()) {
      if (!breathIds.has(existing.id)) {
        tx.update(schema.breathingSession)
          .set(softDeleteValues(ts))
          .where(eq(schema.breathingSession.id, existing.id))
          .run();
      }
    }
    for (const b of snapshot.breathingSessions) {
      const existing = tx
        .select()
        .from(schema.breathingSession)
        .where(eq(schema.breathingSession.id, b.id))
        .get();
      if (!existing) {
        tx.insert(schema.breathingSession)
          .values({
            id: b.id,
            localDate: b.localDate,
            inhaleSeconds: b.inhaleSeconds,
            holdSeconds: b.holdSeconds,
            exhaleSeconds: b.exhaleSeconds,
            plannedDurationSeconds: b.plannedDurationSeconds,
            durationSeconds: b.durationSeconds,
            startedAt: b.startedAt,
            completedAt: b.completedAt,
            stressBefore: b.stressBefore,
            stressAfter: b.stressAfter,
          })
          .run();
      } else if (existing.stressAfter !== b.stressAfter) {
        tx.update(schema.breathingSession)
          .set({ stressAfter: b.stressAfter, updatedAt: ts })
          .where(eq(schema.breathingSession.id, b.id))
          .run();
      }
    }

    // 16. Health daily summaries (unique live provider + localDate)
    const summaryKeys = new Set(
      snapshot.healthSummaries.map((h) => `${h.provider}:${h.localDate}`)
    );
    for (const existing of tx
      .select()
      .from(schema.healthDailySummary)
      .where(notDeleted(schema.healthDailySummary))
      .all()) {
      if (!summaryKeys.has(`${existing.provider}:${existing.localDate}`)) {
        tx.update(schema.healthDailySummary)
          .set(softDeleteValues(ts))
          .where(eq(schema.healthDailySummary.id, existing.id))
          .run();
      }
    }
    for (const h of snapshot.healthSummaries) {
      const existing = tx
        .select()
        .from(schema.healthDailySummary)
        .where(
          and(
            eq(schema.healthDailySummary.provider, h.provider),
            eq(schema.healthDailySummary.localDate, h.localDate),
            isNull(schema.healthDailySummary.deletedAt)
          )
        )
        .get();
      const hrvValue = h.hrvValue !== null && h.hrvMetric !== null ? h.hrvValue : null;
      const hrvMetric = h.hrvValue !== null && h.hrvMetric !== null ? h.hrvMetric : null;
      if (!existing) {
        tx.insert(schema.healthDailySummary)
          .values({
            provider: h.provider,
            localDate: h.localDate,
            sleepMinutes: h.sleepMinutes,
            sleepDeepMinutes: h.sleepDeepMinutes,
            sleepRemMinutes: h.sleepRemMinutes,
            sleepLightMinutes: h.sleepLightMinutes,
            sleepAwakeMinutes: h.sleepAwakeMinutes,
            restingHeartRate: h.restingHeartRate,
            hrvValue,
            hrvMetric,
            steps: h.steps,
          })
          .run();
      } else {
        tx.update(schema.healthDailySummary)
          .set({
            sleepMinutes: h.sleepMinutes,
            sleepDeepMinutes: h.sleepDeepMinutes,
            sleepRemMinutes: h.sleepRemMinutes,
            sleepLightMinutes: h.sleepLightMinutes,
            sleepAwakeMinutes: h.sleepAwakeMinutes,
            restingHeartRate: h.restingHeartRate,
            hrvValue,
            hrvMetric,
            steps: h.steps,
            updatedAt: ts,
          })
          .where(eq(schema.healthDailySummary.id, existing.id))
          .run();
      }
    }

    // 17. Custom routines
    const customIds = new Set(snapshot.customRoutines.map((c) => c.id));
    for (const existing of tx
      .select()
      .from(schema.customRoutine)
      .where(notDeleted(schema.customRoutine))
      .all()) {
      if (!customIds.has(existing.id)) {
        tx.update(schema.customRoutine)
          .set(softDeleteValues(ts))
          .where(eq(schema.customRoutine.id, existing.id))
          .run();
      }
    }
    for (const c of snapshot.customRoutines) {
      const existing = tx
        .select()
        .from(schema.customRoutine)
        .where(eq(schema.customRoutine.id, c.id))
        .get();
      if (!existing) {
        tx.insert(schema.customRoutine)
          .values({ id: c.id, name: c.name, steps: [...c.steps] })
          .run();
      }
    }

    // 18. Supply & refill reminders
    const refillIds = new Set(snapshot.refillReminders.map((r) => r.id));
    for (const existing of tx
      .select()
      .from(schema.refillReminder)
      .where(notDeleted(schema.refillReminder))
      .all()) {
      if (!refillIds.has(existing.id)) {
        tx.update(schema.refillReminder)
          .set(softDeleteValues(ts))
          .where(eq(schema.refillReminder.id, existing.id))
          .run();
      }
    }
    for (const r of snapshot.refillReminders) {
      const existing = tx
        .select()
        .from(schema.refillReminder)
        .where(eq(schema.refillReminder.id, r.id))
        .get();
      const linkedTreatmentId =
        r.treatmentId && treatmentIds.has(r.treatmentId) ? r.treatmentId : null;
      if (!existing) {
        tx.insert(schema.refillReminder)
          .values({
            id: r.id,
            name: r.name,
            cadenceDays: Math.max(1, Math.round(r.cadenceDays)),
            lastRestockedDate: r.lastRestockedDate,
            treatmentId: linkedTreatmentId,
            reminderEnabled: r.reminderEnabled,
          })
          .run();
      } else if (
        existing.lastRestockedDate !== r.lastRestockedDate ||
        existing.cadenceDays !== r.cadenceDays ||
        existing.reminderEnabled !== r.reminderEnabled ||
        existing.name !== r.name
      ) {
        tx.update(schema.refillReminder)
          .set({
            name: r.name,
            cadenceDays: Math.max(1, Math.round(r.cadenceDays)),
            lastRestockedDate: r.lastRestockedDate,
            treatmentId: linkedTreatmentId,
            reminderEnabled: r.reminderEnabled,
            updatedAt: ts,
          })
          .where(eq(schema.refillReminder.id, r.id))
          .run();
      }
    }

    // 19. App preferences (onboarding, wash day, notifications, biometric lock, language, tier, provider)
    const defaultSnap = initialAppSnapshot();
    const prefEntries: { key: string; value: unknown; isDefault: boolean }[] = [
      {
        key: 'onboarding',
        value: snapshot.onboarding,
        isDefault: JSON.stringify(snapshot.onboarding) === JSON.stringify(defaultSnap.onboarding),
      },
      {
        key: 'wash_day',
        value: { enabled: snapshot.washDayEnabled, order: snapshot.washDayOrder },
        isDefault:
          snapshot.washDayEnabled === defaultSnap.washDayEnabled &&
          JSON.stringify(snapshot.washDayOrder) === JSON.stringify(defaultSnap.washDayOrder),
      },
      {
        key: 'notification_settings',
        value: snapshot.notificationSettings,
        isDefault:
          JSON.stringify(snapshot.notificationSettings) ===
          JSON.stringify(defaultSnap.notificationSettings),
      },
      {
        key: 'biometric_lock_enabled',
        value: snapshot.biometricLockEnabled,
        isDefault: snapshot.biometricLockEnabled === defaultSnap.biometricLockEnabled,
      },
      {
        key: 'language',
        value: snapshot.language,
        isDefault: snapshot.language === defaultSnap.language,
      },
      {
        key: 'subscription_tier',
        value: snapshot.subscriptionTier,
        isDefault: snapshot.subscriptionTier === defaultSnap.subscriptionTier,
      },
      {
        key: 'connected_health_provider',
        value: snapshot.connectedHealthProvider,
        isDefault: snapshot.connectedHealthProvider === defaultSnap.connectedHealthProvider,
      },
    ];

    for (const entry of prefEntries) {
      const existing = tx
        .select()
        .from(schema.appPreference)
        .where(and(eq(schema.appPreference.key, entry.key), isNull(schema.appPreference.deletedAt)))
        .get();
      if (entry.isDefault) {
        if (existing) {
          tx.update(schema.appPreference)
            .set(softDeleteValues(ts))
            .where(eq(schema.appPreference.id, existing.id))
            .run();
        }
      } else if (!existing) {
        tx.insert(schema.appPreference)
          .values({ key: entry.key, value: entry.value })
          .run();
      } else if (JSON.stringify(existing.value) !== JSON.stringify(entry.value)) {
        tx.update(schema.appPreference)
          .set({ value: entry.value, updatedAt: ts })
          .where(eq(schema.appPreference.id, existing.id))
          .run();
      }
    }
  });
}

/**
 * Hydrates `useAppStore` from local SQLite and persists every subsequent
 * state update directly into local SQLite. Returns an unsubscribe callback.
 */
export function connectStoreToSqlite(db: SyncSqliteDb): () => void {
  recordContentVersionInSqlite(db);
  const hydrated = loadSnapshotFromSqlite(db);
  useAppStore.getState().restoreSnapshot(hydrated);

  let syncing = false;
  return useAppStore.subscribe((state) => {
    if (syncing) return;
    syncing = true;
    try {
      persistSnapshotToSqlite(db, state.exportSnapshot());
    } finally {
      syncing = false;
    }
  });
}
