import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useAppStore } from '@/data/appStore';
import {
  ensureNotificationPermissions,
  syncAppNotifications,
} from '@/features/habits/expoNotifications';
import { MISSION_NUDGE_TIMES } from '@/features/habits/reminders';
import { Chip, SectionCard, Text } from '@/ui/components';
import { useTheme } from '@/ui/theme';

/**
 * Optional once-a-day reminder that today's missions are waiting. Off unless
 * the user turns it on; quiet hours and the daily digest still apply.
 */
export function MissionReminderCard() {
  const theme = useTheme();
  const { t } = useTranslation();
  const habits = useAppStore((s) => s.habits);
  const treatments = useAppStore((s) => s.treatments);
  const treatmentLogs = useAppStore((s) => s.treatmentLogs);
  const refillReminders = useAppStore((s) => s.refillReminders);
  const settings = useAppStore((s) => s.notificationSettings);
  const updateSettings = useAppStore((s) => s.updateNotificationSettings);
  const [denied, setDenied] = useState(false);

  const apply = async (patch: { missionNudgeEnabled?: boolean; missionNudgeTime?: string }) => {
    const next = { ...settings, ...patch };
    setDenied(false);
    if (next.missionNudgeEnabled && !(await ensureNotificationPermissions())) {
      setDenied(true);
      return;
    }
    updateSettings(patch);
    await syncAppNotifications({
      habits,
      treatments,
      treatmentLogs,
      refillReminders,
      notificationSettings: next,
      missionNudgeTitle: t('missions.reminder.notification'),
    });
  };

  return (
    <SectionCard testID="missions-reminder-card" title={t('missions.reminder.title')}>
      <Text variant="caption" tone="secondary">
        {t('missions.reminder.body')}
      </Text>
      <Chip
        testID="missions-reminder-toggle"
        label={
          settings.missionNudgeEnabled ? t('missions.reminder.on') : t('missions.reminder.off')
        }
        selected={settings.missionNudgeEnabled}
        onPress={() => void apply({ missionNudgeEnabled: !settings.missionNudgeEnabled })}
      />
      {settings.missionNudgeEnabled ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.s8 }}>
          {MISSION_NUDGE_TIMES.map((time) => (
            <Chip
              key={time}
              testID={`missions-reminder-time-${time}`}
              label={time}
              selected={settings.missionNudgeTime === time}
              onPress={() => void apply({ missionNudgeTime: time })}
            />
          ))}
        </View>
      ) : null}
      {denied ? (
        <Text testID="missions-reminder-denied" variant="caption" tone="accent">
          {t('profile.notifications.permissionDenied')}
        </Text>
      ) : null}
    </SectionCard>
  );
}
