/**
 * Expo SDK 58 local notification adapter and app-wide reminder sync.
 *
 * Bridges the pure scheduler (`reminders.ts`) with `expo-notifications`
 * (`WEEKLY`, `TIME_INTERVAL`, `DATE` triggers + Android `'reminders'` channel)
 * while staying safe when native modules are absent in tests or simulators.
 */
import {
  AndroidImportance,
  cancelAllScheduledNotificationsAsync,
  cancelScheduledNotificationAsync,
  getAllScheduledNotificationsAsync,
  getPermissionsAsync,
  IosAuthorizationStatus,
  requestPermissionsAsync,
  SchedulableTriggerInputTypes,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
} from 'expo-notifications';
import { Linking, Platform } from 'react-native';

import { isLocalDate, toLocalDate } from '@/db/helpers';
import type { DayOfWeek, IntakeSchedule } from '@/db/schema';
import { HOURS_24_MS, HOURS_48_MS } from '@/features/careRoutines/careLogic';
import { habitLink } from '@/features/habits/linkedHabits';
import { formatLocalDate, parseLocalDate } from '@/features/habits/streaks';
import { intervalReminderDates } from '@/features/treatments/treatmentSchedule';

import {
  getNotificationAdapter,
  parseMinutes,
  missionNudgeReminder,
  planReminders,
  type NotificationAdapter,
  type NotificationSettings,
  type ReminderActionSet,
  type ReminderInput,
  type ScheduledReminder,
} from './reminders';

export const REMINDERS_CHANNEL_ID = 'reminders';

/** Category names may not contain `:` or `-`. The buttons are set in `reminderActions.ts`. */
export const REMINDER_CATEGORIES: Record<ReminderActionSet, string> = {
  treatment: 'treatment_reminder',
  habit: 'habit_reminder',
  activity: 'activity_reminder',
};

const ALL_DAYS: readonly DayOfWeek[] = [0, 1, 2, 3, 4, 5, 6];

/**
 * Configures foreground notification presentation safely at startup.
 */
export function setupForegroundNotificationHandler(): void {
  try {
    setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
  } catch {
    // Non-fatal in unit tests or unsupported environments
  }
}

setupForegroundNotificationHandler();

/**
 * Convert `DayOfWeek` (`0 = Sunday .. 6 = Saturday`) and `HH:MM` into an Expo
 * weekly trigger coordinate (`weekday: 1 = Sunday .. 7 = Saturday`).
 */
export function buildWeeklyTrigger(
  dayOfWeek: DayOfWeek,
  hhmm: string
): { weekday: number; hour: number; minute: number } {
  const totalMinutes = parseMinutes(hhmm);
  return {
    weekday: dayOfWeek + 1,
    hour: Math.floor(totalMinutes / 60),
    minute: totalMinutes % 60,
  };
}

/**
 * Compute 09:00 local time on `dueLocalDate` (`YYYY-MM-DD`), or `null` if
 * invalid or not strictly after `nowDate`.
 */
export function buildRefillTriggerDate(dueLocalDate: string, nowDate?: Date): Date | null {
  if (!isLocalDate(dueLocalDate)) return null;
  const [year, month, day] = dueLocalDate.split('-').map(Number) as [number, number, number];
  const triggerDate = new Date(year, month - 1, day, 9, 0, 0, 0);
  const reference = nowDate ?? new Date();
  if (triggerDate.getTime() <= reference.getTime()) return null;
  return triggerDate;
}

type PermissionStatus = Awaited<ReturnType<typeof getPermissionsAsync>>;

function isAllowed(status: PermissionStatus | null | undefined): boolean {
  const provisional = IosAuthorizationStatus?.PROVISIONAL;
  return Boolean(
    status?.granted || (provisional !== undefined && status?.ios?.status === provisional)
  );
}

/** True when the phone hides this app's notifications. False when that cannot be told. */
export async function areNotificationsBlocked(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const status = await getPermissionsAsync();
    return Boolean(status) && !isAllowed(status);
  } catch {
    return false;
  }
}

/** Asks for permission, or opens the phone's settings once it no longer lets us ask. */
export async function turnOnNotifications(): Promise<boolean> {
  try {
    const status = await getPermissionsAsync();
    if (!isAllowed(status) && status?.canAskAgain === false) {
      await Linking.openSettings();
      return false;
    }
  } catch {
    return false;
  }
  return ensureNotificationPermissions();
}

/**
 * Ensure the Android `'reminders'` channel exists and request local
 * notification permissions if not already granted.
 */
export async function ensureNotificationPermissions(): Promise<boolean> {
  try {
    if (Platform.OS === 'android') {
      await setNotificationChannelAsync(REMINDERS_CHANNEL_ID, {
        name: 'Reminders',
        // High, so a reminder and its buttons appear over the current app.
        importance: AndroidImportance.HIGH,
      });
    }

    const current = await getPermissionsAsync();
    if (isAllowed(current)) return true;

    const requested = await requestPermissionsAsync();
    return isAllowed(requested);
  } catch {
    return false;
  }
}

export function androidChannelFields(): { channelId: string } | Record<string, never> {
  return Platform.OS === 'android' ? { channelId: REMINDERS_CHANNEL_ID } : {};
}

async function replaceReminders(reminders: readonly ScheduledReminder[]): Promise<void> {
  const existing = await getAllScheduledNotificationsAsync();
  for (const item of existing) {
    if (item.content?.data?.kind === 'habit_reminder') {
      await cancelScheduledNotificationAsync(item.identifier);
    }
  }

  const nowMs = Date.now();
  for (const reminder of reminders) {
    const content = (when: { dayOfWeek?: DayOfWeek; localDate?: string }) => ({
      title: reminder.title,
      ...(reminder.isDigest
        ? {
            body: `${reminder.itemCount} ${
              reminder.itemCount === 1 ? 'routine' : 'routines'
            } scheduled today`,
          }
        : {}),
      ...(reminder.actions
        ? { categoryIdentifier: REMINDER_CATEGORIES[reminder.actions] }
        : {}),
      data: {
        kind: 'habit_reminder',
        reminderId: reminder.id,
        ...when,
        isDigest: reminder.isDigest,
      },
    });
    const totalMinutes = parseMinutes(reminder.timeOfDay);
    const hour = Math.floor(totalMinutes / 60);
    const minute = totalMinutes % 60;

    if (new Set(reminder.daysOfWeek).size === ALL_DAYS.length) {
      // One repeating request instead of seven: iOS keeps only 64 pending.
      await scheduleNotificationAsync({
        content: content({}),
        trigger: {
          type: SchedulableTriggerInputTypes.DAILY,
          hour,
          minute,
          ...androidChannelFields(),
        },
      });
    } else {
      for (const day of reminder.daysOfWeek) {
        await scheduleNotificationAsync({
          content: content({ dayOfWeek: day }),
          trigger: {
            type: SchedulableTriggerInputTypes.WEEKLY,
            ...buildWeeklyTrigger(day, reminder.timeOfDay),
            ...androidChannelFields(),
          },
        });
      }
    }

    for (const localDate of reminder.dates ?? []) {
      const date = parseLocalDate(localDate);
      date.setHours(hour, minute, 0, 0);
      if (date.getTime() <= nowMs) continue;
      await scheduleNotificationAsync({
        content: content({ localDate }),
        trigger: {
          type: SchedulableTriggerInputTypes.DATE,
          date,
          ...androidChannelFields(),
        },
      });
    }
  }
}

/** Runs replacements one at a time, so overlapping syncs cannot leave duplicates. */
let reminderQueue: Promise<void> = Promise.resolve();

export const expoNotificationAdapter: NotificationAdapter = {
  async scheduleReminders(reminders) {
    reminderQueue = reminderQueue
      .then(() => replaceReminders(reminders))
      .catch(() => {
        // Non-fatal when native notifications are unavailable
      });
    await reminderQueue;
  },

  async scheduleCountdownDone(id, title, delaySeconds) {
    if (!Number.isFinite(delaySeconds) || delaySeconds <= 0) return;
    try {
      await scheduleNotificationAsync({
        content: {
          title,
          body: 'Step timer complete',
          data: {
            kind: 'countdown_done',
            stepId: id,
          },
        },
        trigger: {
          type: SchedulableTriggerInputTypes.TIME_INTERVAL,
          seconds: Math.max(1, Math.round(delaySeconds)),
          ...androidChannelFields(),
        },
      });
    } catch {
      // Non-fatal when native notifications are unavailable
    }
  },

  async schedulePatchTestChecks(routineId, startedAtMs) {
    if (!Number.isFinite(startedAtMs)) return;
    try {
      const nowMs = Date.now();
      const checks: readonly { hours: 24 | 48; offsetMs: number; title: string }[] = [
        { hours: 24, offsetMs: HOURS_24_MS, title: '24-hour patch test check-in' },
        { hours: 48, offsetMs: HOURS_48_MS, title: '48-hour patch test check-in' },
      ];
      for (const check of checks) {
        const triggerMs = startedAtMs + check.offsetMs;
        if (triggerMs <= nowMs) continue;
        await scheduleNotificationAsync({
          content: {
            title: check.title,
            data: {
              kind: 'patch_test_check',
              routineId,
              hours: check.hours,
            },
          },
          trigger: {
            type: SchedulableTriggerInputTypes.DATE,
            date: new Date(triggerMs),
            ...androidChannelFields(),
          },
        });
      }
    } catch {
      // Non-fatal when native notifications are unavailable
    }
  },

  async scheduleRefillReminder(id, title, dueLocalDate) {
    try {
      const existing = await getAllScheduledNotificationsAsync();
      for (const item of existing) {
        if (item.content?.data?.refillId === id) {
          await cancelScheduledNotificationAsync(item.identifier);
        }
      }

      const triggerDate = buildRefillTriggerDate(dueLocalDate);
      if (!triggerDate) return;

      await scheduleNotificationAsync({
        content: {
          title,
          body: 'Supply restock reminder',
          data: {
            kind: 'refill_reminder',
            refillId: id,
            dueLocalDate,
          },
        },
        trigger: {
          type: SchedulableTriggerInputTypes.DATE,
          date: triggerDate,
          ...androidChannelFields(),
        },
      });
    } catch {
      // Non-fatal when native notifications are unavailable
    }
  },

  async cancelAll() {
    try {
      await cancelAllScheduledNotificationsAsync();
    } catch {
      // Non-fatal when native notifications are unavailable
    }
  },
};

function treatmentToReminderInputs(
  treatment: SyncAppNotificationsInput['treatments'][number],
  treatmentLogs: SyncAppNotificationsInput['treatmentLogs'],
  today: string
): ReminderInput[] {
  if (treatment.paused || treatment.endedAt !== null || !treatment.reminderEnabled) {
    return [];
  }
  const { schedule } = treatment;
  if (schedule.kind === 'as_directed') {
    return [];
  }

  const daysOfWeek =
    schedule.kind === 'daily'
      ? ALL_DAYS
      : schedule.kind === 'weekdays'
        ? schedule.days
        : [];
  const dates =
    schedule.kind === 'every_n_days'
      ? intervalReminderDates(treatment, schedule.intervalDays, treatmentLogs, today)
      : [];

  if (daysOfWeek.length === 0 && dates.length === 0) return [];

  if (schedule.times.length === 0) {
    return [
      {
        id: `treatment:${treatment.id}`,
        title: treatment.name,
        daysOfWeek,
        dates,
        timeOfDay: null,
        reminderEnabled: true,
        actions: 'treatment',
      },
    ];
  }

  return schedule.times.map((timeOfDay, index) => ({
    id:
      schedule.times.length > 1
        ? `treatment:${treatment.id}:${index}`
        : `treatment:${treatment.id}`,
    title: treatment.name,
    daysOfWeek,
    dates,
    timeOfDay,
    reminderEnabled: true,
    actions: 'treatment',
  }));
}

export interface SyncAppNotificationsInput {
  habits: readonly {
    id: string;
    name: string;
    sourceCollection?: string | null;
    sourceId?: string | null;
    daysOfWeek: readonly DayOfWeek[];
    timeOfDay: string | null;
    reminderEnabled: boolean;
    archived: boolean;
  }[];
  treatments: readonly {
    id: string;
    name: string;
    schedule: IntakeSchedule;
    courseStartDate?: string | null;
    reminderEnabled: boolean;
    paused: boolean;
    endedAt: number | null;
  }[];
  /** Needed to work out when an every-N-days treatment is next due. */
  treatmentLogs: readonly { treatmentId: string; localDate: string }[];
  refillReminders?: readonly {
    id: string;
    name: string;
    cadenceDays: number;
    lastRestockedDate: string;
    reminderEnabled: boolean;
  }[];
  notificationSettings: NotificationSettings;
  /** Translated title for the optional daily missions reminder. */
  missionNudgeTitle?: string;
  adapter?: NotificationAdapter;
  today?: string;
}

/**
 * Plans and schedules all active habit/treatment reminders plus due refill
 * reminders, returning the total number of planned/scheduled items.
 */
export async function syncAppNotifications(input: SyncAppNotificationsInput): Promise<number> {
  const adapter = input.adapter ?? getNotificationAdapter();
  const today = input.today && isLocalDate(input.today) ? input.today : toLocalDate(new Date());

  const reminderInputs: ReminderInput[] = [];
  for (const habit of input.habits) {
    if (habit.archived) continue;
    reminderInputs.push({
      id: `habit:${habit.id}`,
      title: habit.name,
      daysOfWeek: habit.daysOfWeek,
      timeOfDay: habit.timeOfDay,
      reminderEnabled: habit.reminderEnabled,
      actions: habitLink({
        sourceCollection: habit.sourceCollection ?? null,
        sourceId: habit.sourceId ?? null,
      })
        ? 'activity'
        : 'habit',
    });
  }

  for (const treatment of input.treatments) {
    reminderInputs.push(...treatmentToReminderInputs(treatment, input.treatmentLogs, today));
  }

  const missionNudge = missionNudgeReminder(
    input.notificationSettings,
    input.missionNudgeTitle ?? "Today's missions are ready when you are"
  );
  if (missionNudge) reminderInputs.push(missionNudge);

  const planned = planReminders(reminderInputs, input.notificationSettings);
  await adapter.scheduleReminders(planned);

  let scheduledRefills = 0;

  for (const refill of input.refillReminders ?? []) {
    if (!refill.reminderEnabled || !isLocalDate(refill.lastRestockedDate)) continue;
    const dueDate = parseLocalDate(refill.lastRestockedDate);
    dueDate.setDate(dueDate.getDate() + Math.max(1, Math.round(refill.cadenceDays)));
    const dueLocalDate = formatLocalDate(dueDate);
    if (dueLocalDate < today) continue;
    await adapter.scheduleRefillReminder(refill.id, refill.name, dueLocalDate);
    scheduledRefills += 1;
  }

  return planned.length + scheduledRefills;
}
