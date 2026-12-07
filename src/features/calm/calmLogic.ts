/**
 * Check-ins, persistent symptom doctor triggers, and paced breathing logic
 * (master prompt 5.4, 6.2, decision 1 & 4).
 */
import { getContent, type ContentDocument } from '@/content';
import type { SheddingOrBreakage, SheddingVsUsual } from '@/db/schema';
import { parseLocalDate } from '@/features/habits/streaks';

export const EVENING_STRESS_TAGS = [
  'work',
  'sleep',
  'health',
  'family',
  'money',
  'other',
] as const;

export type EveningStressTag = (typeof EVENING_STRESS_TAGS)[number];

export interface ScalpCheckinRecord {
  id: string;
  localDate: string;
  itch: number;
  flaking: number;
  oiliness: number;
  tenderness: number;
  sheddingVsUsual: SheddingVsUsual;
  sheddingOrBreakage: SheddingOrBreakage | null;
}

export interface PersistentDoctorTriggerResult {
  shouldShowDermatologistCard: boolean;
  matchedTriggerIds: string[];
  reasons: string[];
}

/**
 * Evaluates weekly scalp check-in history against `see_a_doctor_triggers`:
 * - Persistent scalp symptoms: itch >= 2, flaking >= 2, or tenderness >= 2
 *   across at least 2 consecutive weekly check-ins (2-4 weeks).
 * - Prolonged shedding: "more" shedding reported spanning > 90 days (3 months)
 *   without returning to "same" or "less".
 */
export function evaluatePersistentScalpTriggers(
  checkins: readonly ScalpCheckinRecord[],
  doc: ContentDocument = getContent()
): PersistentDoctorTriggerResult {
  if (checkins.length === 0) {
    return { shouldShowDermatologistCard: false, matchedTriggerIds: [], reasons: [] };
  }

  const sorted = [...checkins].sort((a, b) => a.localDate.localeCompare(b.localDate));
  const matchedTriggerIds: string[] = [];

  // Check consecutive elevated scalp symptoms (last 2+ check-ins)
  const latestTwo = sorted.slice(-2);
  const persistentScalp =
    latestTwo.length >= 2 &&
    latestTwo.every((c) => c.itch >= 2 || c.flaking >= 2 || c.tenderness >= 2);
  if (persistentScalp) {
    matchedTriggerIds.push('scalp_symptoms');
  }

  // Check prolonged "more" shedding streak (> 90 days from first consecutive 'more' to latest 'more')
  const latest = sorted[sorted.length - 1]!;
  if (latest.sheddingVsUsual === 'more') {
    let firstMoreDate = latest.localDate;
    for (let i = sorted.length - 2; i >= 0; i--) {
      if (sorted[i]!.sheddingVsUsual === 'more') {
        firstMoreDate = sorted[i]!.localDate;
      } else {
        break;
      }
    }
    const spanDays =
      (parseLocalDate(latest.localDate).getTime() - parseLocalDate(firstMoreDate).getTime()) /
      (24 * 60 * 60 * 1000);
    if (spanDays >= 90) {
      matchedTriggerIds.push('prolonged_shedding');
    }
  }

  const triggerMap = new Map(doc.see_a_doctor_triggers.map((t) => [t.id, t.user_reports]));
  const reasons = matchedTriggerIds
    .map((id) => triggerMap.get(id))
    .filter((v): v is string => Boolean(v));

  return {
    shouldShowDermatologistCard: matchedTriggerIds.length > 0,
    matchedTriggerIds,
    reasons,
  };
}

// ---------------------------------------------------------------------------
// Paced breathing timing (decision 4: custom timings only; 2-10 minutes)
// ---------------------------------------------------------------------------

export interface BreathingConfig {
  inhaleSeconds: number;
  holdSeconds: number;
  exhaleSeconds: number;
  /** Total session duration in seconds (120..600). */
  plannedDurationSeconds: number;
}

export const DEFAULT_BREATHING_CONFIG: BreathingConfig = {
  // TODO(content): No breathing presets exist in `data/evidence-database.json` (decision 4).
  // Starting custom defaults are editable before starting.
  inhaleSeconds: 4,
  holdSeconds: 2,
  exhaleSeconds: 6,
  plannedDurationSeconds: 180,
};

export function clampBreathingConfig(input: BreathingConfig): BreathingConfig {
  return {
    inhaleSeconds: Math.max(1, Math.min(12, Math.round(input.inhaleSeconds))),
    holdSeconds: Math.max(0, Math.min(12, Math.round(input.holdSeconds))),
    exhaleSeconds: Math.max(1, Math.min(16, Math.round(input.exhaleSeconds))),
    plannedDurationSeconds: Math.max(120, Math.min(600, Math.round(input.plannedDurationSeconds))),
  };
}

export type BreathPhase = 'inhale' | 'hold' | 'exhale';

export interface BreathPhaseState {
  phase: BreathPhase;
  phaseRemainingSeconds: number;
  phaseProgress: number;
}

export function getBreathPhaseAt(config: BreathingConfig, elapsedSeconds: number): BreathPhaseState {
  const c = clampBreathingConfig(config);
  const cycle = c.inhaleSeconds + c.holdSeconds + c.exhaleSeconds;
  const pos = ((elapsedSeconds % cycle) + cycle) % cycle;

  if (pos < c.inhaleSeconds) {
    return {
      phase: 'inhale',
      phaseRemainingSeconds: Math.ceil(c.inhaleSeconds - pos),
      phaseProgress: pos / c.inhaleSeconds,
    };
  }
  if (c.holdSeconds > 0 && pos < c.inhaleSeconds + c.holdSeconds) {
    const holdPos = pos - c.inhaleSeconds;
    return {
      phase: 'hold',
      phaseRemainingSeconds: Math.ceil(c.holdSeconds - holdPos),
      phaseProgress: holdPos / c.holdSeconds,
    };
  }
  const exhalePos = pos - c.inhaleSeconds - c.holdSeconds;
  return {
    phase: 'exhale',
    phaseRemainingSeconds: Math.ceil(c.exhaleSeconds - exhalePos),
    phaseProgress: exhalePos / c.exhaleSeconds,
  };
}

export function formatSleepMinutes(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}
