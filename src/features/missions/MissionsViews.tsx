/**
 * Presentational pieces for missions: the row, the level header, the week
 * strip, the badge grid and the completion banner. None of them read the store.
 */
import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";

import { ProgressBar, ProgressRing, Text } from "@/ui/components";
import {
  Award,
  Camera,
  Check,
  ChevronRight,
  ClipboardCheck,
  Hand,
  ListChecks,
  Pill,
  Plus,
  Sparkles,
  Target,
  Trophy,
  Wind,
  type LucideIcon,
} from "@/ui/icons";
import { springTo, useReducedMotion } from "@/ui/motion";
import { useTheme } from "@/ui/theme";

import {
  allMissions,
  completedKeys,
  type BadgeStatus,
  type LevelStatus,
  type Mission,
  type MissionId,
  type MissionsSummary,
} from "./missionsLogic";

const MISSION_ICONS: Record<MissionId, LucideIcon> = {
  daily_routines: ListChecks,
  daily_massage: Hand,
  daily_checkin: ClipboardCheck,
  daily_breathing: Wind,
  weekly_massage: Hand,
  weekly_active_days: Target,
  weekly_checkins: ClipboardCheck,
  monthly_photos: Camera,
  journey_assessment: ClipboardCheck,
  journey_first_habit: Plus,
  journey_first_massage: Hand,
  journey_first_breathing: Wind,
  journey_first_photos: Camera,
  journey_treatment_setup: Pill,
};

const WELL_SIZE = 44;

// ------------------------------------------------------------- mission row

export type MissionRowProps = {
  mission: Mission;
  onPress?: (mission: Mission) => void;
  testID?: string;
};

/** One mission: icon, name, progress and what it earns. Done rows show a check. */
export function MissionRow({ mission, onPress, testID }: MissionRowProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const Icon = MISSION_ICONS[mission.id];
  const name = t(`missions.names.${mission.id}`);
  const progress = t("missions.progress", {
    done: mission.progress,
    target: mission.target,
  });
  const status = mission.done ? t("missions.done") : progress;
  const reward =
    mission.points > 0
      ? t("missions.points", { points: mission.points })
      : null;
  const pressable = onPress !== undefined && !mission.done;

  const content = (
    <>
      <View
        style={{
          width: WELL_SIZE,
          height: WELL_SIZE,
          borderRadius: theme.radius.pill,
          backgroundColor: mission.done
            ? theme.colors.accent
            : theme.colors.accentSoft,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {mission.done ? (
          <Check
            size={22}
            strokeWidth={2.25}
            color={theme.colors.textOnAccent}
          />
        ) : (
          <Icon size={20} strokeWidth={1.75} color={theme.colors.accentText} />
        )}
      </View>
      <View style={{ flex: 1, gap: theme.spacing.s4 }}>
        <Text
          variant="bodyStrong"
          tone={mission.done ? "secondary" : "default"}
        >
          {name}
        </Text>
        {mission.done ? null : (
          <Text variant="caption" tone="secondary">
            {t(`missions.hints.${mission.id}`)}
          </Text>
        )}
        {mission.target > 1 && !mission.done ? (
          <ProgressBar
            testID={testID ? `${testID}-bar` : undefined}
            value={mission.progress / mission.target}
            height={6}
            accessibilityLabel={`${name}, ${progress}`}
          />
        ) : null}
      </View>
      <View style={{ alignItems: "flex-end", gap: theme.spacing.s4 }}>
        <Text variant="label" tone={mission.done ? "accent" : "secondary"}>
          {status}
        </Text>
        {reward ? (
          <Text variant="label" tone="accent">
            {reward}
          </Text>
        ) : null}
      </View>
      {pressable ? (
        <ChevronRight
          size={20}
          strokeWidth={1.75}
          color={theme.colors.textSecondary}
        />
      ) : null}
    </>
  );

  const style = {
    minHeight: theme.minTouchTarget,
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing.s12,
    padding: theme.spacing.s12,
    borderRadius: theme.radius.inner,
    backgroundColor: theme.colors.bgCardRaised,
  } as const;
  const label = [name, status, reward].filter(Boolean).join(", ");

  if (!pressable) {
    return (
      <View testID={testID} accessible accessibilityLabel={label} style={style}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => onPress(mission)}
      style={({ pressed }) => [style, { opacity: pressed ? 0.8 : 1 }]}
    >
      {content}
    </Pressable>
  );
}

// ------------------------------------------------------------ level header

export type LevelHeaderProps = {
  level: LevelStatus;
  pointsToday: number;
  /** Smaller ring for the Today card. */
  compact?: boolean;
  testID?: string;
};

/** Ring showing progress to the next level, with the level name and points. */
export function LevelHeader({
  level,
  pointsToday,
  compact = false,
  testID,
}: LevelHeaderProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const name = t(`missions.levelNames.${level.level}`);
  const toNext =
    level.pointsForNextLevel > 0
      ? t("missions.pointsToNext", {
          points: level.pointsForNextLevel - level.pointsIntoLevel,
          next: level.level + 1,
        })
      : t("missions.maxLevel");
  const ringLabel = `${t("missions.level", { level: level.level })}, ${name}. ${toNext}`;

  return (
    <View
      testID={testID}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: theme.spacing.s16,
      }}
    >
      <ProgressRing
        testID={testID ? `${testID}-ring` : undefined}
        size={compact ? 76 : 104}
        strokeWidth={compact ? 8 : 10}
        rings={[{ value: level.fraction, accessibilityLabel: ringLabel }]}
      >
        <Text variant={compact ? "cardTitle" : "title"} tone="accent">
          {level.level}
        </Text>
      </ProgressRing>
      <View style={{ flex: 1, gap: theme.spacing.s4 }}>
        <Text variant="label" tone="secondary">
          {t("missions.level", { level: level.level })}
        </Text>
        <Text variant="cardTitle">{name}</Text>
        <Text variant="caption" tone="secondary">
          {toNext}
        </Text>
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            gap: theme.spacing.s8,
          }}
        >
          <Text variant="label" tone="secondary">
            {t("missions.totalPoints", { points: level.totalPoints })}
          </Text>
          {pointsToday > 0 ? (
            <Text
              testID={testID ? `${testID}-today` : undefined}
              variant="label"
              tone="accent"
            >
              {t("missions.pointsToday", { points: pointsToday })}
            </Text>
          ) : null}
        </View>
      </View>
    </View>
  );
}

// -------------------------------------------------------------- week strip

export type WeekStripProps = {
  days: readonly {
    localDate: string;
    active: boolean;
    isToday: boolean;
    isFuture: boolean;
  }[];
  /** Adds the "N active days this week" line under the dots. */
  showCount?: boolean;
  testID?: string;
};

/** Seven dots, Monday to Sunday. A day with any logged activity is filled. */
export function WeekStrip({ days, showCount = false, testID }: WeekStripProps) {
  const theme = useTheme();
  const { t, i18n } = useTranslation();
  const activeCount = days.filter((d) => d.active).length;
  const countLabel = t("missions.week.activeDays", { count: activeCount });

  return (
    <View style={{ gap: theme.spacing.s8 }}>
      <View
        testID={testID}
        accessible
        accessibilityLabel={countLabel}
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          gap: theme.spacing.s4,
        }}
      >
        {days.map((day) => {
          const [y, m, d] = day.localDate.split("-").map(Number) as [
            number,
            number,
            number,
          ];
          const letter = new Date(y, m - 1, d, 12).toLocaleDateString(
            i18n.language,
            {
              weekday: "narrow",
            },
          );
          return (
            <View
              key={day.localDate}
              style={{ alignItems: "center", gap: theme.spacing.s4, flex: 1 }}
            >
              <View
                testID={testID ? `${testID}-${day.localDate}` : undefined}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: theme.radius.pill,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: day.active
                    ? theme.colors.accent
                    : theme.colors.bgCardRaised,
                  borderWidth: day.isToday ? 2 : 0,
                  borderColor: theme.colors.accentStroke,
                  opacity: day.isFuture ? 0.45 : 1,
                }}
              >
                {day.active ? (
                  <Check
                    size={16}
                    strokeWidth={2.5}
                    color={theme.colors.textOnAccent}
                  />
                ) : null}
              </View>
              <Text variant="label" tone={day.isToday ? "accent" : "secondary"}>
                {letter}
              </Text>
            </View>
          );
        })}
      </View>
      {showCount ? (
        <Text variant="caption" tone="secondary">
          {countLabel}
        </Text>
      ) : null}
    </View>
  );
}

// -------------------------------------------------------------- badge grid

export type BadgeGridProps = {
  badges: readonly BadgeStatus[];
  testID?: string;
};

/** Earned badges are filled; the rest show how far along they are. */
export function BadgeGrid({ badges, testID }: BadgeGridProps) {
  const theme = useTheme();
  const { t } = useTranslation();

  return (
    <View
      testID={testID}
      style={{ flexDirection: "row", flexWrap: "wrap", gap: theme.spacing.s8 }}
    >
      {badges.map((item) => {
        const name = t(`missions.badges.names.${item.id}`);
        const status = item.earned
          ? t("missions.badges.earned")
          : t("missions.progress", {
              done: item.progress,
              target: item.target,
            });
        return (
          <View
            key={item.id}
            testID={testID ? `${testID}-${item.id}` : undefined}
            accessible
            accessibilityLabel={`${name}, ${status}`}
            style={{
              flexBasis: "47%",
              flexGrow: 1,
              flexDirection: "row",
              alignItems: "center",
              gap: theme.spacing.s8,
              padding: theme.spacing.s12,
              borderRadius: theme.radius.inner,
              backgroundColor: item.earned
                ? theme.colors.accentSoft
                : theme.colors.bgCardRaised,
            }}
          >
            <Award
              size={22}
              strokeWidth={1.75}
              color={
                item.earned
                  ? theme.colors.accentText
                  : theme.colors.textInactive
              }
            />
            <View style={{ flex: 1 }}>
              <Text
                variant="label"
                tone={item.earned ? "default" : "secondary"}
              >
                {name}
              </Text>
              <Text variant="label" tone={item.earned ? "accent" : "inactive"}>
                {status}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

// ------------------------------------------------------- completion banner

type Celebration = {
  key: string;
  kind: "level" | "badge" | "mission";
  title: string;
  body: string;
};

const CELEBRATION_MS = 4500;

/**
 * Watches the summary and, when a mission, badge or level is newly reached
 * while the screen is open, shows a short banner with a soft haptic. Nothing
 * shows on first render, so old completions are never replayed.
 */
export function MissionCelebration({
  summary,
  testID = "mission-celebration",
}: {
  summary: MissionsSummary;
  testID?: string;
}) {
  const theme = useTheme();
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  const seenKeys = useRef<Set<string> | null>(null);
  const seenLevel = useRef<number | null>(null);
  const [current, setCurrent] = useState<Celebration | null>(null);
  const scale = useSharedValue(1);

  const keys = completedKeys(summary);
  const keysSignature = keys.join("|");
  const level = summary.level.level;

  useEffect(() => {
    const previous = seenKeys.current;
    const previousLevel = seenLevel.current;
    seenKeys.current = new Set(keys);
    seenLevel.current = level;
    if (previous === null || previousLevel === null) return;

    const freshBadge = summary.badges.find(
      (b) => b.earned && !previous.has(`badge:${b.id}`),
    );
    const freshMission = allMissions(summary).find(
      (m) => m.done && !previous.has(`mission:${m.id}`),
    );
    let next: Celebration | null = null;
    if (level > previousLevel) {
      next = {
        key: `level:${level}`,
        kind: "level",
        title: t("missions.celebrate.level", { level }),
        body: t(`missions.levelNames.${level}`),
      };
    } else {
      if (freshBadge) {
        next = {
          key: `badge:${freshBadge.id}`,
          kind: "badge",
          title: t("missions.celebrate.badge"),
          body: t(`missions.badges.names.${freshBadge.id}`),
        };
      } else if (freshMission) {
        next = {
          key: `mission:${freshMission.id}`,
          kind: "mission",
          title: t("missions.celebrate.mission"),
          body: t(`missions.names.${freshMission.id}`),
        };
      }
    }
    if (!next) return;
    setCurrent(next);
    scale.set(reduced ? 1 : 0.85);
    scale.set(springTo(1, reduced));
    // Haptics are unavailable on some devices and on most desktops.
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
      () => {},
    );
    // `keys` and `summary` are covered by `keysSignature`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keysSignature, level]);

  useEffect(() => {
    if (!current) return;
    const timer = setTimeout(() => setCurrent(null), CELEBRATION_MS);
    return () => clearTimeout(timer);
  }, [current]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));

  if (!current) return null;
  const Icon =
    current.kind === "level"
      ? Trophy
      : current.kind === "badge"
        ? Award
        : Sparkles;

  return (
    <Animated.View
      testID={testID}
      accessible
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      accessibilityLabel={`${current.title}. ${current.body}`}
      style={[
        {
          flexDirection: "row",
          alignItems: "center",
          gap: theme.spacing.s12,
          padding: theme.spacing.s16,
          borderRadius: theme.radius.inner,
          backgroundColor: theme.colors.bgInverse,
        },
        animatedStyle,
      ]}
    >
      <Icon size={28} strokeWidth={1.75} color={theme.colors.textOnAccent} />
      <View style={{ flex: 1 }}>
        <Text variant="bodyStrong" tone="onAccent">
          {current.title}
        </Text>
        <Text variant="caption" tone="onAccent">
          {current.body}
        </Text>
      </View>
    </Animated.View>
  );
}
