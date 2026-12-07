/**
 * Hair profile effects (master prompt 4.1, decision 2, section 12 tests).
 *
 * Pure and completely reversible: recomputed directly from the stored
 * `hair_profile.answers` so changing the profile immediately updates or
 * reverts every affected default.
 */
import { resolveShampooProfile, type ResolvedShampooProfile } from '@/content';
import type { HairProfileAnswers } from '@/db/schema';

export type OilAreaDefault = 'lengths_and_ends' | 'scalp_allowed';

export interface HairProfileEffects {
  /** Requested shampoo profile id before review-flag resolution. */
  requestedShampooProfileId: string;
  /** Resolved shampoo profile (falls back to `balanced` if hidden by a flag). */
  shampooProfile: ResolvedShampooProfile;
  /** True when the user's hair profile changed the shampoo match from balanced. */
  shampooMatchedByProfile: boolean;
  /** Oily, flaky, or itchy scalps default oil routines to lengths only. */
  oilRoutineDefaultArea: OilAreaDefault;
  /** True when oily scalp shifted oil routines to lengths only. */
  oilDefaultChangedByProfile: boolean;
  /** Flaky or itchy scalp triggers the scalp oil gate. */
  triggersScalpOilGate: boolean;
  /** Flat/low volume + oily scalp hides heavy leave-in suggestions. */
  hideHeavyLeaveIns: boolean;
  /** True if any default in the app is currently adapted by the hair profile. */
  hasActiveEffects: boolean;
}

function asArray(value: string | string[] | undefined): string[] {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

function asSingle(value: string | string[] | undefined): string | undefined {
  if (!value) return undefined;
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Derive the requested shampoo profile id from `hair_profile.answers`.
 * Priority: dandruff/flaky -> sensitive/itchy -> oily+flat -> dry/damaged -> balanced.
 */
export function selectShampooProfileId(answers: HairProfileAnswers): string {
  const scalp = asArray(answers.scalp);
  const concerns = asArray(answers.concerns);
  const styling = asArray(answers.styling);
  const volume = asSingle(answers.volume);
  const texture = asSingle(answers.texture);
  const strand = asSingle(answers.strand);

  if (scalp.includes('flaky') || concerns.includes('dandruff')) {
    return 'dandruff_flaky';
  }
  if (scalp.includes('itchy_or_sensitive') || concerns.includes('itch')) {
    return 'sensitive';
  }
  if (
    (scalp.includes('oily') || concerns.includes('oily_roots')) &&
    (volume === 'flat_low' ||
      concerns.includes('flat_hair') ||
      texture === 'straight' ||
      strand === 'fine')
  ) {
    return 'oily_flat';
  }
  if (
    scalp.includes('dry_tight') ||
    concerns.includes('dryness') ||
    concerns.includes('breakage') ||
    styling.includes('colour_or_bleach') ||
    styling.includes('heat_styling')
  ) {
    return 'dry_damaged';
  }
  return 'balanced';
}

export function evaluateHairProfileEffects(answers: HairProfileAnswers): HairProfileEffects {
  const scalp = asArray(answers.scalp);
  const concerns = asArray(answers.concerns);
  const volume = asSingle(answers.volume);

  const isOily = scalp.includes('oily') || concerns.includes('oily_roots');
  const isFlakyOrItchy =
    scalp.includes('flaky') ||
    scalp.includes('itchy_or_sensitive') ||
    concerns.includes('dandruff') ||
    concerns.includes('itch');
  const isFlat = volume === 'flat_low' || concerns.includes('flat_hair');

  const requestedShampooProfileId = selectShampooProfileId(answers);
  const shampooProfile = resolveShampooProfile(requestedShampooProfileId);
  const shampooMatchedByProfile = requestedShampooProfileId !== 'balanced';

  const oilDefaultChangedByProfile = isOily || isFlakyOrItchy;
  const oilRoutineDefaultArea: OilAreaDefault = oilDefaultChangedByProfile
    ? 'lengths_and_ends'
    : 'scalp_allowed';
  const triggersScalpOilGate = isFlakyOrItchy;
  const hideHeavyLeaveIns = isFlat && isOily;

  return {
    requestedShampooProfileId,
    shampooProfile,
    shampooMatchedByProfile,
    oilRoutineDefaultArea,
    oilDefaultChangedByProfile,
    triggersScalpOilGate,
    hideHeavyLeaveIns,
    hasActiveEffects:
      shampooMatchedByProfile ||
      oilDefaultChangedByProfile ||
      triggersScalpOilGate ||
      hideHeavyLeaveIns,
  };
}
