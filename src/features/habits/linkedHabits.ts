/**
 * Habits that stand for something the app can do: a guided massage, a sleep
 * or stress check-in, paced breathing, a photo session. Tapping one on Today
 * opens the real thing, and finishing the real thing ticks the habit off.
 */

export type LinkableHabit = {
  id: string;
  sourceCollection: string | null;
  sourceId: string | null;
  archived: boolean;
};

export type HabitLink =
  | { kind: 'massage'; routineId: string }
  | { kind: 'sleep_checkin' }
  | { kind: 'stress_checkin' }
  | { kind: 'breathing' }
  | { kind: 'photos' };

export function habitLink(habit: Pick<LinkableHabit, 'sourceCollection' | 'sourceId'>): HabitLink | null {
  if (!habit.sourceId) return null;
  if (habit.sourceCollection === 'massage') return { kind: 'massage', routineId: habit.sourceId };
  switch (habit.sourceId) {
    case 'sleep_checkin':
      return { kind: 'sleep_checkin' };
    case 'stress_checkin':
      return { kind: 'stress_checkin' };
    case 'paced_breathing':
      return { kind: 'breathing' };
    case 'progress_photo':
      return { kind: 'photos' };
    default:
      return null;
  }
}

function sameLink(a: HabitLink, b: HabitLink): boolean {
  if (a.kind !== b.kind) return false;
  return a.kind !== 'massage' || a.routineId === (b as { routineId: string }).routineId;
}

/** Ids of active habits linked to `link` with no done log on `localDate` yet. */
export function habitsToMarkDone(
  habits: readonly LinkableHabit[],
  habitLogs: readonly { habitId: string; localDate: string; status: string }[],
  link: HabitLink,
  localDate: string
): string[] {
  return habits
    .filter((habit) => {
      if (habit.archived) return false;
      const own = habitLink(habit);
      if (!own || !sameLink(own, link)) return false;
      return !habitLogs.some(
        (log) => log.habitId === habit.id && log.localDate === localDate && log.status === 'done'
      );
    })
    .map((habit) => habit.id);
}
