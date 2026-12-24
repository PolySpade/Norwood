/** Taken / Done and Snooze buttons on reminder notifications. */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import { createElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import i18n from '@/i18n';
import { initialAppSnapshot, useAppStore } from '@/data/appStore';
import { toLocalDate } from '@/db/helpers';
import { expoNotificationAdapter, syncAppNotifications } from '@/features/habits/expoNotifications';
import {
  handleReminderResponse,
  LOG_ACTION,
  pruneSnoozedReminders,
  registerReminderCategories,
  SNOOZE_ACTION,
} from '@/features/habits/reminderActions';
import { ReminderActionsHost } from '@/features/habits/ReminderActionsHost';
import { DEFAULT_NOTIFICATION_SETTINGS } from '@/features/habits/reminders';

type Pending = { identifier: string; content: { data: Record<string, unknown> } };
const mockPending = new Map<string, Pending>();
const mockCategories = new Map<string, { identifier: string; buttonTitle: string }[]>();
let mockLaunchTap: unknown = null;
let mockListener: ((response: unknown) => void) | null = null;
let mockNextId = 0;

jest.mock('expo-notifications', () => ({
  SchedulableTriggerInputTypes: {
    DAILY: 'daily',
    WEEKLY: 'weekly',
    DATE: 'date',
    TIME_INTERVAL: 'timeInterval',
  },
  AndroidImportance: { DEFAULT: 5 },
  setNotificationHandler: jest.fn(),
  setNotificationCategoryAsync: jest.fn(async (id: string, actions: never) => {
    mockCategories.set(id, actions);
  }),
  getAllScheduledNotificationsAsync: jest.fn(async () => [...mockPending.values()]),
  scheduleNotificationAsync: jest.fn(async (request: Pending) => {
    const identifier = request.identifier ?? `n${(mockNextId += 1)}`;
    mockPending.set(identifier, { ...request, identifier });
    return identifier;
  }),
  cancelScheduledNotificationAsync: jest.fn(async (id: string) => void mockPending.delete(id)),
  dismissNotificationAsync: jest.fn(async () => {}),
  addNotificationResponseReceivedListener: jest.fn((listener: never) => {
    mockListener = listener;
    return { remove: jest.fn() };
  }),
  getLastNotificationResponse: jest.fn(() => mockLaunchTap),
  clearLastNotificationResponse: jest.fn(),
}));

const store = () => useAppStore.getState();
const at = (day: number, hour: number, minute = 0) =>
  new Date(2026, 11, day, hour, minute).getTime();

function tap(
  reminderId: string,
  action: string,
  date: number,
  data: Record<string, unknown> = {}
): Notifications.NotificationResponse {
  return {
    actionIdentifier: action,
    notification: {
      date,
      request: {
        identifier: 'shown',
        content: {
          title: 'My topical',
          categoryIdentifier: 'treatment_reminder',
          data: { kind: 'habit_reminder', reminderId, ...data },
        },
      },
    },
  } as unknown as Notifications.NotificationResponse;
}

function addTopical(presetId = 'generic_twice_daily_topical') {
  if (presetId === 'minoxidil_topical') {
    useAppStore.setState({ onboarding: { ...store().onboarding, isAdult: true } });
  }
  return store().addTreatment({
    presetId,
    name: 'My topical',
    schedule: { kind: 'daily', times: ['08:00', '20:00'] },
    gateConfirmed: true,
  }).treatment!;
}

const addHabit = (sourceId?: string) =>
  store().addHabit({
    sourceKind: sourceId ? 'database' : 'user',
    sourceId,
    name: sourceId ?? 'My habit',
    timeOfDay: '09:00',
    reminderEnabled: true,
  } as Parameters<ReturnType<typeof store>['addHabit']>[0]);

const freeze = (ms: number) => jest.spyOn(Date, 'now').mockReturnValue(ms);

beforeEach(() => {
  mockPending.clear();
  mockCategories.clear();
  mockLaunchTap = null;
  mockListener = null;
  jest.clearAllMocks();
  useAppStore.setState(initialAppSnapshot());
});
afterEach(() => jest.restoreAllMocks());

describe('which buttons a reminder gets', () => {
  it('offers Taken, Done or only Snooze, and none on the digest', async () => {
    addTopical();
    addHabit();
    addHabit('progress_photo');
    const sync = (dailyDigestEnabled: boolean) =>
      syncAppNotifications({
        ...store(),
        notificationSettings: { ...DEFAULT_NOTIFICATION_SETTINGS, dailyDigestEnabled },
        adapter: expoNotificationAdapter,
      });
    const categories = () =>
      [...mockPending.values()].map(
        (p) => (p.content as { categoryIdentifier?: string }).categoryIdentifier
      );

    await sync(false);
    expect(categories().sort()).toEqual([
      'activity_reminder',
      'habit_reminder',
      'treatment_reminder',
      'treatment_reminder',
    ]);
    await sync(true);
    expect(categories()).toEqual([undefined]);

    await registerReminderCategories();
    const titles = (id: string) => mockCategories.get(id)?.map((a) => a.buttonTitle);
    expect(titles('treatment_reminder')).toEqual(['Taken', 'Snooze 30 min']);
    expect(titles('habit_reminder')).toEqual(['Done', 'Snooze 30 min']);
    expect(titles('activity_reminder')).toEqual(['Snooze 30 min']);
  });
});

describe('Taken and Done', () => {
  it('logs a treatment once, for the right time of day', async () => {
    const { id } = addTopical();
    freeze(at(25, 8, 5));
    const press = () => handleReminderResponse(tap(`treatment:${id}:0`, LOG_ACTION, at(25, 8)));
    expect(await press()).toMatchObject({ message: 'Logged: My topical', points: 0 });
    expect(await press()).toBeNull();
    expect(store().treatmentLogs).toHaveLength(1);
    expect(store().treatmentLogs[0]).toMatchObject({ treatmentId: id, localDate: '2026-12-25' });
    expect(Notifications.dismissNotificationAsync).toHaveBeenCalledWith('shown');
  });

  it('still shows the minoxidil spacing notice', async () => {
    const { id } = addTopical('minoxidil_topical');
    store().logTreatmentTaken(id, at(25, 15), '2026-12-25');
    freeze(at(25, 20));
    store().logTreatmentTaken(id, at(24, 8), '2026-12-24');
    const result = await handleReminderResponse(tap(`treatment:${id}:0`, LOG_ACTION, at(25, 19)));
    expect(result?.message).toContain('12 hours apart');
  });

  it('counts for the reminder day just after midnight, and for today when tapped late', async () => {
    const { id } = addHabit();
    freeze(at(26, 0, 30));
    await handleReminderResponse(tap(`habit:${id}`, LOG_ACTION, at(25, 23)));
    freeze(at(27, 10));
    await handleReminderResponse(tap(`habit:${id}`, LOG_ACTION, at(25, 23)));
    expect(store().habitLogs.map((l) => l.localDate)).toEqual(['2026-12-25', '2026-12-27']);
  });

  it('undoes a habit, and ignores plain taps and deleted items', async () => {
    const { id } = addHabit();
    const result = await handleReminderResponse(tap(`habit:${id}`, LOG_ACTION, Date.now()));
    expect(store().habitLogs).toHaveLength(1);
    result?.onUndo?.();
    result?.onUndo?.();
    expect(store().habitLogs).toHaveLength(0);

    expect(await handleReminderResponse(tap(`habit:${id}`, 'default', Date.now()))).toBeNull();
    expect(await handleReminderResponse(tap('habit:gone', LOG_ACTION, Date.now()))).toBeNull();
    expect(await handleReminderResponse(tap('treatment:gone', LOG_ACTION, Date.now()))).toBeNull();
    expect(store().habitLogs).toHaveLength(0);
    expect(store().treatmentLogs).toHaveLength(0);
  });
});

describe('Snooze', () => {
  it('reminds again in 30 minutes, once, and survives the regular re-sync', async () => {
    const { id } = addTopical();
    const press = () =>
      handleReminderResponse(tap(`treatment:${id}:0`, SNOOZE_ACTION, Date.now()));
    expect((await press())?.message).toBe('Reminder snoozed for 30 minutes');
    await press();
    await syncAppNotifications({ ...store(), adapter: expoNotificationAdapter });

    const snoozes = [...mockPending.values()].filter(
      (p) => p.content.data.kind === 'snoozed_reminder'
    );
    expect(snoozes).toHaveLength(1);
    expect(snoozes[0]).toMatchObject({
      content: { title: 'My topical', categoryIdentifier: 'treatment_reminder' },
      trigger: { type: 'timeInterval', seconds: 1800 },
    });
    expect(store().treatmentLogs).toHaveLength(0);
  });

  it('drops the snoozed reminder once logged or paused, but not before', async () => {
    const { id } = addTopical();
    const noon = new Date();
    noon.setHours(8, 5, 0, 0);
    freeze(noon.getTime());
    const snooze = () =>
      handleReminderResponse(tap(`treatment:${id}:0`, SNOOZE_ACTION, noon.getTime()));

    await snooze();
    await pruneSnoozedReminders();
    expect(mockPending.size).toBe(1);
    store().logTreatmentTaken(id, noon.getTime(), toLocalDate(noon));
    await pruneSnoozedReminders();
    expect(mockPending.size).toBe(0);

    useAppStore.setState({ treatmentLogs: [] });
    await snooze();
    store().setTreatmentPaused(id, true);
    await pruneSnoozedReminders();
    expect(mockPending.size).toBe(0);
  });
});

describe('ReminderActionsHost', () => {
  const show = () =>
    render(
      createElement(
        SafeAreaProvider,
        {
          initialMetrics: {
            frame: { x: 0, y: 0, width: 390, height: 844 },
            insets: { top: 47, left: 0, right: 0, bottom: 34 },
          },
        },
        createElement(ReminderActionsHost)
      )
    );

  it('handles the tap that launched the app once, even if it is also sent as an event', async () => {
    const { id } = addHabit();
    mockLaunchTap = tap(`habit:${id}`, LOG_ACTION, Date.now());
    await show();
    await waitFor(() => expect(screen.getByTestId('reminder-toast')).toBeTruthy());
    await act(async () => mockListener?.(mockLaunchTap));
    expect(store().habitLogs).toHaveLength(1);
    expect(Notifications.clearLastNotificationResponse).toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('reminder-toast-undo'));
    expect(store().habitLogs).toHaveLength(0);
  });

  it('renames the buttons when the language changes', async () => {
    await show();
    await waitFor(() => expect(mockCategories.size).toBe(3));
    await act(async () => void (await i18n.changeLanguage('fil')));
    await waitFor(() =>
      expect(mockCategories.get('habit_reminder')?.[0]?.buttonTitle).toBe('Tapos na')
    );
    await act(async () => void (await i18n.changeLanguage('en')));
  });
});
