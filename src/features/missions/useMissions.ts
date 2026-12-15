import { useMemo } from "react";

import { useAppStore } from "@/data/appStore";
import { toLocalDate } from "@/db/helpers";
import { readSavedAssessment } from "@/features/assessment/norwoodAssessment";
import { listPendingOnboardingPresets } from "@/features/treatments/treatmentLogic";

import {
  buildMissions,
  weekActivityStrip,
  type MissionsInput,
  type MissionsSummary,
} from "./missionsLogic";

export interface UseMissionsResult {
  summary: MissionsSummary;
  week: ReturnType<typeof weekActivityStrip>;
}

/** Missions, level and badges for today, derived from the store's logs. */
export function useMissions(): UseMissionsResult {
  const today = toLocalDate(new Date());
  const habits = useAppStore((s) => s.habits);
  const habitLogs = useAppStore((s) => s.habitLogs);
  const routineRuns = useAppStore((s) => s.routineRuns);
  const morningCheckins = useAppStore((s) => s.morningCheckins);
  const eveningCheckins = useAppStore((s) => s.eveningCheckins);
  const breathingSessions = useAppStore((s) => s.breathingSessions);
  const photoSessions = useAppStore((s) => s.photoSessions);
  const hairProfileAnswers = useAppStore((s) => s.hairProfile.answers);
  const sex = useAppStore((s) => s.hairProfile.sex);
  const isAdult = useAppStore((s) => s.onboarding.isAdult);
  const selectedTreatmentPresets = useAppStore(
    (s) => s.onboarding.selectedTreatmentPresets,
  );
  const treatments = useAppStore((s) => s.treatments);

  return useMemo(() => {
    const input: MissionsInput = {
      today,
      habits,
      habitLogs,
      routineRuns,
      morningCheckins,
      eveningCheckins,
      breathingSessions,
      photoSessions,
      assessmentSaved: readSavedAssessment(hairProfileAnswers) !== null,
      pendingTreatmentSetups: listPendingOnboardingPresets(
        selectedTreatmentPresets,
        treatments,
        {
          isAdult,
          sex,
        },
      ).length,
    };
    return { summary: buildMissions(input), week: weekActivityStrip(input) };
  }, [
    today,
    habits,
    habitLogs,
    routineRuns,
    morningCheckins,
    eveningCheckins,
    breathingSessions,
    photoSessions,
    hairProfileAnswers,
    selectedTreatmentPresets,
    treatments,
    isAdult,
    sex,
  ]);
}
