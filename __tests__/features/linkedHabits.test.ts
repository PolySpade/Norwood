/**
 * Habits linked to a real activity are ticked off when the activity is logged.
 */
import { initialAppSnapshot, useAppStore } from '@/data/appStore';
import { habitLink, habitsToMarkDone } from '@/features/habits/linkedHabits';
import { summarizeToday } from '@/features/today/todaySummary';

const TODAY = '2026-12-16';

beforeEach(() => {
  useAppStore.setState(initialAppSnapshot());
});

function addHabit(sourceCollection: string | null, sourceId: string | null) {
  return useAppStore.getState().addHabit({
    sourceKind: sourceId ? 'database' : 'user',
    sourceCollection,
    sourceId,
    name: sourceId ?? 'Drink water',
  });
}

const doneIds = () =>
  useAppStore
    .getState()
    .habitLogs.filter((l) => l.localDate === TODAY && l.status === 'done')
    .map((l) => l.habitId);

describe('habitLink', () => {
  it('recognises the habits that stand for an in-app activity', () => {
    expect(habitLink({ sourceCollection: 'massage', sourceId: 'daily_4' })).toEqual({
      kind: 'massage',
      routineId: 'daily_4',
    });
    expect(habitLink({ sourceCollection: 'routine_templates', sourceId: 'sleep_checkin' })).toEqual(
      { kind: 'sleep_checkin' }
    );
    expect(habitLink({ sourceCollection: null, sourceId: 'progress_photo' })).toEqual({
      kind: 'photos',
    });
    expect(habitLink({ sourceCollection: null, sourceId: null })).toBeNull();
    expect(habitLink({ sourceCollection: 'interventions', sourceId: 'rosemary_oil' })).toBeNull();
  });
});

describe('habitsToMarkDone', () => {
  it('skips archived habits, other links and habits already done', () => {
    const habits = [
      { id: 'a', sourceCollection: 'massage', sourceId: 'daily_4', archived: false },
      { id: 'b', sourceCollection: 'massage', sourceId: 'full', archived: false },
      { id: 'c', sourceCollection: 'massage', sourceId: 'daily_4', archived: true },
      { id: 'd', sourceCollection: 'massage', sourceId: 'daily_4', archived: false },
    ];
    const logs = [{ habitId: 'd', localDate: TODAY, status: 'done' }];
    expect(habitsToMarkDone(habits, logs, { kind: 'massage', routineId: 'daily_4' }, TODAY)).toEqual(
      ['a']
    );
  });
});

describe('store: logging an activity ticks its habit', () => {
  it('marks the sleep and stress check-in habits done, once', () => {
    const sleep = addHabit('routine_templates', 'sleep_checkin');
    const stress = addHabit('routine_templates', 'stress_checkin');
    const plain = addHabit(null, null);

    useAppStore.getState().logMorningCheckin(4, TODAY);
    expect(doneIds()).toEqual([sleep.id]);

    useAppStore.getState().logMorningCheckin(5, TODAY);
    useAppStore.getState().logEveningCheckin(2, [], TODAY);
    expect(doneIds().sort()).toEqual([sleep.id, stress.id].sort());
    expect(doneIds()).not.toContain(plain.id);
  });

  it('marks a massage habit done only for a completed run of the same routine', () => {
    const habit = addHabit('massage', 'daily_4');
    const run = {
      routineKind: 'massage' as const,
      routineId: 'daily_4',
      localDate: TODAY,
      regionId: null,
      durationSeconds: 240,
      startedAt: 1,
      completedAt: 2,
      stressBefore: null,
      stressAfter: null,
    };
    useAppStore.getState().logRoutineRun({ ...run, status: 'abandoned', completedAt: null });
    useAppStore.getState().logRoutineRun({ ...run, routineId: 'other', status: 'completed' });
    expect(doneIds()).toEqual([]);
    useAppStore.getState().logRoutineRun({ ...run, status: 'completed' });
    expect(doneIds()).toEqual([habit.id]);
  });

  it('marks the photo habit done when a photo session is saved', () => {
    const habit = addHabit('routine_templates', 'progress_photo');
    useAppStore.getState().createPhotoSession([], null, TODAY);
    expect(doneIds()).toEqual([habit.id]);
  });
});

describe('summarizeToday', () => {
  it('splits the timeline into up next and done today', () => {
    const summary = summarizeToday({
      routinesPlanned: 2,
      routinesDone: 1,
      massageMinutesPlanned: 0,
      massageMinutesDone: 0,
      checkInsPlanned: 0,
      checkInsDone: 0,
      timeline: [
        { id: 'habit:a', title: 'A', kind: 'habit', minutesOfDay: 600, done: true },
        { id: 'habit:b', title: 'B', kind: 'habit', minutesOfDay: 480, done: false },
      ],
    });
    expect(summary.upNext.map((i) => i.id)).toEqual(['habit:b']);
    expect(summary.doneToday.map((i) => i.id)).toEqual(['habit:a']);
  });
});
