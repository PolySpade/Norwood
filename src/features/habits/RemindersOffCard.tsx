/** Shown on Today while the phone blocks reminders the person has set up. */
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState } from 'react-native';

import { PillButton, SectionCard, Text } from '@/ui/components';
import { Bell } from '@/ui/icons';

import { areNotificationsBlocked, turnOnNotifications } from './expoNotifications';

export function RemindersOffCard() {
  const { t } = useTranslation();
  const [blocked, setBlocked] = useState(false);

  const check = useCallback(() => {
    void areNotificationsBlocked().then(setBlocked);
  }, []);

  // Checked again on return, as the permission can change in the phone's settings.
  useEffect(() => {
    check();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => subscription.remove();
  }, [check]);

  if (!blocked) return null;

  return (
    <SectionCard testID="today-reminders-off" title={t('today.remindersOff.title')}>
      <Text tone="secondary">{t('today.remindersOff.body')}</Text>
      <PillButton
        testID="today-reminders-turn-on"
        leadingIcon={Bell}
        label={t('profile.notifications.enableAndSync')}
        onPress={() => void turnOnNotifications().then(check)}
      />
    </SectionCard>
  );
}