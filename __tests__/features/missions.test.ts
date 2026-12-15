/**
 * Missions, points, levels and badges are derived from existing logs.
 */
import {
  POINTS,
  allMissions,
  buildMissions,
  completedKeys,
  levelForPoints,
  pickFeaturedMissions,
  pointsToReachLevel,
  weekActivityStrip,
  type MissionsInput,
} from '@/features/missions/missionsLogic';
import { listPendingOnboardingPresets } from '@/features/treatments/treatmentLogic';

// 2026-12-16 is a Wednesday; its Monday-Sunday week is 12-14 to 12-20.
const TODAY = '2026-12-16';

function input(overrides: Partial<MissionsInput> = {}): MissionsInput {
  return {
    today: TODAY,
    habits: [],
    habitLogs: [],
    routineRuns: [],
    morningCheckins: [],
    eveningCheckins: [],
    breathingSessions: [],
    photoSessions: [],
    assessmentSaved: false,
    pendingTreatmentSetups: 0,
    ...overrides,
  };
}

const massage = (localDate: string, status = 'completed') => ({
  routineKind: 'massage',
  localDate,
  status,
});

describe('levels', () => {
  it('starts at level 1 and needs more points for each next level', () => {
    expect(pointsToReachLevel(1)).toBe(0);
    expect(pointsToReachLevel(2)).toBe(100);
    expect(pointsToReachLevel(3)).toBe(300);
    expect(levelForPoints(0)).toMatchObject({
      level: 1,
      pointsIntoLevel: 0,
      fraction: 0,
    });
    expect(levelForPoints(99).level).toBe(1);
    expect(levelForPoints(100)).toMatchObject({ level: 2, pointsIntoLevel: 0 });
    expect(levelForPoints(200)).toMatchObject({
      level: 2,
      pointsForNextLevel: 200,
      fraction: 0.5,
    });
  });

  it('stops at the top level with a full ring', () => {
    const top = levelForPoints(1_000_000);
    expect(top.level).toBe(10);
    expect(top.fraction).toBe(1);
    expect(top.pointsForNextLevel).toBe(0);
  });
});

describe('buildMissions', () => {
  it('gives a new user open missions, no points and nothing earned', () => {
    const summary = buildMissions(input());
    expect(summary.level).toMatchObject({ level: 1, totalPoints: 0 });
    expect(summary.pointsToday).toBe(0);
    expect(allMissions(summary).every((m) => !m.done)).toBe(true);
    expect(summary.badges.every((b) => !b.earned)).toBe(true);
    // No habits planned, so there is no "finish today's routines" mission yet.
    expect(summary.daily.map((m) => m.id)).toEqual([
      'daily_massage',
      'daily_checkin',
      'daily_breathing',
    ]);
    expect(completedKeys(summary)).toEqual([]);
  });

  it('tracks the daily routines mission against habits planned for today only', () => {
    const summary = buildMissions(
      input({
        habits: [
          { id: 'a', daysOfWeek: [0, 1, 2, 3, 4, 5, 6], archived: false },
          { id: 'b', daysOfWeek: [3], archived: false },
          { id: 'not-today', daysOfWeek: [1], archived: false },
          { id: 'archived', daysOfWeek: [3], archived: true },
        ],
        habitLogs: [
          { habitId: 'a', localDate: TODAY, status: 'done' },
          { habitId: 'a', localDate: TODAY, status: 'done' },
          { habitId: 'b', localDate: TODAY, status: 'skipped' },
        ],
      })
    );
    const routines = summary.daily.find((m) => m.id === 'daily_routines')!;
    expect(routines).toMatchObject({ progress: 1, target: 2, done: false });
    // The duplicate log earns points once.
    expect(summary.pointsToday).toBe(POINTS.habitDone);
  });

  it('completes daily, weekly and monthly missions from logged activity', () => {
    const summary = buildMissions(
      input({
        routineRuns: [
          massage('2026-12-14'),
          massage('2026-12-15'),
          massage(TODAY),
          massage(TODAY, 'abandoned'),
          massage('2026-12-13'), // last week
        ],
        morningCheckins: [{ localDate: TODAY }],
        eveningCheckins: [{ localDate: TODAY }],
        breathingSessions: [
          { localDate: TODAY, completedAt: 1 },
          { localDate: TODAY, completedAt: null },
        ],
        photoSessions: [{ localDate: '2026-12-02' }],
      })
    );
    const byId = Object.fromEntries(allMissions(summary).map((m) => [m.id, m]));
    expect(byId.daily_massage!.done).toBe(true);
    expect(byId.daily_checkin!).toMatchObject({ progress: 2, done: true });
    expect(byId.daily_breathing!.done).toBe(true);
    expect(byId.weekly_massage!).toMatchObject({
      progress: 3,
      target: 3,
      done: true,
    });
    expect(byId.weekly_active_days!).toMatchObject({
      progress: 3,
      done: false,
    });
    expect(byId.monthly_photos!.done).toBe(true);
    expect(byId.journey_first_massage!.done).toBe(true);
    expect(summary.pointsToday).toBe(
      POINTS.massageSession + POINTS.checkin * 2 + POINTS.breathingSession
    );
    expect(summary.level.totalPoints).toBe(
      POINTS.massageSession * 4 + POINTS.checkin * 2 + POINTS.breathingSession + POINTS.photoSession
    );
  });

  it('never lowers points or progress for anything left undone', () => {
    const before = buildMissions(input({ routineRuns: [massage('2026-12-01')] }));
    const later = buildMissions(
      input({ today: '2027-03-01', routineRuns: [massage('2026-12-01')] })
    );
    expect(later.level.totalPoints).toBe(before.level.totalPoints);
    expect(later.badges.find((b) => b.id === 'first_massage')!.earned).toBe(true);
  });

  it('ignores activity dated after today', () => {
    const summary = buildMissions(input({ routineRuns: [massage('2026-12-25')] }));
    expect(summary.level.totalPoints).toBe(0);
  });

  it('awards the assessment once and earns badges at their thresholds', () => {
    const tenDays = Array.from(
      { length: 10 },
      (_, i) => `2026-12-${String(i + 1).padStart(2, '0')}`
    );
    const summary = buildMissions(
      input({
        assessmentSaved: true,
        routineRuns: tenDays.map((d) => massage(d)),
        morningCheckins: tenDays.map((localDate) => ({ localDate })),
      })
    );
    const earned = summary.badges.filter((b) => b.earned).map((b) => b.id);
    expect(earned).toEqual(
      expect.arrayContaining([
        'assessment_done',
        'first_massage',
        'massage_10',
        'checkins_10',
        'active_days_7',
      ])
    );
    expect(earned).not.toContain('massage_50');
    expect(summary.level.totalPoints).toBe(
      POINTS.assessment + 10 * POINTS.massageSession + 10 * POINTS.checkin
    );
    expect(summary.activeDays).toBe(10);
  });

  it('gives no points and no mission progress for medicines', () => {
    // Treatment logs are not part of the input at all; the only treatment
    // mission is the zero-point setup step for onboarding picks.
    const summary = buildMissions(input({ pendingTreatmentSetups: 2 }));
    const setup = summary.journey.find((m) => m.id === 'journey_treatment_setup')!;
    expect(setup).toMatchObject({
      points: 0,
      done: false,
      action: 'treatment_setup',
    });
    expect(summary.level.totalPoints).toBe(0);
    expect(buildMissions(input()).journey.map((m) => m.id)).not.toContain(
      'journey_treatment_setup'
    );
  });
});

describe('pickFeaturedMissions', () => {
  it('leads with one setup step, then open daily missions, and skips done ones', () => {
    const summary = buildMissions(input({ routineRuns: [massage(TODAY)] }));
    const featured = pickFeaturedMissions(summary, 3).map((m) => m.id);
    expect(featured[0]).toBe('journey_assessment');
    expect(featured).toEqual(['journey_assessment', 'daily_checkin', 'daily_breathing']);
    expect(featured).not.toContain('daily_massage');
  });
});

describe('weekActivityStrip', () => {
  it('returns Monday to Sunday with today and future days marked', () => {
    const strip = weekActivityStrip(input({ routineRuns: [massage('2026-12-14')] }));
    expect(strip.map((d) => d.localDate)).toEqual([
      '2026-12-14',
      '2026-12-15',
      '2026-12-16',
      '2026-12-17',
      '2026-12-18',
      '2026-12-19',
      '2026-12-20',
    ]);
    expect(strip[0]).toMatchObject({
      active: true,
      isToday: false,
      isFuture: false,
    });
    expect(strip[2]).toMatchObject({
      active: false,
      isToday: true,
      isFuture: false,
    });
    expect(strip[3]!.isFuture).toBe(true);
  });
});

describe('listPendingOnboardingPresets', () => {
  const man = { isAdult: true, sex: 'male' as const };

  it('lists onboarding picks that have no treatment yet, in pick order', () => {
    const pending = listPendingOnboardingPresets(
      ['finasteride', 'minoxidil_topical', 'finasteride'],
      [{ presetId: 'minoxidil_topical' }],
      man
    );
    expect(pending.map((p) => p.id)).toEqual(['finasteride']);
  });

  it('drops picks the user is not eligible for', () => {
    const pending = listPendingOnboardingPresets(['finasteride', 'ketoconazole_shampoo'], [], {
      isAdult: true,
      sex: 'female',
    });
    expect(pending.map((p) => p.id)).toEqual(['ketoconazole_shampoo']);
  });

  it('is empty when nothing was picked', () => {
    expect(listPendingOnboardingPresets([], [], man)).toEqual([]);
  });
});

describe('missions reminder', () => {
  const {
    DEFAULT_NOTIFICATION_SETTINGS,
    MISSION_NUDGE_REMINDER_ID,
    missionNudgeReminder,
    planReminders,
  } = jest.requireActual<typeof import('@/features/habits/reminders')>(
    '@/features/habits/reminders'
  );

  it('is off by default', () => {
    expect(DEFAULT_NOTIFICATION_SETTINGS.missionNudgeEnabled).toBe(false);
    expect(missionNudgeReminder(DEFAULT_NOTIFICATION_SETTINGS, 'Missions')).toBeNull();
  });

  it('schedules one reminder a day at the chosen time when switched on', () => {
    const settings = { ...DEFAULT_NOTIFICATION_SETTINGS, missionNudgeEnabled: true };
    const reminder = missionNudgeReminder(settings, 'Missions')!;
    const planned = planReminders([reminder], settings);
    expect(planned).toHaveLength(1);
    expect(planned[0]).toMatchObject({
      id: MISSION_NUDGE_REMINDER_ID,
      title: 'Missions',
      timeOfDay: '19:00',
      daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
      adjustedForQuietHours: false,
    });
  });

  it('moves out of quiet hours instead of firing inside them', () => {
    const settings = {
      ...DEFAULT_NOTIFICATION_SETTINGS,
      missionNudgeEnabled: true,
      missionNudgeTime: '23:00',
    };
    const planned = planReminders([missionNudgeReminder(settings, 'Missions')!], settings);
    expect(planned[0]).toMatchObject({ timeOfDay: '07:00', adjustedForQuietHours: true });
  });
});
