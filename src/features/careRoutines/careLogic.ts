/**
 * Care routines logic (master prompt 5.3, section 12 tests).
 *
 * Covers:
 * - Scalp oil gate evaluation (profile conditions, latest scalp check-in, pre-session check)
 * - Patch test state machine (24h and 48h check-ins; any reaction blocks `rosemary_coconut_scalp`)
 * - Mix card safety note gated on `isFieldHidden(mix, 'dilution_basis')`
 * - Custom routines with fixed "Your own routine - not reviewed" label and no grade
 */
import { getContent, isEntryHidden, isFieldHidden, type CareRoutine, type ContentDocument } from '@/content';
import type { HairProfileAnswers, PatchCheckResult, PatchTestOutcome } from '@/db/schema';
import { evaluateHairProfileEffects } from '@/features/hairProfile/hairProfileEffects';

export const CUSTOM_ROUTINE_LABEL = 'Your own routine - not reviewed';
export const HOURS_24_MS = 24 * 60 * 60 * 1000;
export const HOURS_48_MS = 48 * 60 * 60 * 1000;

export interface ScalpOilGateInput {
  hairProfileAnswers: HairProfileAnswers;
  /** User reported dandruff, seborrheic dermatitis, scalp psoriasis or eczema. */
  hasScalpCondition?: boolean;
  /** Latest weekly scalp check-in ratings (0-3), if any. */
  latestScalpCheckin?: { flaking: number; itch: number } | null;
  /** True if the pre-session check was answered Yes today. */
  preSessionCheckYes?: boolean;
}

export type ScalpOilGateReason =
  | 'scalp_condition_or_profile'
  | 'recent_flaking_or_itch'
  | 'pre_session_check_yes';

export interface ScalpOilGateResult {
  blocked: boolean;
  reasons: ScalpOilGateReason[];
  offerLengthsOnly: boolean;
  explanation: string;
  sources: string[];
}

/**
 * Evaluates `care_routines.scalp_oil_gate.block_scalp_oil_when`.
 * Blocks putting oil on the scalp whenever any of the 3 conditions hold,
 * offering the lengths-only option with the database explanation.
 */
export function evaluateScalpOilGate(
  input: ScalpOilGateInput,
  doc: ContentDocument = getContent()
): ScalpOilGateResult {
  const reasons: ScalpOilGateReason[] = [];
  const profileEffects = evaluateHairProfileEffects(input.hairProfileAnswers);

  if (input.hasScalpCondition || profileEffects.triggersScalpOilGate) {
    reasons.push('scalp_condition_or_profile');
  }
  if (
    input.latestScalpCheckin &&
    (input.latestScalpCheckin.flaking >= 2 || input.latestScalpCheckin.itch >= 2)
  ) {
    reasons.push('recent_flaking_or_itch');
  }
  if (input.preSessionCheckYes) {
    reasons.push('pre_session_check_yes');
  }

  const blocked = reasons.length > 0;
  return {
    blocked,
    reasons,
    offerLengthsOnly: blocked,
    explanation: doc.care_routines.scalp_oil_gate.why,
    sources: doc.care_routines.scalp_oil_gate.sources,
  };
}

export interface PatchTestRecord {
  id: string;
  routineId: string;
  startedAt: number;
  check24hResult: PatchCheckResult | null;
  check24hAt: number | null;
  check48hResult: PatchCheckResult | null;
  check48hAt: number | null;
  outcome: PatchTestOutcome;
}

export type PatchTestGateState =
  | 'not_required'
  | 'required'
  | 'waiting_24h'
  | 'due_24h'
  | 'waiting_48h'
  | 'due_48h'
  | 'passed'
  | 'blocked_reaction';

export interface PatchTestEvaluation {
  state: PatchTestGateState;
  canRunRoutine: boolean;
  showDermatologistCard: boolean;
  nextCheckAtMs: number | null;
}

export function requiresPatchTest(routineId: string, doc: ContentDocument = getContent()): boolean {
  return doc.care_routines.patch_test.required_for.includes(routineId);
}

/**
 * Evaluate whether the user can run a care routine that requires a patch test.
 * Any reaction on any test blocks the routine and surfaces the dermatologist card.
 */
export function evaluatePatchTestGate(
  routineId: string,
  records: readonly PatchTestRecord[],
  nowMs: number,
  doc: ContentDocument = getContent()
): PatchTestEvaluation {
  if (!requiresPatchTest(routineId, doc)) {
    return {
      state: 'not_required',
      canRunRoutine: true,
      showDermatologistCard: false,
      nextCheckAtMs: null,
    };
  }

  const matching = records
    .filter((r) => r.routineId === routineId)
    .sort((a, b) => b.startedAt - a.startedAt);

  // Any reaction at any check permanently blocks the routine.
  const hasReaction = matching.some(
    (r) =>
      r.outcome === 'reaction' ||
      r.check24hResult === 'reaction' ||
      r.check48hResult === 'reaction'
  );
  if (hasReaction) {
    return {
      state: 'blocked_reaction',
      canRunRoutine: false,
      showDermatologistCard: true,
      nextCheckAtMs: null,
    };
  }

  const hasPassed = matching.some(
    (r) =>
      r.outcome === 'passed' ||
      (r.check24hResult === 'no_reaction' && r.check48hResult === 'no_reaction')
  );
  if (hasPassed) {
    return {
      state: 'passed',
      canRunRoutine: true,
      showDermatologistCard: false,
      nextCheckAtMs: null,
    };
  }

  const pending = matching.find((r) => r.outcome === 'pending');
  if (!pending) {
    return {
      state: 'required',
      canRunRoutine: false,
      showDermatologistCard: false,
      nextCheckAtMs: null,
    };
  }

  const due24At = pending.startedAt + HOURS_24_MS;
  const due48At = pending.startedAt + HOURS_48_MS;

  if (!pending.check24hResult) {
    return {
      state: nowMs >= due24At ? 'due_24h' : 'waiting_24h',
      canRunRoutine: false,
      showDermatologistCard: false,
      nextCheckAtMs: due24At,
    };
  }

  return {
    state: nowMs >= due48At ? 'due_48h' : 'waiting_48h',
    canRunRoutine: false,
    showDermatologistCard: false,
    nextCheckAtMs: due48At,
  };
}

/** Compute the updated outcome after recording a 24h or 48h patch test check. */
export function resolvePatchTestOutcome(
  check24hResult: PatchCheckResult | null,
  check48hResult: PatchCheckResult | null
): PatchTestOutcome {
  if (check24hResult === 'reaction' || check48hResult === 'reaction') {
    return 'reaction';
  }
  if (check24hResult === 'no_reaction' && check48hResult === 'no_reaction') {
    return 'passed';
  }
  return 'pending';
}

export interface MixCardView {
  dilution: string;
  rule: string;
  alternative: string;
  /** True while `dilution_basis` carries an uncleared review flag. */
  showPharmacistCaution: boolean;
}

export function buildMixCard(routine: CareRoutine): MixCardView | null {
  if (!routine.mix) return null;
  return {
    dilution: routine.mix.dilution,
    rule: routine.mix.rule,
    alternative: routine.mix.alternative,
    showPharmacistCaution: isFieldHidden(routine.mix, 'dilution_basis'),
  };
}

export function listVisibleCareRoutines(doc: ContentDocument = getContent()): CareRoutine[] {
  if (isEntryHidden(doc.care_routines)) return [];
  return doc.care_routines.routines.filter((r) => !isEntryHidden(r));
}

export interface CustomRoutineStep {
  label: string;
  seconds: number;
}

export interface CustomRoutine {
  id: string;
  name: string;
  steps: CustomRoutineStep[];
  /** Fixed product label; custom routines never show an evidence grade. */
  reviewLabel: typeof CUSTOM_ROUTINE_LABEL;
  grade: null;
  createdAt: number;
}

export function createCustomRoutineRecord(
  id: string,
  name: string,
  steps: readonly CustomRoutineStep[],
  createdAt: number = Date.now()
): CustomRoutine {
  const cleanName = name.trim();
  if (!cleanName) throw new Error('Custom routine name is required');
  if (steps.length === 0) throw new Error('At least one step is required');
  return {
    id,
    name: cleanName,
    steps: steps.map((s) => ({
      label: s.label.trim(),
      seconds: Math.max(0, Math.floor(s.seconds)),
    })),
    reviewLabel: CUSTOM_ROUTINE_LABEL,
    grade: null,
    createdAt,
  };
}
