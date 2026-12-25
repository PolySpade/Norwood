/** A treatment schedule as people read it, in the app's language. */
import { useTranslation } from 'react-i18next';

import type { IntakeSchedule } from '@/db/schema';
import { useFormat } from '@/ui/format';

export function useScheduleText(): (schedule: IntakeSchedule) => string {
  const { t } = useTranslation();
  const format = useFormat();

  return (schedule) => {
    if (schedule.kind === 'as_directed') return t('treatments.schedule.asDirected');
    const times = schedule.times.map(format.clock).join(', ');
    if (schedule.kind === 'weekdays') {
      return t('treatments.schedule.weekdays', {
        days: schedule.days.map((day) => format.weekday(day)).join(', '),
        times,
      });
    }
    if (schedule.kind === 'every_n_days') {
      return t('treatments.schedule.everyDays', { days: schedule.intervalDays, times });
    }
    return t('treatments.schedule.daily', { times });
  };
}
