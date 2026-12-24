/** Listens for reminder buttons and shows a short confirmation on any screen. */
import {
  addNotificationResponseReceivedListener,
  clearLastNotificationResponse,
  getLastNotificationResponse,
  type NotificationResponse,
} from 'expo-notifications';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppStore } from '@/data/appStore';
import { ActionToast, type ActionToastContent } from '@/features/today/ActionToast';

import {
  handleReminderResponse,
  pruneSnoozedReminders,
  registerReminderCategories,
} from './reminderActions';

/** Keeps the confirmation clear of the tab bar. */
const TAB_BAR_SPACE = 64;

/** The tap that launched the app can arrive twice: stored, and as an event. */
const handledTaps = new Set<string>();

export function ReminderActionsHost() {
  const insets = useSafeAreaInsets();
  // The language in use, which is applied slightly after the saved preference loads.
  const { language } = useTranslation().i18n;
  const habits = useAppStore((s) => s.habits);
  const habitLogs = useAppStore((s) => s.habitLogs);
  const treatments = useAppStore((s) => s.treatments);
  const treatmentLogs = useAppStore((s) => s.treatmentLogs);
  const [toast, setToast] = useState<ActionToastContent | null>(null);
  const dismissToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    if (Platform.OS !== 'web') void registerReminderCategories();
  }, [language]);

  useEffect(() => {
    if (Platform.OS !== 'web') void pruneSnoozedReminders();
  }, [habits, habitLogs, treatments, treatmentLogs]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const handle = async (response: NotificationResponse) => {
      const { request, date } = response.notification;
      const tap = `${request.identifier}|${date}|${response.actionIdentifier}`;
      if (handledTaps.has(tap)) return;
      handledTaps.add(tap);
      const feedback = await handleReminderResponse(response);
      if (feedback) setToast((previous) => ({ ...feedback, key: (previous?.key ?? 0) + 1 }));
    };
    try {
      const subscription = addNotificationResponseReceivedListener((response) => {
        clearLastNotificationResponse();
        void handle(response);
      });
      const launchTap = getLastNotificationResponse();
      if (launchTap) {
        clearLastNotificationResponse();
        void handle(launchTap);
      }
      return () => subscription.remove();
    } catch {
      // Native notifications are unavailable.
    }
  }, []);

  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: insets.bottom + TAB_BAR_SPACE,
      }}>
      <ActionToast toast={toast} onDismiss={dismissToast} testID="reminder-toast" />
    </View>
  );
}
