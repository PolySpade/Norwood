import type { IntakeSchedule } from '@/db/schema';
import { DEFAULT_NOTIFICATION_SETTINGS, planReminders } from '@/features/habits/reminders';
import { buildMonthlyReview } from '@/features/insights/insightsLogic';
import {
  intervalReminderDates,
  isTreatmentOnToday,
  treatmentSlotsForDay,
} from '@/features/treatments/treatmentSchedule';

const every10: IntakeSchedule = { kind: 'every_n_days', intervalDays: 10, times: ['20:00'] };
const treatment = { id: 't1', schedule: every10, courseStartDate: '2026-12-01' };
const log = (localDate: string) => ({ treatmentId: 't1', localDate });
const at = (hour: number, minute = 0) => new Date(2026, 11, 25, hour, minute).getTime();

describe('every-N-days treatments', () => {
  it('is due from the start date, then N days after the last log', () => {
    expect(isTreatmentOnToday(treatment, [], '2026-11-30', 1)).toBe(false);
    expect(isTreatmentOnToday(treatment, [], '2026-12-01', 2)).toBe(true);
    expect(isTreatmentOnToday(treatment, [log('2026-12-01')], '2026-12-02', 3)).toBe(false);
    expect(isTreatmentOnToday(treatment, [log('2026-12-01')], '2026-12-11', 5)).toBe(true);
  });

  it('stays due when missed, and stays listed on the day it was logged', () => {
    const logs = [log('2026-12-01')];
    expect(isTreatmentOnToday(treatment, logs, '2026-12-13', 0)).toBe(true);
    logs.push(log('2026-12-13'));
    expect(isTreatmentOnToday(treatment, logs, '2026-12-13', 0)).toBe(true);
    expect(isTreatmentOnToday(treatment, logs, '2026-12-14', 1)).toBe(false);
  });

  it('reminds from the due date, not on a fixed weekday', () => {
    expect(intervalReminderDates(treatment, 10, [log('2026-12-20')], '2026-12-25')).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-09',
      '2027-01-19',
    ]);
    expect(intervalReminderDates(treatment, 10, [log('2026-12-01')], '2026-12-25')[0]).toBe(
      '2026-12-25'
    );
  });

  it('keeps its dates in digest mode unless a weekly digest already covers them', () => {
    const item = { title: 'x', timeOfDay: '20:00', reminderEnabled: true };
    const [digest] = planReminders(
      [
        { ...item, id: 'a', daysOfWeek: [3] },
        // 30 December 2026 is a Wednesday, 31 December a Thursday.
        { ...item, id: 'b', daysOfWeek: [], dates: ['2026-12-30', '2026-12-31'] },
      ],
      { ...DEFAULT_NOTIFICATION_SETTINGS, dailyDigestEnabled: true }
    );
    expect(digest).toMatchObject({ daysOfWeek: [3], dates: ['2026-12-31'] });
  });
});

describe('several times a day', () => {
  const twice: IntakeSchedule = { kind: 'daily', times: ['08:00', '20:00'] };

  it('one log ticks off one time, and the nearest one', () => {
    expect(treatmentSlotsForDay(twice, []).map((s) => s.done)).toEqual([false, false]);
    expect(treatmentSlotsForDay(twice, [at(8, 10)]).map((s) => s.done)).toEqual([true, false]);
    expect(treatmentSlotsForDay(twice, [at(20, 5)]).map((s) => s.done)).toEqual([false, true]);
    expect(treatmentSlotsForDay(twice, [at(8), at(9)]).map((s) => s.done)).toEqual([true, true]);
  });

  it('adherence counts each scheduled time', () => {
    const days = Array.from({ length: 30 }, (_, i) => `2026-11-${String(i + 1).padStart(2, '0')}`);
    const review = (logsPerDay: number) =>
      buildMonthlyReview({
        today: '2026-11-30',
        habits: [],
        habitLogs: [],
        treatments: [{ id: 't1', name: 'Topical', scheduledDaysPerWeek: 7, timesPerDay: 2 }],
        treatmentLogs: days.flatMap((d) => Array.from({ length: logsPerDay }, () => log(d))),
        morningCheckins: [],
        eveningCheckins: [],
        scalpCheckins: [],
        breathingSessions: [],
        healthSummaries: [],
        lifeEvents: [],
        photoSessionCount: 0,
      }).adherence[0]?.percent;
    expect(review(1)).toBe(50);
    expect(review(2)).toBe(100);
    expect(review(3)).toBe(100);
  });
});
