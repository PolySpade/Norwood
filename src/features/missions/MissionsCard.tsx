import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { PillButton, SectionCard, Text } from "@/ui/components";
import { Trophy } from "@/ui/icons";
import { useTheme } from "@/ui/theme";

import {
  pickFeaturedMissions,
  type Mission,
  type MissionsSummary,
} from "./missionsLogic";
import {
  LevelHeader,
  MissionCelebration,
  MissionRow,
  WeekStrip,
  type WeekStripProps,
} from "./MissionsViews";

export type MissionsCardProps = {
  summary: MissionsSummary;
  week: WeekStripProps["days"];
  onOpenMission: (mission: Mission) => void;
  onOpenAll: () => void;
};

/** Today's missions at a glance: level, this week's active days and what is next. */
export function MissionsCard({
  summary,
  week,
  onOpenMission,
  onOpenAll,
}: MissionsCardProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const featured = pickFeaturedMissions(summary);
  const dailyDone = summary.daily.filter((m) => m.done).length;

  return (
    <SectionCard testID="today-missions-card" title={t("missions.todayTitle")}>
      <MissionCelebration summary={summary} />
      <LevelHeader
        testID="today-missions-level"
        compact
        level={summary.level}
        pointsToday={summary.pointsToday}
      />
      <WeekStrip testID="today-missions-week" days={week} />
      <Text variant="caption" tone="secondary">
        {t("missions.dailyCount", {
          done: dailyDone,
          total: summary.daily.length,
        })}
      </Text>
      {featured.length === 0 ? (
        <Text testID="today-missions-all-done" tone="secondary">
          {t("missions.allDone")}
        </Text>
      ) : (
        <View style={{ gap: theme.spacing.s8 }}>
          {featured.map((mission) => (
            <MissionRow
              key={mission.id}
              testID={`today-mission-${mission.id}`}
              mission={mission}
              onPress={onOpenMission}
            />
          ))}
        </View>
      )}
      <PillButton
        testID="today-missions-open-all"
        variant="secondary"
        leadingIcon={Trophy}
        label={t("missions.seeAll")}
        onPress={onOpenAll}
      />
    </SectionCard>
  );
}
