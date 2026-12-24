/**
 * Reminder scheduling, quiet hours and single daily digest (master prompt 5.1).
 *
 * Pure scheduler + pluggable NotificationAdapter so local notifications work
 * cleanly on device and remain deterministically testable in Node/Jest.
 */
import type { DayOfWeek } from '@/db/schema';

import { parseLocalDate } from './streaks';

export interface NotificationSettings {
  /** Local `HH:MM` when quiet hours begin (e.g. `22:00`). */
  quietHoursStart: string;
  /** Local `HH:MM` when quiet hours end (e.g. `07:00`). */
  quietHoursEnd: string;
  /** When true, per-habit reminders collapse into one daily digest notification. */
  dailyDigestEnabled: boolean;
  /** Local `HH:MM` for the daily digest (e.g. `08:30`). */
  dailyDigestTime: string;
  /** One optional daily reminder that today's missions are waiting. Off by default. */
  missionNudgeEnabled: boolean;
  /** Local `HH:MM` for the missions reminder. */
  missionNudgeTime: string;
}

export const MISSION_NUDGE_REMINDER_ID = 'missions:daily';
export const MISSION_NUDGE_TIMES = ['12:30', '19:00', '21:00'] as const;

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  quietHoursStart: '22:00',
  quietHoursEnd: '07:00',
  dailyDigestEnabled: false,
  dailyDigestTime: '08:30',
  missionNudgeEnabled: false,
  missionNudgeTime: '19:00',
};

/**
 * The missions reminder as a reminder input, or null when it is switched off.
 * It goes through `planReminders`, so quiet hours and the daily digest apply.
 */
export function missionNudgeReminder(
  settings: NotificationSettings,
  title: string
): ReminderInput | null {
  if (!settings.missionNudgeEnabled) return null;
  return {
    id: MISSION_NUDGE_REMINDER_ID,
    title,
    daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
    timeOfDay: settings.missionNudgeTime,
    reminderEnabled: true,
  };
}

/** Which buttons a reminder notification shows. */
export type ReminderActionSet = 'treatment' | 'habit' | 'activity';

export interface ReminderInput {
  id: string;
  title: string;
  daysOfWeek: readonly DayOfWeek[];
  /** Local `HH:MM`, or null for anytime. */
  timeOfDay: string | null;
  reminderEnabled: boolean;
  /** One-off local dates (`YYYY-MM-DD`), for schedules that do not repeat weekly. */
  dates?: readonly string[];
  /** Left out for reminders without buttons. */
  actions?: ReminderActionSet;
}

export interface ScheduledReminder {
  id: string;
  title: string;
  daysOfWeek: readonly DayOfWeek[];
  /** One-off local dates, in addition to `daysOfWeek`. */
  dates?: readonly string[];
  /** Effective local `HH:MM` after quiet hours / digest rules. */
  timeOfDay: string;
  adjustedForQuietHours: boolean;
  isDigest: boolean;
  itemCount: number;
  actions?: ReminderActionSet;
}

export function parseMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  if (h === undefined || m === undefined || Number.isNaN(h) || Number.isNaN(m)) return 0;
  return Math.max(0, Math.min(1439, h * 60 + m));
}

export function formatMinutes(totalMinutes: number): string {
  const clamped = ((Math.floor(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** True when `timeOfDay` falls within `[quietStart, quietEnd)`, handling overnight spans. */
export function isInQuietHours(
  timeOfDay: string,
  quietStart: string,
  quietEnd: string
): boolean {
  const t = parseMinutes(timeOfDay);
  const start = parseMinutes(quietStart);
  const end = parseMinutes(quietEnd);
  if (start === end) return false;
  if (start < end) {
    return t >= start && t < end;
  }
  // Overnight quiet hours (e.g. 22:00 -> 07:00).
  return t >= start || t < end;
}

/**
 * Compute the reminders to schedule given a list of enabled habits/treatments
 * and the user's quiet-hours / daily-digest preferences.
 */
export function planReminders(
  inputs: readonly ReminderInput[],
  settings: NotificationSettings
): ScheduledReminder[] {
  const active = inputs.filter(
    (item) => item.reminderEnabled && (item.daysOfWeek.length > 0 || (item.dates?.length ?? 0) > 0)
  );
  if (active.length === 0) return [];

  if (settings.dailyDigestEnabled) {
    const allDays = Array.from(new Set(active.flatMap((i) => i.daysOfWeek))).sort((a, b) => a - b);
    // One-off dates already covered by a weekly digest day need no second digest.
    const extraDates = [...new Set(active.flatMap((i) => i.dates ?? []))]
      .filter((date) => !allDays.some((day) => day === parseLocalDate(date).getDay()))
      .sort();
    const inQuiet = isInQuietHours(
      settings.dailyDigestTime,
      settings.quietHoursStart,
      settings.quietHoursEnd
    );
    return [
      {
        id: 'daily-digest',
        title: 'Daily routine summary',
        daysOfWeek: allDays,
        ...(extraDates.length > 0 ? { dates: extraDates } : {}),
        timeOfDay: inQuiet ? settings.quietHoursEnd : settings.dailyDigestTime,
        adjustedForQuietHours: inQuiet,
        isDigest: true,
        itemCount: active.length,
      },
    ];
  }

  return active
    .filter((item): item is ReminderInput & { timeOfDay: string } => item.timeOfDay !== null)
    .map((item) => {
      const inQuiet = isInQuietHours(
        item.timeOfDay,
        settings.quietHoursStart,
        settings.quietHoursEnd
      );
      return {
        id: item.id,
        title: item.title,
        daysOfWeek: [...item.daysOfWeek].sort((a, b) => a - b),
        ...(item.dates && item.dates.length > 0 ? { dates: item.dates } : {}),
        ...(item.actions ? { actions: item.actions } : {}),
        timeOfDay: inQuiet ? settings.quietHoursEnd : item.timeOfDay,
        adjustedForQuietHours: inQuiet,
        isDigest: false,
        itemCount: 1,
      };
    });
}

export interface NotificationAdapter {
  scheduleReminders(reminders: readonly ScheduledReminder[]): Promise<void>;
  scheduleCountdownDone(id: string, title: string, delaySeconds: number): Promise<void>;
  schedulePatchTestChecks(routineId: string, startedAtMs: number): Promise<void>;
  scheduleRefillReminder(id: string, title: string, dueLocalDate: string): Promise<void>;
  cancelAll(): Promise<void>;
}

/** Safe in-memory/no-op default adapter used when native notifications are not linked. */
export const noopNotificationAdapter: NotificationAdapter = {
  async scheduleReminders() {},
  async scheduleCountdownDone() {},
  async schedulePatchTestChecks() {},
  async scheduleRefillReminder() {},
  async cancelAll() {},
};

let activeNotificationAdapter: NotificationAdapter = noopNotificationAdapter;

export function getNotificationAdapter(): NotificationAdapter {
  return activeNotificationAdapter;
}

export function setNotificationAdapter(adapter: NotificationAdapter): void {
  activeNotificationAdapter = adapter;
}
