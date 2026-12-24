/**
 * Section 12 required tests: Treatment gates, finasteride eligibility,
 * ketoconazole 3-4 day weekday gap & 8-week course pause, minoxidil spacing,
 * and checkpoints.
 */
import { clearContentOverride, getContent, setContentOverride } from '@/content';
import { initialAppSnapshot, useAppStore } from '@/data/appStore';
import type { IntakeSchedule } from '@/db/schema';
import { flaggedDb } from '../../test-utils/flaggedContent';
import {
  evaluateKetoconazoleCourse,
  evaluateTreatmentCheckpoints,
  getPsaTip,
  getVisibleStopAndSeeDoctor,
  isMinoxidilSpacingTooClose,
  isPresetEligible,
  isValidKetoconazoleOtcWeekdays,
  listEligibleTreatmentPresets,
  minWeekdayGap,
  requiresPrescriptionConfirmation,
  shouldShowMinoxidilScreenerCard,
  validateTreatmentCreation,
} from '@/features/treatments/treatmentLogic';

afterEach(() => {
  clearContentOverride();
});

beforeEach(() => {
  useAppStore.setState(initialAppSnapshot());
});

describe('Other prescription medicine presets', () => {
  const MEN_ONLY = ['finasteride_topical', 'dutasteride'] as const;
  const ADULT_ONLY = ['minoxidil_oral', 'spironolactone'] as const;
  const schedule: IntakeSchedule = { kind: 'daily', times: ['09:00'] };

  it('ships every preset with label facts, sources and a linked evidence entry', () => {
    const doc = getContent();
    for (const id of [...MEN_ONLY, ...ADULT_ONLY]) {
      const preset = doc.treatment_presets.presets.find((p) => p.id === id)!;
      expect(preset.label_facts.length).toBeGreaterThan(0);
      expect((preset.sources ?? []).length).toBeGreaterThan(0);
      expect((preset.stop_and_see_doctor ?? []).length).toBeGreaterThan(0);
      expect(doc.interventions.some((item) => item.id === preset.intervention)).toBe(true);
    }
  });

  it('offers the men-only presets to adult male users only', () => {
    for (const id of MEN_ONLY) {
      expect(isPresetEligible(id, { isAdult: true, sex: 'male' })).toBe(true);
      expect(isPresetEligible(id, { isAdult: true, sex: 'female' })).toBe(false);
      expect(isPresetEligible(id, { isAdult: true, sex: 'prefer_not_to_say' })).toBe(false);
      expect(isPresetEligible(id, { isAdult: true, sex: null })).toBe(false);
      expect(isPresetEligible(id, { isAdult: false, sex: 'male' })).toBe(false);
    }
    const femaleIds = listEligibleTreatmentPresets({ isAdult: true, sex: 'female' }).map((p) => p.id);
    expect(femaleIds).toEqual(expect.arrayContaining([...ADULT_ONLY]));
    for (const id of MEN_ONLY) expect(femaleIds).not.toContain(id);
  });

  it('hides oral minoxidil and spironolactone under 18', () => {
    for (const id of ADULT_ONLY) {
      expect(isPresetEligible(id, { isAdult: false, sex: 'female' })).toBe(false);
      expect(isPresetEligible(id, { isAdult: true, sex: null })).toBe(true);
    }
  });

  it('requires the doctor-prescribed confirmation for every prescription preset', () => {
    for (const id of [...MEN_ONLY, ...ADULT_ONLY]) {
      expect(requiresPrescriptionConfirmation(id)).toBe(true);
      const user = { isAdult: true, sex: 'male' as const };
      expect(
        validateTreatmentCreation({ presetId: id, user, gateConfirmed: false, schedule })
      ).toEqual({ ok: false, error: 'gate_confirmation_required' });
      expect(
        validateTreatmentCreation({ presetId: id, user, gateConfirmed: true, schedule })
      ).toEqual({ ok: true });
    }
    expect(requiresPrescriptionConfirmation('minoxidil_topical')).toBe(false);
    expect(requiresPrescriptionConfirmation('ketoconazole_shampoo', '1_otc')).toBe(false);
    expect(requiresPrescriptionConfirmation('ketoconazole_shampoo', '2_rx')).toBe(true);
  });

  it('shows the PSA tip only for medicines whose label mentions the test', () => {
    expect(getPsaTip('finasteride')).toMatch(/PSA/);
    expect(getPsaTip('dutasteride')).toMatch(/PSA/);
    expect(getPsaTip('finasteride_topical')).toMatch(/PSA/);
    expect(getPsaTip('minoxidil_oral')).toBeNull();
    expect(getPsaTip('spironolactone')).toBeNull();
    expect(getPsaTip('minoxidil_topical')).toBeNull();
  });
});

describe('Finasteride eligibility and prescription gate', () => {
  it('hides finasteride for female, prefer_not_to_say, skipped sex, and under-18 users', () => {
    expect(isPresetEligible('finasteride', { isAdult: true, sex: 'female' })).toBe(false);
    expect(isPresetEligible('finasteride', { isAdult: true, sex: 'prefer_not_to_say' })).toBe(false);
    expect(isPresetEligible('finasteride', { isAdult: true, sex: null })).toBe(false);
    expect(isPresetEligible('finasteride', { isAdult: false, sex: 'male' })).toBe(false);
    expect(isPresetEligible('finasteride', { isAdult: true, sex: 'male' })).toBe(true);

    const femalePresets = listEligibleTreatmentPresets({ isAdult: true, sex: 'female' });
    expect(femalePresets.map((p) => p.id)).not.toContain('finasteride');

    const malePresets = listEligibleTreatmentPresets({ isAdult: true, sex: 'male' });
    expect(malePresets.map((p) => p.id)).toContain('finasteride');
  });

  it('rejects creating finasteride without explicit doctor-prescribed confirmation', () => {
    useAppStore.getState().setAgeConfirmed(true);
    useAppStore.getState().setHairProfile({ sex: 'male' });

    const denied = useAppStore.getState().addTreatment({
      presetId: 'finasteride',
      schedule: { kind: 'daily', times: ['09:00'] },
      gateConfirmed: false,
    });
    expect(denied.result.ok).toBe(false);
    expect(denied.result.error).toBe('gate_confirmation_required');
    expect(useAppStore.getState().treatments).toHaveLength(0);

    const allowed = useAppStore.getState().addTreatment({
      presetId: 'finasteride',
      schedule: { kind: 'daily', times: ['09:00'] },
      gateConfirmed: true,
    });
    expect(allowed.result.ok).toBe(true);
    expect(useAppStore.getState().treatments).toHaveLength(1);
  });

  it('rejects creating finasteride for female users even if gateConfirmed is true', () => {
    useAppStore.getState().setAgeConfirmed(true);
    useAppStore.getState().setHairProfile({ sex: 'female' });

    const denied = useAppStore.getState().addTreatment({
      presetId: 'finasteride',
      schedule: { kind: 'daily', times: ['09:00'] },
      gateConfirmed: true,
    });
    expect(denied.result.ok).toBe(false);
    expect(denied.result.error).toBe('under_age_or_ineligible');
  });

  it('shows the finasteride warnings, including mood changes and allergic reactions', () => {
    const fin = getContent().treatment_presets.presets.find((p) => p.id === 'finasteride')!;
    const warnings = getVisibleStopAndSeeDoctor(fin).join('\n');
    expect(warnings).toMatch(/suicide/i);
    expect(warnings).toMatch(/swelling of the lips/i);
    expect(warnings).toMatch(/breast changes/i);
  });

  it('hides finasteride stop_and_see_doctor while stop_and_see_doctor_needs_review is active', () => {
    setContentOverride(flaggedDb());
    const fin = getContent().treatment_presets.presets.find((p) => p.id === 'finasteride')!;
    expect(getVisibleStopAndSeeDoctor(fin)).toEqual([]);
  });
});

describe('Ketoconazole weekday gap and 8-week course', () => {
  it('rejects weekday pairs fewer than 3 days apart for 1% OTC', () => {
    // Mon (1) & Wed (3) -> gap 2 -> reject
    expect(minWeekdayGap([1, 3])).toBe(2);
    expect(isValidKetoconazoleOtcWeekdays([1, 3])).toBe(false);

    // Sat (6) & Mon (1) -> wrap-around gap 2 -> reject
    expect(minWeekdayGap([1, 6])).toBe(2);
    expect(isValidKetoconazoleOtcWeekdays([1, 6])).toBe(false);

    // Mon (1) & Thu (4) -> gaps 3 and 4 -> accept
    expect(minWeekdayGap([1, 4])).toBe(3);
    expect(isValidKetoconazoleOtcWeekdays([1, 4])).toBe(true);

    // Sun (0) & Wed (3) -> gaps 3 and 4 -> accept
    expect(isValidKetoconazoleOtcWeekdays([0, 3])).toBe(true);

    const validation = validateTreatmentCreation({
      presetId: 'ketoconazole_shampoo',
      user: { isAdult: true, sex: null },
      gateConfirmed: true,
      strength: '1_otc',
      schedule: { kind: 'weekdays', days: [1, 2], times: ['20:00'] },
    });
    expect(validation).toEqual({ ok: false, error: 'ketoconazole_gap_too_short' });
  });

  it('requires prescription gate and allows free-form schedule for 2% prescribed ketoconazole', () => {
    const noGate = validateTreatmentCreation({
      presetId: 'ketoconazole_shampoo',
      user: { isAdult: true, sex: null },
      gateConfirmed: false,
      strength: '2_rx',
      schedule: { kind: 'as_directed' },
    });
    expect(noGate).toEqual({ ok: false, error: 'gate_confirmation_required' });

    const withGate = validateTreatmentCreation({
      presetId: 'ketoconazole_shampoo',
      user: { isAdult: true, sex: null },
      gateConfirmed: true,
      strength: '2_rx',
      schedule: { kind: 'as_directed' },
    });
    expect(withGate).toEqual({ ok: true });
  });

  it('tracks week counter, triggers week-4 flaking check, and pauses at 8 weeks', () => {
    const week1 = evaluateKetoconazoleCourse('2026-10-01', '2026-10-05', '1_otc');
    expect(week1?.displayWeek).toBe(1);
    expect(week1?.showWeek4FlakingCheck).toBe(false);
    expect(week1?.shouldPauseReminders).toBe(false);

    const week4 = evaluateKetoconazoleCourse('2026-10-01', '2026-10-25', '1_otc');
    expect(week4?.displayWeek).toBe(4);
    expect(week4?.showWeek4FlakingCheck).toBe(true);
    expect(week4?.shouldPauseReminders).toBe(false);

    const week8Done = evaluateKetoconazoleCourse('2026-10-01', '2026-11-26', '1_otc');
    expect(week8Done?.courseComplete).toBe(true);
    expect(week8Done?.shouldPauseReminders).toBe(true);
    expect(week8Done?.afterCourseText).toBeTruthy();

    // 2% prescribed has no fixed 8-week course cap (decision 12)
    expect(evaluateKetoconazoleCourse('2026-10-01', '2026-11-26', '2_rx')).toBeNull();
  });
});

describe('Minoxidil spacing, screener card, and checkpoints', () => {
  it('flags twice-daily applications logged under 8 hours apart', () => {
    const morning = Date.UTC(2026, 10, 1, 8, 0, 0);
    const fiveHoursLater = morning + 5 * 60 * 60 * 1000;
    const twelveHoursLater = morning + 12 * 60 * 60 * 1000;

    expect(isMinoxidilSpacingTooClose([morning], fiveHoursLater)).toBe(true);
    expect(isMinoxidilSpacingTooClose([morning], twelveHoursLater)).toBe(false);
  });

  it('shows screener card for sudden or patchy hair loss', () => {
    expect(shouldShowMinoxidilScreenerCard([]).show).toBe(false);
    const patchy = shouldShowMinoxidilScreenerCard(['patchy']);
    expect(patchy.show).toBe(true);
    expect(patchy.labelFact).toMatch(/sudden or patchy/i);
  });

  it('reaches 2- and 4-month checkpoints for minoxidil and 3- and 12-month for finasteride', () => {
    const minox = evaluateTreatmentCheckpoints('minoxidil_topical', '2026-07-01', '2026-11-15');
    expect(minox.map((c) => [c.months, c.reached])).toEqual([
      [2, true],
      [4, true],
    ]);

    const fin = evaluateTreatmentCheckpoints('finasteride', '2026-07-01', '2026-11-15');
    expect(fin.map((c) => [c.months, c.reached])).toEqual([
      [3, true],
      [12, false],
    ]);
  });
});
