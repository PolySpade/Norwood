/**
 * @jest-environment node
 *
 * End-to-end tests for local SQLite persistence (`src/data/sqliteRepository.ts`)
 * against the real Drizzle schema and generated SQL migrations.
 */
import { initialAppSnapshot, useAppStore } from '@/data/appStore';
import {
  connectStoreToSqlite,
  loadSnapshotFromSqlite,
  type SyncSqliteDb,
} from '@/data/sqliteRepository';
import { notDeleted } from '@/db/helpers';
import * as schema from '@/db/schema';
import { createTestDatabase, type TestDatabase } from '@/db/test-utils';

let db: TestDatabase;
let unsubscribe: (() => void) | null = null;

beforeEach(() => {
  useAppStore.setState(initialAppSnapshot());
  db = createTestDatabase();
});

afterEach(() => {
  unsubscribe?.();
  unsubscribe = null;
  db.$client.close();
});

describe('Local SQLite persistence bridge', () => {
  it('persists store mutations directly to SQLite tables and rehydrates into a fresh store', () => {
    unsubscribe = connectStoreToSqlite(db as unknown as SyncSqliteDb);

    // Content version recorded automatically on connect
    expect(db.select().from(schema.contentVersion).all()).toHaveLength(1);

    // Onboarding, hair profile & consents
    const store = useAppStore.getState();
    store.setAgeConfirmed(true);
    store.setNotMedicalDeviceAck(true);
    store.recordConsent('local_health_data', true);
    store.setHairProfile({
      answers: { scalp: ['oily'], texture: 'straight', volume: 'flat_low' },
      quickPickId: 'straight_flat_oily',
      sex: 'male',
    });
    store.completeOnboarding();

    // Habits, schedules & logs
    const habit = store.addHabit({
      sourceKind: 'user',
      name: 'Evening stretch',
      daysOfWeek: [1, 3, 5],
      timeOfDay: '20:30',
      reminderEnabled: true,
    });
    store.toggleHabitDone(habit.id, '2026-12-06');

    // Massage run
    store.logRoutineRun({
      routineKind: 'massage',
      routineId: 'daily_4',
      localDate: '2026-12-06',
      status: 'completed',
      regionId: 'vertex',
      durationSeconds: 240,
      startedAt: 1_700_000_000_000,
      completedAt: 1_700_000_240_000,
      stressBefore: null,
      stressAfter: null,
    });

    // Treatment, log & side effect
    const added = store.addTreatment({
      presetId: 'ketoconazole_shampoo',
      strength: '1_otc',
      schedule: { kind: 'weekdays', days: [1, 4], times: ['20:00'] },
      gateConfirmed: true,
      courseStartDate: '2026-12-01',
    });
    expect(added.result.ok).toBe(true);
    store.logTreatmentTaken(added.treatment!.id, 1_700_000_500_000, '2026-12-06');
    store.addSideEffect({
      note: 'Mild dryness',
      localDate: '2026-12-06',
      treatmentId: added.treatment!.id,
    });

    // Patch test & supplement
    const pt = store.startPatchTest('rosemary_coconut_scalp', 1_700_000_000_000);
    store.recordPatchTestCheck(pt.id, '24h', 'no_reaction', 1_700_086_400_000);
    store.addSupplement('Biotin', { kind: 'daily', times: ['09:00'] });

    // Check-ins, life event, breathing, photo session, wearable summary
    store.logMorningCheckin(4, '2026-12-06');
    store.logEveningCheckin(2, ['work'], '2026-12-06');
    store.logScalpCheckin({
      itch: 1,
      flaking: 0,
      oiliness: 2,
      tenderness: 0,
      sheddingVsUsual: 'same',
      sheddingOrBreakage: 'not_sure',
      localDate: '2026-12-06',
    });
    store.addLifeEvent('major_stressor', 'Project deadline', '2026-12-06');
    store.logBreathingSession({
      localDate: '2026-12-06',
      inhaleSeconds: 4,
      holdSeconds: 2,
      exhaleSeconds: 6,
      plannedDurationSeconds: 180,
      durationSeconds: 180,
      startedAt: 1_700_001_000_000,
      completedAt: 1_700_001_180_000,
      stressBefore: 4,
      stressAfter: 2,
    });
    store.createPhotoSession(
      [{ viewId: 'hairline_front', encryptedFilePath: 'app-private://enc/front.enc' }],
      'Baseline',
      '2026-12-06'
    );
    store.upsertHealthSummaries([
      {
        provider: 'apple_healthkit',
        localDate: '2026-12-06',
        sleepMinutes: 450,
        sleepDeepMinutes: 90,
        sleepRemMinutes: 100,
        sleepLightMinutes: 240,
        sleepAwakeMinutes: 20,
        restingHeartRate: 58,
        hrvValue: 62.5,
        hrvMetric: 'sdnn',
        steps: 8200,
      },
    ]);

    // Disconnect, reset memory store completely, and rehydrate strictly from SQLite
    unsubscribe();
    unsubscribe = null;
    useAppStore.setState(initialAppSnapshot());

    const reloaded = loadSnapshotFromSqlite(db as unknown as SyncSqliteDb);
    expect(reloaded.onboarding.completed).toBe(true);
    expect(reloaded.hairProfile.sex).toBe('male');
    expect(reloaded.hairProfile.answers.scalp).toEqual(['oily']);
    expect(reloaded.consents).toHaveLength(1);
    expect(reloaded.habits).toHaveLength(1);
    expect(reloaded.habits[0]?.daysOfWeek).toEqual([1, 3, 5]);
    expect(reloaded.habitLogs).toHaveLength(1);
    expect(reloaded.routineRuns).toHaveLength(1);
    expect(reloaded.treatments).toHaveLength(1);
    expect(reloaded.treatmentLogs).toHaveLength(1);
    expect(reloaded.sideEffects[0]?.note).toBe('Mild dryness');
    expect(reloaded.patchTests[0]?.check24hResult).toBe('no_reaction');
    expect(reloaded.supplements[0]?.name).toBe('Biotin');
    expect(reloaded.morningCheckins[0]?.sleepQuality).toBe(4);
    expect(reloaded.eveningCheckins[0]?.tags).toEqual(['work']);
    expect(reloaded.scalpCheckins[0]?.oiliness).toBe(2);
    expect(reloaded.lifeEvents[0]?.note).toBe('Project deadline');
    expect(reloaded.breathingSessions[0]?.durationSeconds).toBe(180);
    expect(reloaded.photoSessions[0]?.journalNote).toBe('Baseline');
    expect(reloaded.photos[0]?.viewId).toBe('hairline_front');
    expect(reloaded.healthSummaries[0]?.restingHeartRate).toBe(58);
  });

  it('soft-deletes all live SQLite rows when deleteAllUserData() is called', () => {
    unsubscribe = connectStoreToSqlite(db as unknown as SyncSqliteDb);
    const store = useAppStore.getState();

    store.setHairProfile({ answers: { scalp: ['balanced'] }, sex: 'female' });
    store.recordConsent('local_health_data', true);
    store.addSideEffect({ note: 'Note to erase', localDate: '2026-12-06' });
    store.logMorningCheckin(5, '2026-12-06');

    expect(db.select().from(schema.sideEffect).where(notDeleted(schema.sideEffect)).all()).toHaveLength(1);

    useAppStore.getState().deleteAllUserData();

    expect(db.select().from(schema.hairProfile).where(notDeleted(schema.hairProfile)).all()).toHaveLength(0);
    expect(db.select().from(schema.consentRecord).where(notDeleted(schema.consentRecord)).all()).toHaveLength(0);
    expect(db.select().from(schema.sideEffect).where(notDeleted(schema.sideEffect)).all()).toHaveLength(0);
    expect(db.select().from(schema.checkinMorning).where(notDeleted(schema.checkinMorning)).all()).toHaveLength(0);
  });
});
