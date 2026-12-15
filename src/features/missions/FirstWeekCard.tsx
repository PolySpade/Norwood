import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { ProgressBar, SectionCard, Text } from '@/ui/components';
import { useTheme } from '@/ui/theme';

import type { Mission, MissionsSummary } from './missionsLogic';
import { MissionRow, WeekStrip, type WeekStripProps } from './MissionsViews';

/** Active days after which the charts have enough to show on their own. */
export const FIRST_WEEK_ACTIVE_DAYS = 7;

export type FirstWeekCardProps = {
  summary: MissionsSummary;
  week: WeekStripProps['days'];
  onOpenMission: (mission: Mission) => void;
};

/**
 * Shown on Progress until there are seven active days. Says what will appear
 * here and offers the next setup steps, so the tab is not a wall of empty charts.
 */
export function FirstWeekCard({ summary, week, onOpenMission }: FirstWeekCardProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  if (summary.activeDays >= FIRST_WEEK_ACTIVE_DAYS) return null;

  const nextSteps = summary.journey.filter((m) => !m.done).slice(0, 2);
  const countLabel = t('progress.firstWeek.count', {
    count: summary.activeDays,
    target: FIRST_WEEK_ACTIVE_DAYS,
  });

  return (
    <SectionCard testID="progress-first-week-card" title={t('progress.firstWeek.title')}>
      <Text tone="secondary">{t('progress.firstWeek.body')}</Text>
      <ProgressBar
        testID="progress-first-week-bar"
        value={summary.activeDays / FIRST_WEEK_ACTIVE_DAYS}
        accessibilityLabel={countLabel}
      />
      <Text variant="caption" tone="secondary">
        {countLabel}
      </Text>
      <WeekStrip testID="progress-first-week-strip" days={week} />
      {nextSteps.length > 0 ? (
        <View style={{ gap: theme.spacing.s8 }}>
          <Text variant="label" tone="secondary">
            {t('progress.firstWeek.nextSteps')}
          </Text>
          {nextSteps.map((mission) => (
            <MissionRow
              key={mission.id}
              testID={`progress-first-week-${mission.id}`}
              mission={mission}
              onPress={onOpenMission}
            />
          ))}
        </View>
      ) : null}
    </SectionCard>
  );
}
