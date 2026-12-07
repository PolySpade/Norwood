/**
 * Section 12 required tests:
 * - Massage step timings sum to each routine's stated minutes; region rotation cycles.
 * - Safe evidence sheet excludes force numbers, device brand names, rpm, and redness.
 * - Forgiving streaks allow 1 missed day per week and break on 2+ missed days.
 * - Reminder scheduler respects overnight quiet hours and daily digest mode.
 */
import { getContent } from '@/content';
import {
  DEFAULT_NOTIFICATION_SETTINGS,
  isInQuietHours,
  planReminders,
} from '@/features/habits/reminders';
import { calculateForgivingStreak } from '@/features/habits/streaks';
import {
  buildMassageSession,
  buildSafeMassageEvidenceSheet,
  getSafePressureGuidance,
  nextRotationRegion,
  ROTATION_REGIONS,
  summarizeMassageTracking,
} from '@/features/routines/massagePlayer';

describe('Massage step timings and region rotation', () => {
  const routines = getContent().massage.routines;

  it.each(routines.map((r) => [r.id, r.minutes]))(
    '%s step timings sum exactly to %d minutes',
    (id, minutes) => {
      const session = buildMassageSession(id, 0);
      expect(session).not.toBeNull();
      expect(session!.totalSeconds).toBe(minutes * 60);
    }
  );

  it('cycles region rotation deterministically across all three scalp regions', () => {
    const cycle = [0, 1, 2, 3, 4, 5].map((n) => nextRotationRegion(n));
    expect(cycle).toEqual([
      ROTATION_REGIONS[0],
      ROTATION_REGIONS[1],
      ROTATION_REGIONS[2],
      ROTATION_REGIONS[0],
      ROTATION_REGIONS[1],
      ROTATION_REGIONS[2],
    ]);

    const s0 = buildMassageSession('ssm_starter', 0)!;
    const s1 = buildMassageSession('ssm_starter', 1)!;
    const s2 = buildMassageSession('ssm_starter', 2)!;
    expect(s0.regionOfTheDay).toBe('frontal_temporal');
    expect(s1.regionOfTheDay).toBe('vertex');
    expect(s2.regionOfTheDay).toBe('sides_back');
    expect(s1.steps[1]?.zoneId).toBe('vertex');
  });

  it('offers plain 4-minute device timer mode for daily_4', () => {
    const device = buildMassageSession('daily_4', 0, { deviceMode: true })!;
    expect(device.steps).toHaveLength(1);
    expect(device.steps[0]?.seconds).toBe(240);
    expect(device.totalSeconds).toBe(240);
  });

  it('keeps safe pressure wording and evidence sheet free of force numbers, rpm, brands and redness', () => {
    const pressure = getSafePressureGuidance();
    expect(pressure).toBe('Firm but comfortable, never painful.');
    expect(pressure).not.toMatch(/lb|rpm|panasonic|redness/i);

    for (const r of routines) {
      const sheet = buildSafeMassageEvidenceSheet(r.id)!;
      const blob = JSON.stringify(sheet);
      expect(blob).not.toMatch(/panasonic|170\s*rpm|5-10\s*lb|10-20\s*lb|redness/i);
    }
  });

  it('summarizes massage tracking neutrally (sessions this week, streak, total hours)', () => {
    const stats = summarizeMassageTracking(
      [
        { localDate: '2026-12-01', durationSeconds: 600 },
        { localDate: '2026-12-02', durationSeconds: 1200 },
        { localDate: '2026-12-03', durationSeconds: 1800 },
      ],
      '2026-12-03'
    );
    expect(stats.sessionsThisWeek).toBe(3);
    expect(stats.streak).toBe(3);
    expect(stats.totalHours).toBe(1);
  });
});

describe('Forgiving streak rule (1 missed day per week)', () => {
  it('keeps streak alive when 1 day in a week is missed', () => {
    // Week of Mon 2026-11-30 .. Sun 2026-12-06: missed Wed 2026-12-02 only
    const result = calculateForgivingStreak({
      completedDates: ['2026-11-30', '2026-12-01', '2026-12-03', '2026-12-04'],
      today: '2026-12-04',
    });
    expect(result.currentStreak).toBe(4);
    expect(result.forgivenMissesThisWeek).toBe(1);
  });

  it('breaks streak when 2 days in the same week are missed', () => {
    // Missed Tue 2026-12-01 and Wed 2026-12-02
    const result = calculateForgivingStreak({
      completedDates: ['2026-11-30', '2026-12-03', '2026-12-04'],
      today: '2026-12-04',
    });
    expect(result.currentStreak).toBe(2);
  });
});

describe('Reminder scheduler (quiet hours & daily digest)', () => {
  it('shifts reminders inside overnight quiet hours to quietHoursEnd', () => {
    expect(isInQuietHours('23:30', '22:00', '07:00')).toBe(true);
    expect(isInQuietHours('06:15', '22:00', '07:00')).toBe(true);
    expect(isInQuietHours('09:00', '22:00', '07:00')).toBe(false);

    const planned = planReminders(
      [
        {
          id: 'h1',
          title: 'Evening massage',
          daysOfWeek: [1, 2, 3],
          timeOfDay: '23:00',
          reminderEnabled: true,
        },
      ],
      DEFAULT_NOTIFICATION_SETTINGS
    );
    expect(planned).toHaveLength(1);
    expect(planned[0]?.timeOfDay).toBe('07:00');
    expect(planned[0]?.adjustedForQuietHours).toBe(true);
  });

  it('collapses all reminders into a single daily digest when enabled', () => {
    const planned = planReminders(
      [
        { id: 'h1', title: 'A', daysOfWeek: [1, 3], timeOfDay: '08:00', reminderEnabled: true },
        { id: 'h2', title: 'B', daysOfWeek: [2, 4], timeOfDay: '20:00', reminderEnabled: true },
      ],
      { ...DEFAULT_NOTIFICATION_SETTINGS, dailyDigestEnabled: true, dailyDigestTime: '08:30' }
    );
    expect(planned).toHaveLength(1);
    expect(planned[0]?.isDigest).toBe(true);
    expect(planned[0]?.itemCount).toBe(2);
    expect(planned[0]?.daysOfWeek).toEqual([1, 2, 3, 4]);
  });
});
