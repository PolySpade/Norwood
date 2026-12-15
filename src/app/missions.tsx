import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { openMission } from '@/features/missions/missionNavigation';
import { MissionReminderCard } from '@/features/missions/MissionReminderCard';
import type { Mission } from '@/features/missions/missionsLogic';
import {
  BadgeGrid,
  LevelHeader,
  MissionCelebration,
  MissionRow,
  WeekStrip,
} from '@/features/missions/MissionsViews';
import { useMissions } from '@/features/missions/useMissions';
import { NotMedicalAdviceFooter, Screen, SectionCard, Text } from '@/ui/components';
import { useTheme } from '@/ui/theme';

/** Every mission, the level and the badges. Opened from the Today card. */
export default function MissionsScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { t } = useTranslation();
  const { summary, week } = useMissions();

  const handleOpen = (mission: Mission) => openMission(router, mission);
  const openJourney = summary.journey.filter((m) => !m.done);
  const earned = summary.badges.filter((b) => b.earned).length;

  const section = (key: 'daily' | 'weekly' | 'monthly', title: string, missions: Mission[]) => (
    <SectionCard testID={`missions-${key}`} title={title}>
      <View style={{ gap: theme.spacing.s8 }}>
        {missions.map((mission) => (
          <MissionRow
            key={mission.id}
            testID={`mission-${mission.id}`}
            mission={mission}
            onPress={handleOpen}
          />
        ))}
      </View>
    </SectionCard>
  );

  return (
    <Screen testID="missions-screen" edges={['left', 'right', 'bottom']}>
      <Text variant="title">{t('missions.title')}</Text>
      <MissionCelebration summary={summary} />

      <SectionCard testID="missions-level-card">
        <LevelHeader
          testID="missions-level"
          level={summary.level}
          pointsToday={summary.pointsToday}
        />
        <WeekStrip testID="missions-week" days={week} showCount />
      </SectionCard>

      {openJourney.length > 0 ? (
        <SectionCard testID="missions-journey" title={t('missions.groups.journey')}>
          <View style={{ gap: theme.spacing.s8 }}>
            {openJourney.map((mission) => (
              <MissionRow
                key={mission.id}
                testID={`mission-${mission.id}`}
                mission={mission}
                onPress={handleOpen}
              />
            ))}
          </View>
        </SectionCard>
      ) : null}

      {section('daily', t('missions.groups.daily'), summary.daily)}
      {section('weekly', t('missions.groups.weekly'), summary.weekly)}
      {section('monthly', t('missions.groups.monthly'), summary.monthly)}

      <SectionCard testID="missions-badges" title={t('missions.badges.title')}>
        <Text variant="caption" tone="secondary">
          {t('missions.badges.count', { earned, total: summary.badges.length })}
        </Text>
        <BadgeGrid testID="missions-badge-grid" badges={summary.badges} />
      </SectionCard>

      <MissionReminderCard />

      <Text variant="caption" tone="secondary">
        {t('missions.note')}
      </Text>
      <NotMedicalAdviceFooter />
    </Screen>
  );
}
