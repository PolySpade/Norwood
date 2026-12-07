/**
 * @jest-environment node
 */
import { and, asc, desc, eq } from 'drizzle-orm';

import { notDeleted, softDelete } from '@/db/helpers';
import {
  breathingSession,
  checkinEvening,
  checkinMorning,
  consentRecord,
  habit,
  habitLog,
  habitSchedule,
  hairProfile,
  healthDailySummary,
  photo,
  photoSession,
  routineRun,
  scalpCheckin,
  sideEffect,
  treatment,
  treatmentLog,
  type NewScalpCheckin,
} from '@/db/schema';
import { createTestDatabase, type TestDatabase } from '@/db/test-utils';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

let db: TestDatabase;

beforeEach(() => {
  db = createTestDatabase();
});

afterEach(() => {
  db.$client.close();
});

function insertHabit(name = 'Scalp massage'): string {
  const [row] = db.insert(habit).values({ sourceKind: 'user', name }).returning().all();
  if (!row) throw new Error('habit insert returned nothing');
  return row.id;
}

describe('insert and soft-delete round trip', () => {
  it('habit: fills id and timestamps, then soft-deletes', () => {
    const before = Date.now();
    const id = insertHabit();
    const row = db.select().from(habit).where(eq(habit.id, id)).get();

    expect(row).toBeDefined();
    expect(row?.id).toMatch(UUID);
    expect(row?.createdAt).toBeGreaterThanOrEqual(before);
    expect(row?.updatedAt).toBeGreaterThanOrEqual(before);
    expect(row?.deletedAt).toBeNull();
    expect(row?.archived).toBe(false);
    expect(row?.timerSeconds).toBeNull();

    softDelete(db, habit, id, 9_999_999_999_999);

    expect(db.select().from(habit).where(notDeleted(habit)).all()).toHaveLength(0);
    const deleted = db.select().from(habit).where(eq(habit.id, id)).get();
    expect(deleted?.deletedAt).toBe(9_999_999_999_999);
    expect(deleted?.updatedAt).toBe(9_999_999_999_999);
    expect(deleted?.name).toBe('Scalp massage');
  });

  it('soft delete touches only the target row and keeps the first deleted_at', () => {
    const first = insertHabit('First');
    const second = insertHabit('Second');

    softDelete(db, habit, first, 1_000);
    softDelete(db, habit, first, 2_000);

    expect(db.select().from(habit).where(eq(habit.id, first)).get()?.deletedAt).toBe(1_000);
    const live = db.select().from(habit).where(notDeleted(habit)).all();
    expect(live.map((row) => row.id)).toEqual([second]);
  });

  it('checkin_morning: one live row per local date, free again after soft delete', () => {
    const [first] = db
      .insert(checkinMorning)
      .values({ localDate: '2026-11-27', sleepQuality: 4, wearableSleepMinutes: null })
      .returning()
      .all();
    if (!first) throw new Error('insert returned nothing');
    expect(first.wearableSleepMinutes).toBeNull();

    expect(() =>
      db.insert(checkinMorning).values({ localDate: '2026-11-27', sleepQuality: 2 }).run()
    ).toThrow(/UNIQUE/);

    softDelete(db, checkinMorning, first.id);
    db.insert(checkinMorning).values({ localDate: '2026-11-27', sleepQuality: 2 }).run();

    const live = db.select().from(checkinMorning).where(notDeleted(checkinMorning)).all();
    expect(live).toHaveLength(1);
    expect(live[0]?.sleepQuality).toBe(2);
    expect(db.select().from(checkinMorning).all()).toHaveLength(2);
  });

  it('JSON columns round-trip as values, not strings', () => {
    const [profile] = db
      .insert(hairProfile)
      .values({ answers: { scalp_type: 'oily', concerns: ['flat', 'shedding'] }, sex: null })
      .returning()
      .all();
    expect(profile?.answers).toEqual({ scalp_type: 'oily', concerns: ['flat', 'shedding'] });
    expect(profile?.sex).toBeNull();
    expect(profile?.quickPickId).toBeNull();

    const [evening] = db
      .insert(checkinEvening)
      .values({ localDate: '2026-11-27', stress: 3, tags: ['work', 'sleep'] })
      .returning()
      .all();
    expect(evening?.tags).toEqual(['work', 'sleep']);

    const [untagged] = db
      .insert(checkinEvening)
      .values({ localDate: '2026-11-28', stress: 1 })
      .returning()
      .all();
    expect(untagged?.tags).toEqual([]);

    const habitId = insertHabit();
    const [schedule] = db
      .insert(habitSchedule)
      .values({ habitId, daysOfWeek: [1, 3, 5], timeOfDay: '07:30', reminderEnabled: true })
      .returning()
      .all();
    expect(schedule?.daysOfWeek).toEqual([1, 3, 5]);
    expect(schedule?.reminderEnabled).toBe(true);
  });

  it('treatment and photo session round-trip with their children', () => {
    const [created] = db
      .insert(treatment)
      .values({
        presetId: 'minoxidil_topical',
        variant: 'foam',
        schedule: { kind: 'daily', times: ['08:00', '20:00'] },
        gateConfirmedAt: null,
        courseStartDate: '2026-11-01',
      })
      .returning()
      .all();
    if (!created) throw new Error('insert returned nothing');
    expect(created.paused).toBe(false);
    expect(created.schedule).toEqual({ kind: 'daily', times: ['08:00', '20:00'] });

    db.insert(treatmentLog)
      .values({ treatmentId: created.id, takenAt: 1_795_000_000_000, localDate: '2026-11-27' })
      .run();
    const logs = db
      .select()
      .from(treatmentLog)
      .where(and(eq(treatmentLog.treatmentId, created.id), notDeleted(treatmentLog)))
      .all();
    expect(logs).toHaveLength(1);
    expect(logs[0]?.takenAt).toBe(1_795_000_000_000);

    const [session] = db
      .insert(photoSession)
      .values({ localDate: '2026-11-27', journalNote: 'Good light today' })
      .returning()
      .all();
    if (!session) throw new Error('insert returned nothing');
    db.insert(photo)
      .values({
        sessionId: session.id,
        viewId: 'crown',
        encryptedFilePath: 'photos/a.enc',
        capturedAt: 1,
      })
      .run();
    softDelete(db, photoSession, session.id);
    expect(db.select().from(photoSession).where(notDeleted(photoSession)).all()).toHaveLength(0);
    // Soft delete does not cascade; the photo row is still there for the caller to handle.
    expect(db.select().from(photo).all()).toHaveLength(1);
  });
});

describe('foreign keys', () => {
  it('are switched on for the connection', () => {
    expect(db.$client.pragma('foreign_keys', { simple: true })).toBe(1);
  });

  it('reject children that point at a missing parent', () => {
    expect(() =>
      db
        .insert(habitLog)
        .values({ habitId: 'missing', localDate: '2026-11-27', status: 'done', loggedAt: 1 })
        .run()
    ).toThrow(/FOREIGN KEY/);
    expect(() =>
      db.insert(habitSchedule).values({ habitId: 'missing', daysOfWeek: [1] }).run()
    ).toThrow(/FOREIGN KEY/);
    expect(() =>
      db.insert(treatmentLog).values({ treatmentId: 'missing', takenAt: 1, localDate: '2026-11-27' }).run()
    ).toThrow(/FOREIGN KEY/);
    expect(() =>
      db
        .insert(photo)
        .values({ sessionId: 'missing', viewId: 'crown', encryptedFilePath: 'x', capturedAt: 1 })
        .run()
    ).toThrow(/FOREIGN KEY/);
    expect(() =>
      db
        .insert(sideEffect)
        .values({ note: 'Itchy', localDate: '2026-11-27', treatmentId: 'missing' })
        .run()
    ).toThrow(/FOREIGN KEY/);
    expect(() =>
      db
        .insert(routineRun)
        .values({
          routineKind: 'massage',
          routineId: 'daily_4',
          parentRunId: 'missing',
          localDate: '2026-11-27',
          startedAt: 1,
        })
        .run()
    ).toThrow(/FOREIGN KEY/);
  });

  it('accept a valid parent, and a side effect with no treatment', () => {
    const habitId = insertHabit();
    db.insert(habitLog)
      .values({ habitId, localDate: '2026-11-27', status: 'done', loggedAt: 1 })
      .run();
    db.insert(sideEffect).values({ note: 'Dry scalp', localDate: '2026-11-27' }).run();
    expect(db.select().from(habitLog).all()).toHaveLength(1);
    expect(db.select().from(sideEffect).get()?.treatmentId).toBeNull();
  });

  it('hard delete cascades to logs and detaches side effects', () => {
    const habitId = insertHabit();
    db.insert(habitLog)
      .values({ habitId, localDate: '2026-11-27', status: 'done', loggedAt: 1 })
      .run();
    db.delete(habit).where(eq(habit.id, habitId)).run();
    expect(db.select().from(habitLog).all()).toHaveLength(0);

    const [created] = db
      .insert(treatment)
      .values({ presetId: 'other_prescription', name: 'Example', schedule: { kind: 'as_directed' } })
      .returning()
      .all();
    if (!created) throw new Error('insert returned nothing');
    db.insert(sideEffect)
      .values({ note: 'Headache', localDate: '2026-11-27', treatmentId: created.id })
      .run();
    db.delete(treatment).where(eq(treatment.id, created.id)).run();
    const remaining = db.select().from(sideEffect).all();
    expect(remaining).toHaveLength(1);
    expect(remaining[0]?.treatmentId).toBeNull();
    expect(remaining[0]?.note).toBe('Headache');
  });
});

describe('scale CHECK constraints', () => {
  it.each([0, 6, -1, 100])('sleep quality %d is rejected (1-5)', (value) => {
    expect(() =>
      db.insert(checkinMorning).values({ localDate: '2026-11-27', sleepQuality: value }).run()
    ).toThrow(/CHECK/);
  });

  it.each([1, 5])('sleep quality %d is accepted', (value) => {
    db.insert(checkinMorning).values({ localDate: '2026-11-27', sleepQuality: value }).run();
    expect(db.select().from(checkinMorning).get()?.sleepQuality).toBe(value);
  });

  it.each([0, 6])('evening stress %d is rejected (1-5)', (value) => {
    expect(() =>
      db.insert(checkinEvening).values({ localDate: '2026-11-27', stress: value }).run()
    ).toThrow(/CHECK/);
  });

  it.each([1, 5])('evening stress %d is accepted', (value) => {
    db.insert(checkinEvening).values({ localDate: '2026-11-27', stress: value }).run();
    expect(db.select().from(checkinEvening).get()?.stress).toBe(value);
  });

  const validScalp: NewScalpCheckin = {
    localDate: '2026-11-27',
    itch: 0,
    flaking: 3,
    oiliness: 1,
    tenderness: 2,
    sheddingVsUsual: 'same',
    sheddingOrBreakage: 'not_sure',
  };

  it('scalp check-in accepts 0 and 3', () => {
    db.insert(scalpCheckin).values(validScalp).run();
    expect(db.select().from(scalpCheckin).all()).toHaveLength(1);
  });

  it.each(['itch', 'flaking', 'oiliness', 'tenderness'] as const)(
    'scalp %s rejects -1 and 4 (0-3)',
    (field) => {
      for (const value of [-1, 4]) {
        expect(() =>
          db
            .insert(scalpCheckin)
            .values({ ...validScalp, [field]: value })
            .run()
        ).toThrow(/CHECK/);
      }
      expect(db.select().from(scalpCheckin).all()).toHaveLength(0);
    }
  );

  it('breathing session and routine run stress ratings are 1-5 or absent', () => {
    const breathing = {
      localDate: '2026-11-27',
      inhaleSeconds: 4,
      holdSeconds: 0,
      exhaleSeconds: 6,
      plannedDurationSeconds: 300,
      startedAt: 1,
    };
    db.insert(breathingSession).values(breathing).run();
    db.insert(breathingSession).values({ ...breathing, stressBefore: 5, stressAfter: 1 }).run();
    expect(() =>
      db.insert(breathingSession).values({ ...breathing, stressBefore: 0 }).run()
    ).toThrow(/CHECK/);
    expect(() =>
      db.insert(breathingSession).values({ ...breathing, stressAfter: 6 }).run()
    ).toThrow(/CHECK/);
    expect(() =>
      db.insert(breathingSession).values({ ...breathing, plannedDurationSeconds: 60 }).run()
    ).toThrow(/CHECK/);
    expect(db.select().from(breathingSession).all()).toHaveLength(2);

    const run = {
      routineKind: 'massage' as const,
      routineId: 'wind_down',
      localDate: '2026-11-27',
      startedAt: 1,
    };
    db.insert(routineRun).values({ ...run, stressBefore: 4, stressAfter: 2 }).run();
    expect(() => db.insert(routineRun).values({ ...run, stressBefore: 6 }).run()).toThrow(/CHECK/);
    expect(() => db.insert(routineRun).values({ ...run, stressAfter: 0 }).run()).toThrow(/CHECK/);
    expect(db.select().from(routineRun).all()).toHaveLength(1);
  });

  it('value lists and date format are enforced by the database, not only by types', () => {
    const insertRun = db.$client.prepare(
      "INSERT INTO routine_run (id, created_at, updated_at, routine_kind, routine_id, local_date, started_at) VALUES (?, 1, 1, ?, 'x', ?, 1)"
    );
    expect(() => insertRun.run('a', 'yoga', '2026-11-27')).toThrow(/CHECK/);
    expect(() => insertRun.run('b', 'care', '27/11/2026')).toThrow(/CHECK/);
    expect(insertRun.run('c', 'custom', '2026-11-27').changes).toBe(1);

    expect(() =>
      db.$client
        .prepare(
          "INSERT INTO hair_profile (id, created_at, updated_at, answers, sex) VALUES ('h', 1, 1, '{}', 'other')"
        )
        .run()
    ).toThrow(/CHECK/);
  });

  it('a habit needs a content id or a name; HRV needs its metric kind', () => {
    expect(() => db.insert(habit).values({ sourceKind: 'user' }).run()).toThrow(/CHECK/);
    expect(() => db.insert(habit).values({ sourceKind: 'database' }).run()).toThrow(/CHECK/);
    db.insert(habit).values({ sourceKind: 'database', sourceId: 'scalp_massage' }).run();

    expect(() =>
      db
        .insert(healthDailySummary)
        .values({ provider: 'apple_healthkit', localDate: '2026-11-27', hrvValue: 42.5 })
        .run()
    ).toThrow(/CHECK/);
    db.insert(healthDailySummary)
      .values({
        provider: 'apple_healthkit',
        localDate: '2026-11-27',
        hrvValue: 42.5,
        hrvMetric: 'sdnn',
      })
      .run();
    db.insert(healthDailySummary)
      .values({
        provider: 'health_connect',
        localDate: '2026-11-27',
        hrvValue: 38,
        hrvMetric: 'rmssd',
        sleepMinutes: 412,
      })
      .run();
    const rows = db.select().from(healthDailySummary).orderBy(asc(healthDailySummary.provider)).all();
    expect(rows.map((row) => [row.provider, row.hrvMetric, row.hrvValue])).toEqual([
      ['apple_healthkit', 'sdnn', 42.5],
      ['health_connect', 'rmssd', 38],
    ]);
  });
});

describe('consent records are per purpose', () => {
  function record(purpose: string, granted: boolean, recordedAt: number): string {
    const [row] = db
      .insert(consentRecord)
      .values({ purpose, granted, policyVersion: '2026-11', recordedAt })
      .returning()
      .all();
    if (!row) throw new Error('insert returned nothing');
    return row.id;
  }

  function current(purpose: string) {
    return db
      .select()
      .from(consentRecord)
      .where(and(eq(consentRecord.purpose, purpose), notDeleted(consentRecord)))
      .orderBy(desc(consentRecord.recordedAt))
      .limit(1)
      .get();
  }

  it('each purpose has its own row and its own decision', () => {
    record('health_data_processing', true, 100);
    record('photo_storage', true, 101);
    record('analytics', false, 102);

    const rows = db.select().from(consentRecord).all();
    expect(rows).toHaveLength(3);
    expect(new Set(rows.map((row) => row.purpose)).size).toBe(3);
    expect(current('health_data_processing')?.granted).toBe(true);
    expect(current('photo_storage')?.granted).toBe(true);
    expect(current('analytics')?.granted).toBe(false);
    expect(current('cloud_backup')).toBeUndefined();
    for (const row of rows) {
      expect(row.policyVersion).toBe('2026-11');
      expect(row.withdrawnAt).toBeNull();
    }
  });

  it('withdrawing one purpose leaves the others untouched', () => {
    const health = record('health_data_processing', true, 100);
    const photos = record('photo_storage', true, 101);

    db.update(consentRecord).set({ withdrawnAt: 500 }).where(eq(consentRecord.id, photos)).run();

    expect(current('photo_storage')?.withdrawnAt).toBe(500);
    const untouched = db.select().from(consentRecord).where(eq(consentRecord.id, health)).get();
    expect(untouched?.withdrawnAt).toBeNull();
    expect(untouched?.granted).toBe(true);
  });

  it('is append-friendly: a new decision adds a row and history is kept', () => {
    record('analytics', false, 100);
    record('analytics', true, 200);
    record('analytics', false, 300);
    record('photo_storage', true, 150);

    const history = db
      .select()
      .from(consentRecord)
      .where(eq(consentRecord.purpose, 'analytics'))
      .orderBy(asc(consentRecord.recordedAt))
      .all();
    expect(history.map((row) => row.granted)).toEqual([false, true, false]);
    expect(current('analytics')?.recordedAt).toBe(300);
    expect(current('photo_storage')?.granted).toBe(true);
  });
});
