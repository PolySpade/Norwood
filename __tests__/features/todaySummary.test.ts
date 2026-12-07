import {
  EMPTY_TODAY_INPUT,
  greetingPeriod,
  summarizeToday,
  timeOfDay,
  type TodayInput,
} from '@/features/today/todaySummary';

const POPULATED: TodayInput = {
  routinesPlanned: 4,
  routinesDone: 1,
  massageMinutesPlanned: 20,
  massageMinutesDone: 12,
  checkInsPlanned: 2,
  checkInsDone: 1,
  timeline: [
    { id: 'c', title: 'Evening check-in', kind: 'checkin', minutesOfDay: 21 * 60, done: false },
    { id: 'a', title: 'Morning check-in', kind: 'checkin', minutesOfDay: 7 * 60, done: true },
    { id: 'b', title: 'Massage', kind: 'massage', minutesOfDay: 8 * 60 + 30, done: false },
  ],
};

describe('summarizeToday', () => {
  it('gives zeros and an empty state for the empty input', () => {
    const summary = summarizeToday(EMPTY_TODAY_INPUT);
    expect(summary.isEmpty).toBe(true);
    expect(summary.routines).toEqual({ done: 0, planned: 0, fraction: 0, percent: 0 });
    expect(summary.massageMinutes).toEqual({ done: 0, planned: 0, fraction: 0 });
    expect(summary.checkIns).toEqual({ done: 0, planned: 0, fraction: 0 });
    expect(summary.upNext).toEqual([]);
  });

  it('computes fractions and the percentage', () => {
    const summary = summarizeToday(POPULATED);
    expect(summary.isEmpty).toBe(false);
    expect(summary.routines).toEqual({ done: 1, planned: 4, fraction: 0.25, percent: 25 });
    expect(summary.massageMinutes.fraction).toBeCloseTo(0.6);
    expect(summary.checkIns.fraction).toBe(0.5);
  });

  it('lists only unfinished items, earliest first', () => {
    expect(summarizeToday(POPULATED).upNext.map((item) => item.id)).toEqual(['b', 'c']);
  });

  it('never divides by zero and clamps overshoot to 1', () => {
    const summary = summarizeToday({
      ...EMPTY_TODAY_INPUT,
      routinesDone: 3,
      routinesPlanned: 0,
      massageMinutesDone: 30,
      massageMinutesPlanned: 20,
    });
    expect(summary.routines.fraction).toBe(0);
    expect(summary.massageMinutes.fraction).toBe(1);
    expect(summary.isEmpty).toBe(false);
  });

  it('treats negative, fractional and non-finite counts as safe whole numbers', () => {
    const summary = summarizeToday({
      ...EMPTY_TODAY_INPUT,
      routinesDone: -2,
      routinesPlanned: Number.NaN,
      checkInsDone: 1.9,
      checkInsPlanned: 2,
      timeline: [{ id: 'x', title: 'Late', kind: 'habit', minutesOfDay: 5000, done: false }],
    });
    expect(summary.routines).toMatchObject({ done: 0, planned: 0, fraction: 0 });
    expect(summary.checkIns).toMatchObject({ done: 1, planned: 2, fraction: 0.5 });
    expect(summary.upNext[0].minutesOfDay).toBe(1439);
  });

  it('does not mutate its input', () => {
    const before = JSON.stringify(POPULATED);
    summarizeToday(POPULATED);
    expect(JSON.stringify(POPULATED)).toBe(before);
  });
});

describe('greetingPeriod', () => {
  it.each([
    [5, 'morning'],
    [11, 'morning'],
    [12, 'afternoon'],
    [17, 'afternoon'],
    [18, 'evening'],
    [23, 'evening'],
    [3, 'evening'],
  ] as const)('hour %i is %s', (hour, expected) => {
    expect(greetingPeriod(new Date(2026, 10, 27, hour, 15))).toBe(expected);
  });
});

describe('timeOfDay', () => {
  it('maps minutes since midnight to a clock time', () => {
    const time = timeOfDay(8 * 60 + 30);
    expect([time.getHours(), time.getMinutes()]).toEqual([8, 30]);
  });
});
