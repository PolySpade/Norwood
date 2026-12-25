import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { createElement, type ReactElement } from 'react';
import { Linking, Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import '@/i18n';
import CareRoutinePlayerScreen from '@/app/care/[id]';
import {
  clearContentOverride,
  getContent,
  setContentOverride,
  setRemoteFlagOverrides,
} from '@/content';
import { initialAppSnapshot, useAppStore } from '@/data/appStore';
import {
  buildRefillTriggerDate,
  buildWeeklyTrigger,
  areNotificationsBlocked,
  ensureNotificationPermissions,
  expoNotificationAdapter,
  setupForegroundNotificationHandler,
  syncAppNotifications,
  turnOnNotifications,
} from '@/features/habits/expoNotifications';
import {
  DEFAULT_NOTIFICATION_SETTINGS,
  noopNotificationAdapter,
  setNotificationAdapter,
  type NotificationAdapter,
} from '@/features/habits/reminders';
import { MassagePlayerView } from '@/features/routines/MassagePlayerView';
import { MassageRoutineDetailView } from '@/features/routines/MassageRoutineDetailView';
import { getMassageRoutineDetail } from '@/features/routines/massageRoutineDetail';
import * as playerFeedback from '@/features/routines/playerFeedback';
import {
  TechniqueIllustration,
  type TechniqueId,
} from '@/features/routines/TechniqueIllustration';

import { flaggedDb } from '../../test-utils/flaggedContent';

import * as Notifications from 'expo-notifications';

jest.mock('expo-notifications', () => ({
  SchedulableTriggerInputTypes: {
    CALENDAR: 'calendar',
    DAILY: 'daily',
    WEEKLY: 'weekly',
    MONTHLY: 'monthly',
    YEARLY: 'yearly',
    DATE: 'date',
    TIME_INTERVAL: 'timeInterval',
  },
  AndroidImportance: {
    HIGH: 6,
  },
  IosAuthorizationStatus: {
    PROVISIONAL: 3,
  },
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  getAllScheduledNotificationsAsync: jest.fn(),
  scheduleNotificationAsync: jest.fn(),
  cancelScheduledNotificationAsync: jest.fn(),
  cancelAllScheduledNotificationsAsync: jest.fn(),
}));

const mockSetNotificationHandler = Notifications.setNotificationHandler as jest.Mock;
const mockSetNotificationChannelAsync = Notifications.setNotificationChannelAsync as jest.Mock;
const mockGetPermissionsAsync = Notifications.getPermissionsAsync as jest.Mock;
const mockRequestPermissionsAsync = Notifications.requestPermissionsAsync as jest.Mock;
const mockGetAllScheduledNotificationsAsync =
  Notifications.getAllScheduledNotificationsAsync as jest.Mock;
const mockScheduleNotificationAsync = Notifications.scheduleNotificationAsync as jest.Mock;
const mockCancelScheduledNotificationAsync =
  Notifications.cancelScheduledNotificationAsync as jest.Mock;
const mockCancelAllScheduledNotificationsAsync =
  Notifications.cancelAllScheduledNotificationsAsync as jest.Mock;

let mockCareParams: { id?: string | string[] } = { id: 'prewash_coconut' };
const mockRouterPush = jest.fn();
const mockRouterBack = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockRouterPush, back: mockRouterBack, canGoBack: () => true }),
  useLocalSearchParams: () => mockCareParams,
}));

const INITIAL_HANDLER_CALLS = mockSetNotificationHandler.mock.calls.slice();

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function withSafeArea(element: ReactElement) {
  return createElement(SafeAreaProvider, { initialMetrics: METRICS }, element);
}

const originalPlatformOs = Platform.OS;

beforeEach(() => {
  jest.clearAllMocks();
  clearContentOverride();
  setRemoteFlagOverrides({});
  setNotificationAdapter(noopNotificationAdapter);
  useAppStore.setState(initialAppSnapshot());
  mockCareParams = { id: 'prewash_coconut' };
  mockGetAllScheduledNotificationsAsync.mockResolvedValue([]);
  mockScheduleNotificationAsync.mockResolvedValue('notif-id');
  mockCancelScheduledNotificationAsync.mockResolvedValue(undefined);
  mockCancelAllScheduledNotificationsAsync.mockResolvedValue(undefined);
  mockSetNotificationChannelAsync.mockResolvedValue(null);
  mockGetPermissionsAsync.mockResolvedValue({ granted: true });
  mockRequestPermissionsAsync.mockResolvedValue({ granted: true });
  Object.defineProperty(Platform, 'OS', { value: originalPlatformOs, configurable: true });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  setRemoteFlagOverrides({});
  setNotificationAdapter(noopNotificationAdapter);
  Object.defineProperty(Platform, 'OS', { value: originalPlatformOs, configurable: true });
});

describe('expoNotifications pure helpers', () => {
  it('registers foreground notification handler safely at module load and handles errors', async () => {
    expect(INITIAL_HANDLER_CALLS).toHaveLength(1);
    const handlerArg = INITIAL_HANDLER_CALLS[0]?.[0] as {
      handleNotification: () => Promise<Record<string, boolean>>;
    };
    await expect(handlerArg.handleNotification()).resolves.toEqual({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    });

    mockSetNotificationHandler.mockImplementationOnce(() => {
      throw new Error('unavailable');
    });
    expect(() => setupForegroundNotificationHandler()).not.toThrow();
  });

  it('converts DayOfWeek (0..6) and HH:MM into Expo 1..7 weekday triggers', () => {
    expect(buildWeeklyTrigger(0, '08:30')).toEqual({ weekday: 1, hour: 8, minute: 30 });
    expect(buildWeeklyTrigger(3, '19:45')).toEqual({ weekday: 4, hour: 19, minute: 45 });
    expect(buildWeeklyTrigger(6, '23:59')).toEqual({ weekday: 7, hour: 23, minute: 59 });
  });

  it('builds 09:00 local refill trigger dates and returns null when not in the future', () => {
    const beforeNine = new Date(2026, 11, 20, 8, 59, 0, 0);
    const exactNine = new Date(2026, 11, 20, 9, 0, 0, 0);
    const pastDay = new Date(2026, 11, 21, 8, 0, 0, 0);

    const futureTrigger = buildRefillTriggerDate('2026-12-20', beforeNine);
    expect(futureTrigger).not.toBeNull();
    expect(futureTrigger?.getFullYear()).toBe(2026);
    expect(futureTrigger?.getMonth()).toBe(11);
    expect(futureTrigger?.getDate()).toBe(20);
    expect(futureTrigger?.getHours()).toBe(9);
    expect(futureTrigger?.getMinutes()).toBe(0);

    expect(buildRefillTriggerDate('2026-12-20', exactNine)).toBeNull();
    expect(buildRefillTriggerDate('2026-12-20', pastDay)).toBeNull();
    expect(buildRefillTriggerDate('2026-02-30', beforeNine)).toBeNull();
  });
});

describe('ensureNotificationPermissions', () => {
  it('creates the Android reminders channel before requesting permissions', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    mockGetPermissionsAsync.mockResolvedValueOnce({ granted: false });
    mockRequestPermissionsAsync.mockResolvedValueOnce({ granted: true });

    const granted = await ensureNotificationPermissions();
    expect(granted).toBe(true);
    expect(mockSetNotificationChannelAsync).toHaveBeenCalledWith('reminders', {
      name: 'Reminders',
      importance: 6,
    });
    const channelOrder = mockSetNotificationChannelAsync.mock.invocationCallOrder[0]!;
    const requestOrder = mockRequestPermissionsAsync.mock.invocationCallOrder[0]!;
    expect(channelOrder).toBeLessThan(requestOrder);
  });

  it('tells when reminders are hidden, and opens settings once asking is no longer possible', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    expect(await areNotificationsBlocked()).toBe(false);

    mockGetPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: true });
    expect(await areNotificationsBlocked()).toBe(true);
    expect(await turnOnNotifications()).toBe(true);
    expect(openSettings).not.toHaveBeenCalled();

    mockGetPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: false });
    expect(await turnOnNotifications()).toBe(false);
    expect(openSettings).toHaveBeenCalledTimes(1);
    expect(mockRequestPermissionsAsync).toHaveBeenCalledTimes(1);
  });

  it('returns false when permissions fail or are denied', async () => {
    mockGetPermissionsAsync.mockResolvedValueOnce({ granted: false });
    mockRequestPermissionsAsync.mockResolvedValueOnce({ granted: false });
    await expect(ensureNotificationPermissions()).resolves.toBe(false);

    mockGetPermissionsAsync.mockRejectedValueOnce(new Error('native error'));
    await expect(ensureNotificationPermissions()).resolves.toBe(false);
  });
});

describe('expoNotificationAdapter', () => {
  it('replaces existing habit_reminder notifications with weekly schedules', async () => {
    mockGetAllScheduledNotificationsAsync.mockResolvedValueOnce([
      { identifier: 'old-habit-1', content: { data: { kind: 'habit_reminder' } } },
      { identifier: 'keep-refill-1', content: { data: { kind: 'refill_reminder', refillId: 'r1' } } },
    ]);

    await expoNotificationAdapter.scheduleReminders([
      {
        id: 'habit:h1',
        title: 'Scalp massage',
        daysOfWeek: [0, 3],
        timeOfDay: '08:15',
        adjustedForQuietHours: false,
        isDigest: false,
        itemCount: 1,
      },
    ]);

    expect(mockCancelScheduledNotificationAsync).toHaveBeenCalledTimes(1);
    expect(mockCancelScheduledNotificationAsync).toHaveBeenCalledWith('old-habit-1');
    expect(mockScheduleNotificationAsync).toHaveBeenCalledTimes(2);
    expect(mockScheduleNotificationAsync).toHaveBeenNthCalledWith(1, {
      content: {
        title: 'Scalp massage',
        data: {
          kind: 'habit_reminder',
          reminderId: 'habit:h1',
          dayOfWeek: 0,
          isDigest: false,
        },
      },
      trigger: {
        type: 'weekly',
        weekday: 1,
        hour: 8,
        minute: 15,
      },
    });
    expect(mockScheduleNotificationAsync).toHaveBeenNthCalledWith(2, {
      content: {
        title: 'Scalp massage',
        data: {
          kind: 'habit_reminder',
          reminderId: 'habit:h1',
          dayOfWeek: 3,
          isDigest: false,
        },
      },
      trigger: {
        type: 'weekly',
        weekday: 4,
        hour: 8,
        minute: 15,
      },
    });
  });

  it('uses one DAILY request for an every-day reminder, to stay under the iOS limit', async () => {
    await expoNotificationAdapter.scheduleReminders([
      {
        id: 'habit:h1',
        title: 'Check in',
        daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
        timeOfDay: '08:15',
        adjustedForQuietHours: false,
        isDigest: false,
        itemCount: 1,
      },
    ]);
    expect(mockScheduleNotificationAsync).toHaveBeenCalledTimes(1);
    expect(mockScheduleNotificationAsync.mock.calls[0]?.[0]).toMatchObject({
      trigger: { type: 'daily', hour: 8, minute: 15 },
    });
  });

  it('schedules one-off dates and skips any already past', async () => {
    await expoNotificationAdapter.scheduleReminders([
      {
        id: 'treatment:t1',
        title: 'Procedure',
        daysOfWeek: [],
        dates: ['2020-01-01', '2099-05-10'],
        timeOfDay: '20:00',
        adjustedForQuietHours: false,
        isDigest: false,
        itemCount: 1,
      },
    ]);
    expect(mockScheduleNotificationAsync).toHaveBeenCalledTimes(1);
    const { trigger } = mockScheduleNotificationAsync.mock.calls[0]?.[0] as {
      trigger: { type: string; date: Date };
    };
    expect(trigger.type).toBe('date');
    expect(trigger.date).toEqual(new Date(2099, 4, 10, 20, 0));
  });

  it('runs overlapping syncs one after another so no duplicates are left', async () => {
    const pending = new Map<string, unknown>();
    let nextId = 0;
    mockGetAllScheduledNotificationsAsync.mockImplementation(async () =>
      [...pending].map(([identifier, content]) => ({ identifier, content }))
    );
    mockCancelScheduledNotificationAsync.mockImplementation(async (id: string) => {
      pending.delete(id);
    });
    mockScheduleNotificationAsync.mockImplementation(async (r: { content: unknown }) => {
      const id = String((nextId += 1));
      pending.set(id, r.content);
      return id;
    });
    const reminder = {
      id: 'habit:h1',
      title: 'Massage',
      daysOfWeek: [1, 3] as const,
      timeOfDay: '08:15',
      adjustedForQuietHours: false,
      isDigest: false,
      itemCount: 1,
    };
    await Promise.all([
      expoNotificationAdapter.scheduleReminders([reminder]),
      expoNotificationAdapter.scheduleReminders([reminder]),
    ]);
    expect(pending.size).toBe(2);
  });

  it('schedules TIME_INTERVAL countdown notifications', async () => {
    await expoNotificationAdapter.scheduleCountdownDone('step-0', 'Leave oil on', 1800);
    expect(mockScheduleNotificationAsync).toHaveBeenCalledWith({
      content: {
        title: 'Leave oil on',
        body: 'Step timer complete',
        data: { kind: 'countdown_done', stepId: 'step-0' },
      },
      trigger: {
        type: 'timeInterval',
        seconds: 1800,
      },
    });
  });

  it('schedules +24h and +48h patch test check notifications when in the future', async () => {
    const nowSpy = jest.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000);
    await expoNotificationAdapter.schedulePatchTestChecks('rosemary_coconut_scalp', 1_700_000_000_000);

    expect(mockScheduleNotificationAsync).toHaveBeenCalledTimes(2);
    const firstCall = mockScheduleNotificationAsync.mock.calls[0]?.[0] as {
      trigger: { type: string; date: Date };
    };
    const secondCall = mockScheduleNotificationAsync.mock.calls[1]?.[0] as {
      trigger: { type: string; date: Date };
    };
    expect(firstCall.trigger.type).toBe('date');
    expect(firstCall.trigger.date.getTime()).toBe(1_700_000_000_000 + 24 * 60 * 60 * 1000);
    expect(secondCall.trigger.type).toBe('date');
    expect(secondCall.trigger.date.getTime()).toBe(1_700_000_000_000 + 48 * 60 * 60 * 1000);
    nowSpy.mockRestore();
  });

  it('cancels prior matching refillId and schedules future refill DATE notification', async () => {
    mockGetAllScheduledNotificationsAsync.mockResolvedValueOnce([
      { identifier: 'old-refill', content: { data: { kind: 'refill_reminder', refillId: 'ref-1' } } },
      { identifier: 'other-refill', content: { data: { kind: 'refill_reminder', refillId: 'ref-2' } } },
    ]);

    await expoNotificationAdapter.scheduleRefillReminder('ref-1', 'Daily shampoo', '2099-05-10');

    expect(mockCancelScheduledNotificationAsync).toHaveBeenCalledTimes(1);
    expect(mockCancelScheduledNotificationAsync).toHaveBeenCalledWith('old-refill');
    expect(mockScheduleNotificationAsync).toHaveBeenCalledTimes(1);
    const scheduled = mockScheduleNotificationAsync.mock.calls[0]?.[0] as {
      content: { title: string; data: { refillId: string } };
      trigger: { type: string; date: Date };
    };
    expect(scheduled.content.title).toBe('Daily shampoo');
    expect(scheduled.content.data.refillId).toBe('ref-1');
    expect(scheduled.trigger.type).toBe('date');
    expect(scheduled.trigger.date.getFullYear()).toBe(2099);
    expect(scheduled.trigger.date.getHours()).toBe(9);
  });

  it('cancels all scheduled notifications via cancelAll', async () => {
    await expoNotificationAdapter.cancelAll();
    expect(mockCancelAllScheduledNotificationsAsync).toHaveBeenCalledTimes(1);
  });
});

describe('syncAppNotifications', () => {
  it('plans active habits, treatments, and due refills and returns total count', async () => {
    const adapter: NotificationAdapter = {
      scheduleReminders: jest.fn(async () => {}),
      scheduleCountdownDone: jest.fn(async () => {}),
      schedulePatchTestChecks: jest.fn(async () => {}),
      scheduleRefillReminder: jest.fn(async () => {}),
      cancelAll: jest.fn(async () => {}),
    };

    const count = await syncAppNotifications({
      today: '2026-12-08',
      adapter,
      notificationSettings: DEFAULT_NOTIFICATION_SETTINGS,
      habits: [
        {
          id: 'h1',
          name: 'Daily massage',
          daysOfWeek: [1, 3, 5],
          timeOfDay: '23:00',
          reminderEnabled: true,
          archived: false,
        },
        {
          id: 'h-archived',
          name: 'Old habit',
          daysOfWeek: [0, 1],
          timeOfDay: '09:00',
          reminderEnabled: true,
          archived: true,
        },
      ],
      treatmentLogs: [],
      treatments: [
        {
          id: 't1',
          name: 'Topical minoxidil',
          schedule: { kind: 'daily', times: ['08:00', '20:00'] },
          reminderEnabled: true,
          paused: false,
          endedAt: null,
        },
        {
          id: 't-paused',
          name: 'Paused treatment',
          schedule: { kind: 'daily', times: ['09:00'] },
          reminderEnabled: true,
          paused: true,
          endedAt: null,
        },
      ],
      refillReminders: [
        {
          id: 'r1',
          name: 'Ketoconazole bottle',
          cadenceDays: 30,
          lastRestockedDate: '2026-12-01',
          reminderEnabled: true,
        },
        {
          id: 'r-overdue',
          name: 'Past due item',
          cadenceDays: 10,
          lastRestockedDate: '2026-11-01',
          reminderEnabled: true,
        },
        {
          id: 'r-disabled',
          name: 'Disabled item',
          cadenceDays: 30,
          lastRestockedDate: '2026-12-01',
          reminderEnabled: false,
        },
      ],
    });

    expect(count).toBe(4);
    expect(adapter.scheduleReminders).toHaveBeenCalledTimes(1);
    const scheduled = (adapter.scheduleReminders as jest.Mock).mock.calls[0]?.[0] as {
      id: string;
      timeOfDay: string;
      adjustedForQuietHours: boolean;
    }[];
    expect(scheduled).toHaveLength(3);
    expect(scheduled.find((item) => item.id === 'habit:h1')?.timeOfDay).toBe('07:00');
    expect(scheduled.find((item) => item.id === 'habit:h1')?.adjustedForQuietHours).toBe(true);
    expect(adapter.scheduleRefillReminder).toHaveBeenCalledTimes(1);
    expect(adapter.scheduleRefillReminder).toHaveBeenCalledWith(
      'r1',
      'Ketoconazole bottle',
      '2026-12-31'
    );
  });
});

describe('doNotMassage flag gating and TechniqueIllustration', () => {
  it('keeps doNotMassage null while flagged and reveals it when cleared via setRemoteFlagOverrides', async () => {
    expect(getMassageRoutineDetail('daily_4')?.doNotMassage?.length).toBeGreaterThan(0);
    setContentOverride(flaggedDb());
    const content = getContent();
    expect(getMassageRoutineDetail('daily_4')?.doNotMassage).toBeNull();

    const detail = getMassageRoutineDetail('daily_4')!;
    await render(
      withSafeArea(
        createElement(MassageRoutineDetailView, {
          routine: detail,
          onStart: jest.fn(),
          onBack: jest.fn(),
        })
      )
    );
    expect(screen.queryByTestId('routine-do-not-massage')).toBeNull();

    await act(async () => {
      setRemoteFlagOverrides({ 'massage.do_not_massage:needs_clinical_review': 'cleared' });
    });

    const clearedDetail = getMassageRoutineDetail('daily_4');
    expect(clearedDetail?.doNotMassage).toEqual(content.massage.do_not_massage.draft_list);
    expect(screen.getByTestId('routine-do-not-massage')).toBeTruthy();
    for (const line of content.massage.do_not_massage.draft_list) {
      expect(screen.getByText(`• ${line}`)).toBeTruthy();
    }
  });

  const TECHNIQUE_IDS: readonly TechniqueId[] = [
    'press',
    'pinch',
    'stretch',
    'circle',
    'squeeze',
    'stroke',
    'device',
  ];

  it.each(TECHNIQUE_IDS)('renders TechniqueIllustration cleanly for %s', async (techniqueId) => {
    await render(
      withSafeArea(
        createElement(TechniqueIllustration, {
          techniqueId,
          size: 64,
          animated: false,
          testID: `tech-${techniqueId}`,
        })
      )
    );
    expect(screen.getByTestId(`tech-${techniqueId}`, { includeHiddenElements: true })).toBeTruthy();
  });
});

describe('MassagePlayerView and CareRoutinePlayerScreen feedback & adapters', () => {
  it('wires keep-awake, TechniqueIllustration, haptics, and speech cues in MassagePlayerView', async () => {
    const activateSpy = jest.spyOn(playerFeedback, 'activateSessionKeepAwake').mockResolvedValue();
    const deactivateSpy = jest
      .spyOn(playerFeedback, 'deactivateSessionKeepAwake')
      .mockImplementation(() => {});
    const stepHapticSpy = jest.spyOn(playerFeedback, 'triggerStepHaptic').mockResolvedValue();
    const pulseHapticSpy = jest.spyOn(playerFeedback, 'triggerPulseHaptic').mockResolvedValue();
    const completionHapticSpy = jest
      .spyOn(playerFeedback, 'triggerCompletionHaptic')
      .mockResolvedValue();
    const speakSpy = jest.spyOn(playerFeedback, 'speakCue').mockImplementation(() => {});
    const stopSpeechSpy = jest.spyOn(playerFeedback, 'stopSpeech').mockImplementation(() => {});

    useAppStore.getState().acknowledgeFirstMassage();

    const { unmount } = await render(
      withSafeArea(
        createElement(MassagePlayerView, {
          routineId: 'ssm_starter',
          onExit: jest.fn(),
        })
      )
    );

    jest.useFakeTimers();

    await fireEvent.press(screen.getByTestId('pre-check-no'));
    expect(
      screen.getByTestId('massage-technique-illustration', { includeHiddenElements: true })
    ).toBeTruthy();
    expect(activateSpy).toHaveBeenCalledWith('massage-player');
    expect(stepHapticSpy).toHaveBeenCalledWith(true);

    await fireEvent.press(screen.getByTestId('massage-voice-toggle'));
    expect(speakSpy).toHaveBeenCalled();

    await fireEvent.press(screen.getByText('Next step'));
    await act(async () => {
      jest.advanceTimersByTime(1500);
    });
    expect(pulseHapticSpy).toHaveBeenCalledWith(true);

    await fireEvent.press(screen.getByText('Pause'));
    expect(stopSpeechSpy).toHaveBeenCalled();
    expect(deactivateSpy).toHaveBeenCalledWith('massage-player');

    await fireEvent.press(screen.getByText('Resume'));
    await fireEvent.press(screen.getByText('Next step'));
    await fireEvent.press(screen.getByText('Next step'));
    await fireEvent.press(screen.getByText('Finish session'));
    expect(completionHapticSpy).toHaveBeenCalledWith(true);

    unmount();
    expect(stopSpeechSpy).toHaveBeenCalled();
  });

  it('uses getNotificationAdapter, keep-awake, completion haptic, and other_cautions flag in care/[id]', async () => {
    setContentOverride(flaggedDb());
    const customAdapter: NotificationAdapter = {
      scheduleReminders: jest.fn(async () => {}),
      scheduleCountdownDone: jest.fn(async () => {}),
      schedulePatchTestChecks: jest.fn(async () => {}),
      scheduleRefillReminder: jest.fn(async () => {}),
      cancelAll: jest.fn(async () => {}),
    };
    setNotificationAdapter(customAdapter);

    const activateSpy = jest.spyOn(playerFeedback, 'activateSessionKeepAwake').mockResolvedValue();
    const deactivateSpy = jest
      .spyOn(playerFeedback, 'deactivateSessionKeepAwake')
      .mockImplementation(() => {});
    const completionHapticSpy = jest
      .spyOn(playerFeedback, 'triggerCompletionHaptic')
      .mockResolvedValue();

    const custom = useAppStore.getState().addCustomRoutine('Quick oil test', [
      { label: 'Wait 2 seconds', seconds: 2 },
    ]);
    mockCareParams = { id: `custom:${custom.id}` };

    await render(withSafeArea(createElement(CareRoutinePlayerScreen)));
    expect(screen.queryByTestId('care-other-cautions')).toBeNull();

    await act(async () => {
      setRemoteFlagOverrides({ 'care_routines.other_cautions:needs_clinical_review': 'cleared' });
    });
    expect(screen.getByTestId('care-other-cautions')).toBeTruthy();

    jest.useFakeTimers();

    await fireEvent.press(screen.getByTestId('care-step-start-timer'));
    expect(customAdapter.scheduleCountdownDone).toHaveBeenCalledWith(
      `custom:${custom.id}-0`,
      'Wait 2 seconds',
      2
    );
    expect(activateSpy).toHaveBeenCalledWith('care-timer');

    await act(async () => {
      jest.advanceTimersByTime(2000);
    });
    expect(completionHapticSpy).toHaveBeenCalledWith(true);
    expect(deactivateSpy).toHaveBeenCalledWith('care-timer');
  });
});
