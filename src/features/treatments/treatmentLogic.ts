/**
 * Treatment presets logic (master prompt 5.5, decisions 3, 11, 12, section 12 tests).
 *
 * Enforces every safety gate and schedule rule:
 * - Finasteride (tablet and scalp spray) and dutasteride: hidden for users who selected
 *   female, prefer_not_to_say, skipped sex, or are under 18. Cannot be created without
 *   explicit prescription confirmation.
 * - Oral minoxidil and spironolactone: not offered under 18, prescription confirmation.
 * - Minoxidil (topical): label confirmation gate, variant & schedule picker,
 *   < 8 hour spacing notice for twice-daily logs, 2- and 4-month photo checkpoints,
 *   non-blocking sudden/patchy screener card.
 * - Ketoconazole shampoo: 1% OTC vs 2% prescribed (gate). 1% enforces >= 3-day gap
 *   between chosen weekdays, 8-week course counter pausing at week 8 with `after_course`,
 *   and week-4 flaking check. 2% is free-form per doctor's directions (decision 12).
 * - Other prescription & generic presets: schedule/reminder + side-effect log, no dose field.
 */
import {
  getContent,
  isEntryHidden,
  isFieldHidden,
  type ContentDocument,
  type Intervention,
  type TreatmentPreset,
} from '@/content';
import type { DayOfWeek, IntakeSchedule, Sex } from '@/db/schema';
import { parseLocalDate } from '@/features/habits/streaks';

export interface UserEligibility {
  isAdult: boolean;
  sex: Sex | null;
}

export const GENERIC_TREATMENT_PRESETS = [
  { id: 'generic_daily_tablet', scheduleKind: 'daily' as const },
  { id: 'generic_twice_daily_topical', scheduleKind: 'daily' as const },
  { id: 'generic_weekday_shampoo', scheduleKind: 'weekdays' as const },
  { id: 'generic_every_n_days', scheduleKind: 'every_n_days' as const },
] as const;

const GENERIC_TREATMENT_NAMES: Record<string, string> = {
  generic_daily_tablet: 'Daily tablet',
  generic_twice_daily_topical: 'Twice-daily topical',
  generic_weekday_shampoo: 'Shampoo on set weekdays',
  generic_every_n_days: 'Every few days',
};

/**
 * Name to show for a saved treatment. Generic schedules added without a name
 * used to be saved under their internal id, so those are replaced here too.
 */
export function readableTreatmentName(name: string | null | undefined, presetId: string): string {
  const own = name?.trim();
  if (own && own !== presetId) return own;
  return GENERIC_TREATMENT_NAMES[presetId] ?? presetId;
}

export type GenericTreatmentPresetId = (typeof GENERIC_TREATMENT_PRESETS)[number]['id'];

/** Labelled for men only: finasteride (tablet and spray) and dutasteride. */
const MEN_ONLY_PRESET_IDS: ReadonlySet<string> = new Set([
  'finasteride',
  'finasteride_topical',
  'dutasteride',
]);

/** Not offered under 18. */
const ADULT_ONLY_PRESET_IDS: ReadonlySet<string> = new Set([
  ...MEN_ONLY_PRESET_IDS,
  'minoxidil_topical',
  'minoxidil_oral',
  'spironolactone',
]);

/** Need the "A doctor prescribed this for me" confirmation before they can be created. */
const PRESCRIPTION_PRESET_IDS: ReadonlySet<string> = new Set([
  ...MEN_ONLY_PRESET_IDS,
  'minoxidil_oral',
  'spironolactone',
  'other_prescription',
]);

/**
 * Men-only presets are ONLY offered to adults (18+) who selected `sex === 'male'`
 * (decision 3). Minoxidil and the other prescription medicines are not offered under 18.
 */
export function isPresetEligible(presetId: string, user: UserEligibility): boolean {
  if (!user.isAdult && ADULT_ONLY_PRESET_IDS.has(presetId)) return false;
  if (MEN_ONLY_PRESET_IDS.has(presetId)) {
    return user.isAdult && user.sex === 'male';
  }
  return true;
}

/** True when the preset needs the "A doctor prescribed this for me" confirmation. */
export function requiresPrescriptionConfirmation(
  presetId: string,
  strength?: string | null
): boolean {
  return (
    PRESCRIPTION_PRESET_IDS.has(presetId) ||
    (presetId === 'ketoconazole_shampoo' && strength === '2_rx')
  );
}

export function listEligibleTreatmentPresets(
  user: UserEligibility,
  doc: ContentDocument = getContent()
): TreatmentPreset[] {
  if (isEntryHidden(doc.treatment_presets)) return [];
  return doc.treatment_presets.presets.filter(
    (preset) => !isEntryHidden(preset) && isPresetEligible(preset.id, user)
  );
}

/**
 * Presets the user ticked in onboarding ("Are you already using any of these?")
 * that still have no reminder set up, in the order they were picked. Presets
 * the user is not eligible for, or that content review has hidden, are left out.
 */
export function listPendingOnboardingPresets(
  selectedPresetIds: readonly string[],
  treatments: readonly { presetId: string }[],
  user: UserEligibility,
  doc: ContentDocument = getContent()
): TreatmentPreset[] {
  const eligible = listEligibleTreatmentPresets(user, doc);
  const alreadySetUp = new Set(treatments.map((tr) => tr.presetId));
  const seen = new Set<string>();
  const pending: TreatmentPreset[] = [];
  for (const id of selectedPresetIds) {
    if (seen.has(id) || alreadySetUp.has(id)) continue;
    seen.add(id);
    const preset = eligible.find((p) => p.id === id);
    if (preset) pending.push(preset);
  }
  return pending;
}

export interface CreateTreatmentValidationInput {
  presetId: string;
  user: UserEligibility;
  gateConfirmed: boolean;
  strength?: '1_otc' | '2_rx' | null;
  schedule: IntakeSchedule;
  name?: string | null;
}

export interface ValidationResult {
  ok: boolean;
  error?:
    | 'under_age_or_ineligible'
    | 'gate_confirmation_required'
    | 'ketoconazole_gap_too_short'
    | 'ketoconazole_days_required'
    | 'name_required';
}

/**
 * Circular gap in days between two weekdays (0..6).
 * E.g. Monday (1) and Thursday (4) -> gaps are 3 and 4 -> min gap is 3.
 * Monday (1) and Wednesday (3) -> gaps are 2 and 5 -> min gap is 2 (rejected for 1% keto!).
 */
export function minWeekdayGap(days: readonly DayOfWeek[]): number {
  const unique = Array.from(new Set(days)).sort((a, b) => a - b);
  if (unique.length <= 1) return 7;
  let minGap = 7;
  for (let i = 0; i < unique.length; i++) {
    const cur = unique[i]!;
    const next = unique[(i + 1) % unique.length]!;
    const gap = i + 1 < unique.length ? next - cur : 7 - cur + next;
    if (gap < minGap) minGap = gap;
  }
  return minGap;
}

/**
 * Ketoconazole 1% OTC enforces a 3-4 day gap between scheduled weekdays.
 * Any two weekdays fewer than 3 days apart are rejected.
 */
export function isValidKetoconazoleOtcWeekdays(days: readonly DayOfWeek[]): boolean {
  const unique = Array.from(new Set(days));
  if (unique.length === 0 || unique.length > 2) return false;
  if (unique.length === 1) return true;
  return minWeekdayGap(unique) >= 3;
}

export function validateTreatmentCreation(input: CreateTreatmentValidationInput): ValidationResult {
  if (!isPresetEligible(input.presetId, input.user)) {
    return { ok: false, error: 'under_age_or_ineligible' };
  }

  const requiresGate =
    input.presetId === 'minoxidil_topical' ||
    requiresPrescriptionConfirmation(input.presetId, input.strength);

  if (requiresGate && !input.gateConfirmed) {
    return { ok: false, error: 'gate_confirmation_required' };
  }

  if (input.presetId === 'other_prescription' && !(input.name && input.name.trim())) {
    return { ok: false, error: 'name_required' };
  }

  // Decision 12: 3-4 day gap applies to 1% OTC ketoconazole only; 2% Rx is free-form.
  if (input.presetId === 'ketoconazole_shampoo' && input.strength !== '2_rx') {
    if (input.schedule.kind !== 'weekdays' || input.schedule.days.length === 0) {
      return { ok: false, error: 'ketoconazole_days_required' };
    }
    if (!isValidKetoconazoleOtcWeekdays(input.schedule.days)) {
      return { ok: false, error: 'ketoconazole_gap_too_short' };
    }
  }

  return { ok: true };
}

// ---------------------------------------------------------------------------
// Minoxidil rules
// ---------------------------------------------------------------------------

export const EIGHT_HOURS_MS = 8 * 60 * 60 * 1000;

/**
 * Twice-daily minoxidil spacing check: returns true if the new application is
 * under 8 hours after a prior application on the same day / recent window.
 */
export function isMinoxidilSpacingTooClose(
  priorTakenAtMs: readonly number[],
  newTakenAtMs: number
): boolean {
  return priorTakenAtMs.some((ts) => {
    const diff = newTakenAtMs - ts;
    return diff >= 0 && diff < EIGHT_HOURS_MS;
  });
}

/** Whether logging this treatment now should show the 12-hour spacing notice. */
export function needsMinoxidilSpacingNotice(
  treatment: { id: string; presetId: string; schedule: IntakeSchedule },
  logs: readonly { treatmentId: string; takenAt: number }[],
  takenAt: number
): boolean {
  return (
    treatment.presetId === 'minoxidil_topical' &&
    treatment.schedule.kind === 'daily' &&
    treatment.schedule.times.length >= 2 &&
    isMinoxidilSpacingTooClose(
      logs.filter((l) => l.treatmentId === treatment.id).map((l) => l.takenAt),
      takenAt
    )
  );
}

/**
 * Decision 11: if the onboarding screener recorded sudden or patchy loss,
 * show the matching minoxidil label fact and dermatologist card before setup (card, not block).
 */
export function shouldShowMinoxidilScreenerCard(
  screenerTriggers: readonly string[],
  doc: ContentDocument = getContent()
): { show: boolean; labelFact: string | null } {
  const hit = screenerTriggers.includes('sudden') || screenerTriggers.includes('patchy');
  if (!hit) return { show: false, labelFact: null };
  const preset = doc.treatment_presets.presets.find((p) => p.id === 'minoxidil_topical');
  const fact =
    preset?.label_facts.find((f) => /sudden|patchy/i.test(f)) ?? null;
  return { show: true, labelFact: fact };
}

// ---------------------------------------------------------------------------
// Ketoconazole 8-week course & week-4 flaking check
// ---------------------------------------------------------------------------

export interface KetoconazoleCourseStatus {
  /** 1-based week number in the course. */
  weekNumber: number;
  /** Capped display week (1..8). */
  displayWeek: number;
  totalWeeks: 8;
  /** True at week 4+ to ask whether flaking has improved. */
  showWeek4FlakingCheck: boolean;
  /** True once 8 full weeks (56 days) have elapsed -> pause reminders & show `after_course`. */
  courseComplete: boolean;
  shouldPauseReminders: boolean;
  afterCourseText: string | null;
  week4DoctorFact: string | null;
}

export function evaluateKetoconazoleCourse(
  courseStartDate: string | null,
  today: string,
  strength: string | null,
  doc: ContentDocument = getContent()
): KetoconazoleCourseStatus | null {
  // Decision 12: 8-week course applies to 1% OTC only.
  if (strength === '2_rx' || !courseStartDate) return null;

  const startMs = parseLocalDate(courseStartDate).getTime();
  const todayMs = parseLocalDate(today).getTime();
  const elapsedDays = Math.max(0, Math.floor((todayMs - startMs) / (24 * 60 * 60 * 1000)));
  const weekNumber = Math.floor(elapsedDays / 7) + 1;
  const courseComplete = elapsedDays >= 56; // 8 full weeks completed

  const preset = doc.treatment_presets.presets.find((p) => p.id === 'ketoconazole_shampoo');
  const week4DoctorFact =
    preset?.label_facts.find((f) => /2-4 weeks/i.test(f)) ?? null;

  return {
    weekNumber,
    displayWeek: Math.min(8, weekNumber),
    totalWeeks: 8,
    showWeek4FlakingCheck: weekNumber >= 4 && !courseComplete,
    courseComplete,
    shouldPauseReminders: courseComplete,
    afterCourseText: preset?.after_course ?? null,
    week4DoctorFact,
  };
}

// ---------------------------------------------------------------------------
// Progress checkpoints (Minoxidil 2 & 4 months; Finasteride 3 & 12 months)
// ---------------------------------------------------------------------------

export interface TreatmentCheckpoint {
  months: number;
  reached: boolean;
  labelFactQuote: string | null;
}

export function evaluateTreatmentCheckpoints(
  presetId: string,
  courseStartDate: string | null,
  today: string,
  doc: ContentDocument = getContent()
): TreatmentCheckpoint[] {
  if (!courseStartDate) return [];
  const preset = doc.treatment_presets.presets.find((p) => p.id === presetId);
  const startMs = parseLocalDate(courseStartDate).getTime();
  const todayMs = parseLocalDate(today).getTime();
  const elapsedDays = Math.max(0, Math.floor((todayMs - startMs) / (24 * 60 * 60 * 1000)));

  if (presetId === 'minoxidil_topical') {
    const quote = preset?.label_facts.find((f) => /2 months/i.test(f)) ?? null;
    return [
      { months: 2, reached: elapsedDays >= 60, labelFactQuote: quote },
      { months: 4, reached: elapsedDays >= 120, labelFactQuote: quote },
    ];
  }

  if (presetId === 'finasteride') {
    const quote3 = preset?.label_facts.find((f) => /three months/i.test(f)) ?? null;
    const quote12 = preset?.label_facts.find((f) => /12 months/i.test(f)) ?? null;
    return [
      { months: 3, reached: elapsedDays >= 90, labelFactQuote: quote3 },
      { months: 12, reached: elapsedDays >= 365, labelFactQuote: quote12 },
    ];
  }

  return [];
}

/**
 * Returns visible `stop_and_see_doctor` items for a preset, respecting field review flags
 * (for example `finasteride.stop_and_see_doctor_needs_review: true`).
 */
export function getVisibleStopAndSeeDoctor(preset: TreatmentPreset): string[] {
  if (!preset.stop_and_see_doctor) return [];
  if (isFieldHidden(preset, 'stop_and_see_doctor')) return [];
  return preset.stop_and_see_doctor;
}

/**
 * Returns the PSA blood-test tip from a preset's `label_facts`, for the
 * medicines whose label mentions the test (finasteride, dutasteride).
 */
export function getPsaTip(presetId: string, doc: ContentDocument = getContent()): string | null {
  const preset = doc.treatment_presets.presets.find((p) => p.id === presetId);
  return preset?.label_facts.find((f) => /PSA/i.test(f)) ?? null;
}

/**
 * Returns the PSA blood-test tip from finasteride's `label_facts`.
 */
export function getFinasteridePsaTip(doc: ContentDocument = getContent()): string | null {
  return getPsaTip('finasteride', doc);
}

export function getLinkedIntervention(
  preset: TreatmentPreset,
  doc: ContentDocument = getContent()
): Intervention | null {
  if (!preset.intervention) return null;
  const item = doc.interventions.find((entry) => entry.id === preset.intervention);
  if (!item || isEntryHidden(item)) return null;
  return item;
}
