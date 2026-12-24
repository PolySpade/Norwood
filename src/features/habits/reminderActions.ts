/**
 * Buttons on reminder notifications: Taken / Done and Snooze.
 *
 * Every button opens the app. A button that works in the background is ignored
 * by the system when the app is not running, and a medicine log must not be
 * lost that way.
 */
import {
  cancelScheduledNotificationAsync,
  dismissNotificationAsync,
  getAllScheduledNotificationsAsync,
  SchedulableTriggerInputTypes,
  scheduleNotificationAsync,
  setNotificationCategoryAsync,
  type NotificationResponse,
} from 'expo-notifications';

import { useAppStore } from '@/data/appStore';
import { isLocalDate, now, toLocalDate } from '@/db/helpers';
import {
  androidChannelFields,
  REMINDER_CATEGORIES,
} from '@/features/habits/expoNotifications';
import { parseMinutes } from '@/features/habits/reminders';
import { POINTS } from '@/features/missions/missionsLogic';
import { needsMinoxidilSpacingNotice } from '@/features/treatments/treatmentLogic';
import { treatmentSlotsForDay } from '@/features/treatments/treatmentSchedule';
import i18n from '@/i18n';

export const LOG_ACTION = 'log';
export const SNOOZE_ACTION = 'snooze';
export const SNOOZE_MINUTES = 30;

const SNOOZED_KIND = 'snoozed_reminder';
/** A tap this soon after a reminder counts for the reminder's day, even past midnight. */
const SAME_DAY_WINDOW_MS = 6 * 60 * 60 * 1000;

export interface ReminderFeedback {
  /** Already translated. */
  message: string;
  points: number;
  onUndo?: () => void;
}

/** Registers the buttons in the current app language. Safe to repeat. */
export async function registerReminderCategories(): Promise<void> {
  const button = (identifier: string, buttonTitle: string) => ({
    identifier,
    buttonTitle,
    options: { opensAppToForeground: true },
  });
  const snooze = button(
    SNOOZE_ACTION,
    i18n.t('reminderActions.snooze', { minutes: SNOOZE_MINUTES })
  );
  try {
    await setNotificationCategoryAsync(REMINDER_CATEGORIES.treatment, [
      button(LOG_ACTION, i18n.t('reminderActions.taken')),
      snooze,
    ]);
    await setNotificationCategoryAsync(REMINDER_CATEGORIES.habit, [
      button(LOG_ACTION, i18n.t('reminderActions.done')),
      snooze,
    ]);
    // Guided activities are ticked off by doing them, so they only get Snooze.
    await setNotificationCategoryAsync(REMINDER_CATEGORIES.activity, [snooze]);
  } catch {
    // Reminders still work without buttons.
  }
}

/** Splits `habit:<id>`, `treatment:<id>` or `treatment:<id>:<time index>`. */
function parseReminderId(reminderId: string) {
  const [kind, id = '', index = '0'] = reminderId.split(':');
  return { kind, id, index: Number(index) };
}

function isLogged(reminderId: string, localDate: string): boolean {
  const { kind, id, index } = parseReminderId(reminderId);
  const state = useAppStore.getState();
  if (kind === 'habit') {
    return state.habitLogs.some(
      (l) => l.habitId === id && l.localDate === localDate && l.status === 'done'
    );
  }
  const treatment = state.treatments.find((tr) => tr.id === id);
  if (!treatment || treatment.schedule.kind === 'as_directed') return false;
  const takenAt = state.treatmentLogs
    .filter((l) => l.treatmentId === id && l.localDate === localDate)
    .map((l) => l.takenAt);
  const slots = treatmentSlotsForDay(treatment.schedule, takenAt);
  const time = treatment.schedule.times[index];
  const slot =
    time === undefined ? slots[0] : slots.find((s) => s.minutesOfDay === parseMinutes(time));
  return slot?.done ?? false;
}

function isActive(reminderId: string): boolean {
  const { kind, id } = parseReminderId(reminderId);
  const state = useAppStore.getState();
  return kind === 'habit'
    ? state.habits.some((h) => h.id === id && !h.archived && h.reminderEnabled)
    : state.treatments.some(
        (tr) => tr.id === id && !tr.paused && tr.endedAt === null && tr.reminderEnabled
      );
}

/** Removes snoozed reminders for things since logged, paused or deleted. */
export async function pruneSnoozedReminders(): Promise<void> {
  try {
    for (const item of await getAllScheduledNotificationsAsync()) {
      const data = item.content?.data;
      if (data?.kind !== SNOOZED_KIND) continue;
      const reminderId = String(data.reminderId);
      if (!isActive(reminderId) || isLogged(reminderId, String(data.dueDate))) {
        await cancelScheduledNotificationAsync(item.identifier);
      }
    }
  } catch {
    // Non-fatal when native notifications are unavailable
  }
}

function logReminder(reminderId: string, localDate: string): ReminderFeedback | null {
  if (isLogged(reminderId, localDate)) return null;
  const { kind, id } = parseReminderId(reminderId);
  const state = useAppStore.getState();

  if (kind === 'habit') {
    const habit = state.habits.find((h) => h.id === id);
    if (!habit) return null;
    state.toggleHabitDone(id, localDate);
    return {
      message: i18n.t('today.toast.habitDone', { name: habit.name }),
      points: POINTS.habitDone,
      onUndo: () => {
        if (isLogged(reminderId, localDate)) {
          useAppStore.getState().toggleHabitDone(id, localDate);
        }
      },
    };
  }

  const treatment = state.treatments.find((tr) => tr.id === id);
  if (!treatment) return null;
  const takenAt = now();
  const tooClose = needsMinoxidilSpacingNotice(treatment, state.treatmentLogs, takenAt);
  state.logTreatmentTaken(id, takenAt, localDate);
  const logged = i18n.t('today.toast.treatmentLogged', { name: treatment.name });
  return {
    message: tooClose ? `${logged}. ${i18n.t('treatments.minoxidilSpacingNotice')}` : logged,
    // Medicines are logged, never scored.
    points: 0,
  };
}

/** Carries out the pressed button. Returns what to tell the user, if anything. */
export async function handleReminderResponse(
  response: NotificationResponse
): Promise<ReminderFeedback | null> {
  const { actionIdentifier, notification } = response;
  if (actionIdentifier !== LOG_ACTION && actionIdentifier !== SNOOZE_ACTION) return null;
  const { identifier, content } = notification.request;
  const data = content.data ?? {};
  const { reminderId } = data;
  if (typeof reminderId !== 'string') return null;

  const nowMs = now();
  const recent = nowMs - notification.date < SAME_DAY_WINDOW_MS;
  const dueDate =
    typeof data.dueDate === 'string' && isLocalDate(data.dueDate)
      ? data.dueDate
      : toLocalDate(new Date(notification.date));
  const localDate = recent ? dueDate : toLocalDate(new Date(nowMs));

  // Android keeps a notification on screen after one of its buttons is used.
  dismissNotificationAsync(identifier).catch(() => {});

  if (actionIdentifier === LOG_ACTION) return logReminder(reminderId, localDate);

  try {
    await scheduleNotificationAsync({
      // One snooze per reminder: snoozing again replaces it.
      identifier: `snooze_${reminderId}`,
      content: {
        title: content.title ?? '',
        ...(content.categoryIdentifier ? { categoryIdentifier: content.categoryIdentifier } : {}),
        data: { kind: SNOOZED_KIND, reminderId, dueDate: localDate },
      },
      trigger: {
        type: SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: SNOOZE_MINUTES * 60,
        ...androidChannelFields(),
      },
    });
  } catch {
    return { message: i18n.t('reminderActions.snoozeFailed'), points: 0 };
  }
  return {
    message: i18n.t('reminderActions.snoozed', { minutes: SNOOZE_MINUTES }),
    points: 0,
  };
}
