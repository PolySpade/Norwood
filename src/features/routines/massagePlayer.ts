/**
 * Guided massage player logic (master prompt 5.2, section 12 tests).
 *
 * Rules enforced here:
 * - Step timings sum to the routine's stated minutes.
 * - Region rotation cycles through the three scalp regions in order.
 * - Pressure wording comes ONLY from `massage.pressure_guidance_for_app`,
 *   excluding the developer note about force numbers and redness.
 * - Evidence sheet NEVER exposes study force numbers, device brands
 *   (e.g. Panasonic), rpm figures, or the redness target.
 * - Tracking stats show sessions this week, forgiving streak, and total hours
 *   as a neutral number with NO target and NO 36-hour / 4.5-month promise.
 */
import { getContent, isEntryHidden, type ContentDocument } from '@/content';
import { calculateForgivingStreak, weekStartKey } from '@/features/habits/streaks';

/**
 * Default three scalp regions rotated by press-pinch-stretch routines.
 * Overridden by `massage.region_rotation_order` in `data/evidence-database.json` when present.
 */
export const ROTATION_REGIONS = ['frontal_temporal', 'vertex', 'sides_back'] as const;
export type RotationRegionId = (typeof ROTATION_REGIONS)[number];

const VALID_ROTATION_REGIONS = new Set<string>(ROTATION_REGIONS);

export function resolveRotationOrder(doc: ContentDocument = getContent()): readonly RotationRegionId[] {
  const configured = doc.massage.region_rotation_order;
  if (!configured || configured.length === 0) return ROTATION_REGIONS;
  const filtered = configured.filter((id): id is RotationRegionId =>
    VALID_ROTATION_REGIONS.has(id)
  );
  return filtered.length > 0 ? filtered : ROTATION_REGIONS;
}

/**
 * Pick the region of the day based on the count of completed press-pinch-stretch
 * sessions. Cycles deterministically through the configured rotation order.
 */
export function nextRotationRegion(
  completedRotationRunsCount: number,
  order: readonly RotationRegionId[] = ROTATION_REGIONS
): RotationRegionId {
  const activeOrder = order.length > 0 ? order : ROTATION_REGIONS;
  const safeCount = Math.max(0, Math.floor(completedRotationRunsCount));
  return activeOrder[safeCount % activeOrder.length]!;
}

/**
 * Resolve a step's zone id (expanding `region_of_the_day` to the active region).
 */
export function resolveStepZone(stepZone: string, regionOfTheDay: RotationRegionId): string {
  return stepZone === 'region_of_the_day' ? regionOfTheDay : stepZone;
}

/**
 * Check whether a technique uses the 1-2 second hold-and-move pulse cue
 * (press, pinch, stretch per master prompt 5.2).
 */
export function usesHoldMovePulse(techniqueId: string): boolean {
  return techniqueId === 'press' || techniqueId === 'pinch' || techniqueId === 'stretch';
}

/**
 * User-facing pressure guidance sentence from `massage.pressure_guidance_for_app`.
 * Strips the trailing developer instruction sentence ("The app does not show...").
 */
export function getSafePressureGuidance(doc: ContentDocument = getContent()): string {
  const raw = doc.massage.pressure_guidance_for_app;
  const firstSentence = raw.split(/\.\s+/)[0] ?? raw;
  return firstSentence.endsWith('.') ? firstSentence : `${firstSentence}.`;
}

/**
 * User-facing shedding notice from `massage.shedding_notice`.
 * Keeps the factual study observation sentence and strips the internal app-routing sentence.
 */
export function getSafeSheddingNotice(doc: ContentDocument = getContent()): string {
  const raw = doc.massage.shedding_notice;
  const firstSentence = raw.split(/\.\s+/)[0] ?? raw;
  return firstSentence.endsWith('.') ? firstSentence : `${firstSentence}.`;
}

export interface PlayerStep {
  index: number;
  zoneId: string;
  zoneLabel: string | null;
  techniqueId: string;
  instruction: string | null;
  seconds: number;
  pulseCue: boolean;
}

export interface ResolvedMassageSession {
  routineId: string;
  name: string;
  minutes: number;
  totalSeconds: number;
  deviceModeAvailable: boolean;
  isStressRoutine: boolean;
  regionOfTheDay: RotationRegionId | null;
  steps: PlayerStep[];
}

export function buildMassageSession(
  routineId: string,
  completedRotationRunsCount: number,
  options: { deviceMode?: boolean } = {},
  doc: ContentDocument = getContent()
): ResolvedMassageSession | null {
  if (isEntryHidden(doc.massage)) return null;
  const routine = doc.massage.routines.find((r) => r.id === routineId && !isEntryHidden(r));
  if (!routine) return null;

  const zoneLabels = new Map(doc.massage.zones.map((z) => [z.id, z.label]));
  const techniqueHow = new Map(doc.massage.techniques.map((t) => [t.id, t.how]));
  const usesRotation = routine.steps.some((s) => s.zone === 'region_of_the_day');
  const regionOfTheDay = usesRotation
    ? nextRotationRegion(completedRotationRunsCount, resolveRotationOrder(doc))
    : null;

  // Device mode for `daily_4`: a single plain 4-minute timer (master prompt 5.2).
  if (options.deviceMode && routine.id === 'daily_4') {
    const totalSeconds = routine.minutes * 60;
    return {
      routineId: routine.id,
      name: routine.name,
      minutes: routine.minutes,
      totalSeconds,
      deviceModeAvailable: true,
      isStressRoutine: routine.hair_claim_allowed === false,
      regionOfTheDay: null,
      steps: [
        {
          index: 0,
          zoneId: 'whole_scalp',
          zoneLabel: null,
          techniqueId: 'device',
          instruction: null,
          seconds: totalSeconds,
          pulseCue: false,
        },
      ],
    };
  }

  const steps: PlayerStep[] = routine.steps.map((step, index) => {
    const resolvedZone = regionOfTheDay ? resolveStepZone(step.zone, regionOfTheDay) : step.zone;
    const zoneLabel = step.label ?? zoneLabels.get(resolvedZone) ?? null;
    // Only show technique `how` when it matches the zone safely (avoid showing scalp text on neck stretches).
    const rawHow = techniqueHow.get(step.technique) ?? null;
    const safeHow =
      resolvedZone === 'neck_shoulders' && step.technique === 'stretch' ? null : rawHow;
    return {
      index,
      zoneId: resolvedZone,
      zoneLabel,
      techniqueId: step.technique,
      instruction: safeHow,
      seconds: step.seconds,
      pulseCue: usesHoldMovePulse(step.technique) && resolvedZone !== 'neck_shoulders',
    };
  });

  return {
    routineId: routine.id,
    name: routine.name,
    minutes: routine.minutes,
    totalSeconds: steps.reduce((sum, s) => sum + s.seconds, 0),
    deviceModeAvailable: Boolean(routine.device_option),
    isStressRoutine: routine.hair_claim_allowed === false,
    regionOfTheDay,
    steps,
  };
}

export interface SafeMassageStudyView {
  id: string;
  who: string;
  findings: string | null;
  notReported: string[];
  note: string | null;
  source: string;
}

export interface SafeMassageEvidenceSheet {
  honestSummary: string;
  fidelity: string;
  study: SafeMassageStudyView | null;
  interventionSummary: string | null;
  interventionLimitations: string | null;
  sources: string[];
}

/**
 * Builds the "About the evidence" sheet for a massage routine.
 * Deliberately excludes `study_forces` (lb, redness) and `what_was_done`
 * (contains device brand name "Panasonic" and "170 rpm" in `koyama_2016`),
 * using safe fields (`who`, `findings`, `not_reported`, `source`) plus the
 * `scalp_massage` intervention's `what_studies_found` / `limitations`.
 */
export function buildSafeMassageEvidenceSheet(
  routineId: string,
  doc: ContentDocument = getContent()
): SafeMassageEvidenceSheet | null {
  if (isEntryHidden(doc.massage)) return null;
  const routine = doc.massage.routines.find((r) => r.id === routineId && !isEntryHidden(r));
  if (!routine) return null;

  const study = doc.massage.studies.find((s) => s.id === routine.based_on);
  const intervention = doc.interventions.find(
    (item) => item.id === 'scalp_massage' && !isEntryHidden(item)
  );

  const sources = new Set<string>();
  if (study?.source) sources.add(study.source);
  if (routine.hair_claim_allowed !== false && intervention) {
    for (const s of intervention.sources) sources.add(s);
  }

  return {
    honestSummary: doc.massage.honest_summary,
    fidelity: routine.fidelity,
    study: study
      ? {
          id: study.id,
          who: study.who,
          findings: study.findings ?? null,
          notReported: study.not_reported,
          note: study.note ?? null,
          source: study.source,
        }
      : null,
    interventionSummary:
      routine.hair_claim_allowed === false ? null : (intervention?.what_studies_found ?? null),
    interventionLimitations:
      routine.hair_claim_allowed === false ? null : (intervention?.limitations ?? null),
    sources: [...sources],
  };
}

export interface MassageTrackingSummary {
  sessionsThisWeek: number;
  streak: number;
  /** Neutral total hours to date, rounded to 1 decimal place. No target. */
  totalHours: number;
  totalMinutes: number;
}

export interface CompletedMassageRun {
  localDate: string;
  durationSeconds: number;
}

export function summarizeMassageTracking(
  runs: readonly CompletedMassageRun[],
  today: string
): MassageTrackingSummary {
  const currentWeek = weekStartKey(today);
  let sessionsThisWeek = 0;
  let totalSeconds = 0;

  for (const run of runs) {
    totalSeconds += Math.max(0, run.durationSeconds);
    if (run.localDate <= today && weekStartKey(run.localDate) === currentWeek) {
      sessionsThisWeek += 1;
    }
  }

  const streakResult = calculateForgivingStreak({
    completedDates: runs.map((r) => r.localDate),
    today,
  });

  const totalMinutes = Math.round(totalSeconds / 60);
  const totalHours = Math.round((totalSeconds / 3600) * 10) / 10;

  return {
    sessionsThisWeek,
    streak: streakResult.currentStreak,
    totalHours,
    totalMinutes,
  };
}
