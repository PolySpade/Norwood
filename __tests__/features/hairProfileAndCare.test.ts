/**
 * Section 12 required tests:
 * - Hair profile effects apply and are reversible when the profile changes.
 * - Scalp oil gate blocks correctly.
 * - Patch test blocks on reaction and requires 24h + 48h clear to pass.
 * - Custom routines carry fixed "Your own routine - not reviewed" label and no grade.
 */
import { clearContentOverride, getContent, setContentOverride } from '@/content';
import {
  buildMixCard,
  createCustomRoutineRecord,
  CUSTOM_ROUTINE_LABEL,
  evaluatePatchTestGate,
  evaluateScalpOilGate,
  HOURS_24_MS,
  HOURS_48_MS,
  resolvePatchTestOutcome,
  type PatchTestRecord,
} from '@/features/careRoutines/careLogic';
import { evaluateHairProfileEffects } from '@/features/hairProfile/hairProfileEffects';
import { flaggedDb } from '../../test-utils/flaggedContent';

afterEach(() => {
  clearContentOverride();
});

describe('Hair profile effects (apply and reversible)', () => {
  it('matches an oily, flat profile to its own shampoo guidance', () => {
    const { shampooProfile } = evaluateHairProfileEffects({ scalp: ['oily'], volume: 'flat_low' });
    expect(shampooProfile).toMatchObject({ fellBack: false, profile: { id: 'oily_flat' } });
  });

  it('applies oily + flat effects and falls back to balanced when oily_flat is flagged', () => {
    setContentOverride(flaggedDb());
    const oilyFlat = evaluateHairProfileEffects({
      scalp: ['oily'],
      texture: 'straight',
      volume: 'flat_low',
      concerns: ['oily_roots', 'flat_hair'],
    });
    expect(oilyFlat.requestedShampooProfileId).toBe('oily_flat');
    expect(oilyFlat.shampooProfile.profile?.id).toBe('balanced');
    expect(oilyFlat.shampooProfile.fellBack).toBe(true);
    expect(oilyFlat.oilRoutineDefaultArea).toBe('lengths_and_ends');
    expect(oilyFlat.oilDefaultChangedByProfile).toBe(true);
    expect(oilyFlat.hideHeavyLeaveIns).toBe(true);
    expect(oilyFlat.triggersScalpOilGate).toBe(false);

    // Changing profile back to balanced reverses every effect immediately
    const balanced = evaluateHairProfileEffects({
      scalp: ['balanced'],
      volume: 'medium',
      concerns: [],
    });
    expect(balanced.requestedShampooProfileId).toBe('balanced');
    expect(balanced.shampooProfile.fellBack).toBe(false);
    expect(balanced.oilRoutineDefaultArea).toBe('scalp_allowed');
    expect(balanced.oilDefaultChangedByProfile).toBe(false);
    expect(balanced.hideHeavyLeaveIns).toBe(false);
    expect(balanced.triggersScalpOilGate).toBe(false);
    expect(balanced.hasActiveEffects).toBe(false);
  });

  it('selects dandruff_flaky and triggers scalp oil gate when scalp is flaky', () => {
    const flaky = evaluateHairProfileEffects({ scalp: ['flaky'] });
    expect(flaky.requestedShampooProfileId).toBe('dandruff_flaky');
    expect(flaky.shampooProfile.profile?.id).toBe('dandruff_flaky');
    expect(flaky.shampooProfile.fellBack).toBe(false);
    expect(flaky.triggersScalpOilGate).toBe(true);
    expect(flaky.oilRoutineDefaultArea).toBe('lengths_and_ends');
  });
});

describe('Scalp oil gate', () => {
  it('allows scalp oil when no block condition holds', () => {
    const result = evaluateScalpOilGate({
      hairProfileAnswers: { scalp: ['balanced'] },
      latestScalpCheckin: { flaking: 0, itch: 1 },
      preSessionCheckYes: false,
    });
    expect(result.blocked).toBe(false);
    expect(result.reasons).toEqual([]);
  });

  it('blocks on flaky/itchy hair profile, high scalp check-in score (>=2), or pre-session Yes', () => {
    expect(
      evaluateScalpOilGate({ hairProfileAnswers: { scalp: ['flaky'] } }).blocked
    ).toBe(true);

    const highFlaking = evaluateScalpOilGate({
      hairProfileAnswers: { scalp: ['balanced'] },
      latestScalpCheckin: { flaking: 2, itch: 0 },
    });
    expect(highFlaking.blocked).toBe(true);
    expect(highFlaking.offerLengthsOnly).toBe(true);
    expect(highFlaking.reasons).toContain('recent_flaking_or_itch');

    const preCheck = evaluateScalpOilGate({
      hairProfileAnswers: { scalp: ['balanced'] },
      preSessionCheckYes: true,
    });
    expect(preCheck.blocked).toBe(true);
    expect(preCheck.reasons).toContain('pre_session_check_yes');
  });
});

describe('Patch test state machine', () => {
  const start = 1_700_000_000_000;

  it('requires patch test before rosemary_coconut_scalp and unlocks only after 24h and 48h clear', () => {
    expect(evaluatePatchTestGate('prewash_coconut', [], start).canRunRoutine).toBe(true);
    expect(evaluatePatchTestGate('rosemary_coconut_scalp', [], start).state).toBe('required');

    const pending: PatchTestRecord = {
      id: 'pt-1',
      routineId: 'rosemary_coconut_scalp',
      startedAt: start,
      check24hResult: null,
      check24hAt: null,
      check48hResult: null,
      check48hAt: null,
      outcome: 'pending',
    };
    expect(evaluatePatchTestGate('rosemary_coconut_scalp', [pending], start + 1000).state).toBe(
      'waiting_24h'
    );
    expect(
      evaluatePatchTestGate('rosemary_coconut_scalp', [pending], start + HOURS_24_MS).state
    ).toBe('due_24h');

    const after24: PatchTestRecord = {
      ...pending,
      check24hResult: 'no_reaction',
      check24hAt: start + HOURS_24_MS,
    };
    expect(
      evaluatePatchTestGate('rosemary_coconut_scalp', [after24], start + HOURS_48_MS).state
    ).toBe('due_48h');

    const passed: PatchTestRecord = {
      ...after24,
      check48hResult: 'no_reaction',
      check48hAt: start + HOURS_48_MS,
      outcome: resolvePatchTestOutcome('no_reaction', 'no_reaction'),
    };
    const evalPassed = evaluatePatchTestGate('rosemary_coconut_scalp', [passed], start + HOURS_48_MS);
    expect(evalPassed.state).toBe('passed');
    expect(evalPassed.canRunRoutine).toBe(true);
  });

  it('blocks the routine and shows dermatologist card on any reaction', () => {
    const reacted: PatchTestRecord = {
      id: 'pt-2',
      routineId: 'rosemary_coconut_scalp',
      startedAt: start,
      check24hResult: 'reaction',
      check24hAt: start + HOURS_24_MS,
      check48hResult: null,
      check48hAt: null,
      outcome: resolvePatchTestOutcome('reaction', null),
    };
    const evalBlocked = evaluatePatchTestGate('rosemary_coconut_scalp', [reacted], start + HOURS_24_MS);
    expect(evalBlocked.state).toBe('blocked_reaction');
    expect(evalBlocked.canRunRoutine).toBe(false);
    expect(evalBlocked.showDermatologistCard).toBe(true);
  });
});

describe('Mix card and custom care routines', () => {
  it('shows pharmacist/dermatologist caution while dilution_basis is flagged', () => {
    const rosemary = getContent().care_routines.routines.find(
      (r) => r.id === 'rosemary_coconut_scalp'
    )!;
    const mix = buildMixCard(rosemary);
    expect(mix?.showPharmacistCaution).toBe(true);
    expect(mix?.dilution).toBe(rosemary.mix?.dilution);
    expect(mix?.rule).toBe(rosemary.mix?.rule);
  });

  it('creates custom routines with fixed not-reviewed label and null grade', () => {
    const custom = createCustomRoutineRecord('c-1', 'My rinse', [
      { label: 'Rinse with cool water', seconds: 60 },
    ]);
    expect(custom.reviewLabel).toBe(CUSTOM_ROUTINE_LABEL);
    expect(custom.grade).toBeNull();
  });
});
