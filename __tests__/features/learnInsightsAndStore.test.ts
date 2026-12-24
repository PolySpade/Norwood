/**
 * Section 12 required tests:
 * - Ingredient checker is case-insensitive and ignores punctuation.
 * - Persistent scalp check-in thresholds trigger dermatologist card.
 * - Insights observations require >= 4 weeks (28 days) of data and include sample size.
 * - Doctor export includes required sections, flags biotin, and contains no doses.
 * - Privacy controls: per-purpose consent withdrawal, JSON export, full deletion.
 */
import { getContent } from '@/content';
import { initialAppSnapshot, useAppStore } from '@/data/appStore';
import {
  evaluateNorwoodAssessment,
  writeAssessmentToAnswers,
} from '@/features/assessment/norwoodAssessment';
import { evaluatePersistentScalpTriggers } from '@/features/calm/calmLogic';
import { createEntitlements } from '@/features/entitlements/entitlements';
import { addDays } from '@/features/habits/streaks';
import { buildDoctorExport } from '@/features/insights/doctorExport';
import { buildMonthlyReview } from '@/features/insights/insightsLogic';
import { checkIngredients } from '@/features/learn/ingredientChecker';
import { findDoseLikeNumbers } from '../../scripts/copy-lint/dose';

beforeEach(() => {
  useAppStore.setState(initialAppSnapshot());
});

describe('Ingredient checker', () => {
  it('matches case-insensitively and ignores punctuation and hyphens', () => {
    const raw =
      'AQUA, Sodium-Lauryl-Sulfate!!, COCAMIDOPROPYL-BETAINE; Quaternium-15, (PARFUM/Fragrance), Ketoconazole, Zinc-Pyrithione.';
    const res = checkIngredients(raw);
    expect(res.hasInput).toBe(true);
    expect(res.sensitiveMatches.map((m) => m.id).sort()).toEqual([
      'cocamidopropyl_betaine',
      'fragrance',
      'quaternium_15',
      'sodium_lauryl_sulfate',
    ]);
    expect(res.antiDandruffMatches.map((m) => m.id).sort()).toEqual([
      'ketoconazole',
      'zinc_pyrithione',
    ]);
  });

  it('handles empty or benign lists calmly', () => {
    expect(checkIngredients('   ').hasInput).toBe(false);
    const benign = checkIngredients('Aqua, Glycerin, Panthenol');
    expect(benign.hasInput).toBe(true);
    expect(benign.sensitiveMatches).toEqual([]);
    expect(benign.antiDandruffMatches).toEqual([]);
  });

  it('reads ingredient_checker_terms from the bundled evidence database including piroctone_olamine', () => {
    const terms = getContent().shampoo_guide.ingredient_checker_terms;
    expect(terms).toBeDefined();
    expect(terms?.length).toBe(13);
    const bundledRes = checkIngredients('Aqua, Piroctone-Olamine');
    expect(bundledRes.antiDandruffMatches.map((m) => m.id)).toEqual(['piroctone_olamine']);
    const customDoc = structuredClone(getContent());
    customDoc.shampoo_guide.ingredient_checker_terms = [
      {
        id: 'custom_active',
        label: 'Custom active',
        aliases: ['custom active'],
        category: 'anti_dandruff_active',
      },
    ];
    const res = checkIngredients('Aqua, Custom-Active', customDoc);
    expect(res.antiDandruffMatches.map((m) => m.id)).toEqual(['custom_active']);
    expect(res.sensitiveMatches).toEqual([]);
  });
});

describe('Persistent scalp check-in doctor triggers', () => {
  it('triggers dermatologist card on 2+ consecutive elevated scalp check-ins or >3 months shedding', () => {
    const benign = evaluatePersistentScalpTriggers([
      {
        id: '1',
        localDate: '2026-11-01',
        itch: 1,
        flaking: 0,
        oiliness: 2,
        tenderness: 0,
        sheddingVsUsual: 'same',
        sheddingOrBreakage: null,
      },
    ]);
    expect(benign.shouldShowDermatologistCard).toBe(false);

    const persistentItch = evaluatePersistentScalpTriggers([
      {
        id: '1',
        localDate: '2026-11-01',
        itch: 2,
        flaking: 1,
        oiliness: 1,
        tenderness: 0,
        sheddingVsUsual: 'same',
        sheddingOrBreakage: null,
      },
      {
        id: '2',
        localDate: '2026-11-08',
        itch: 3,
        flaking: 2,
        oiliness: 1,
        tenderness: 0,
        sheddingVsUsual: 'same',
        sheddingOrBreakage: null,
      },
    ]);
    expect(persistentItch.shouldShowDermatologistCard).toBe(true);
    expect(persistentItch.matchedTriggerIds).toContain('scalp_symptoms');

    const prolongedShedding = evaluatePersistentScalpTriggers([
      {
        id: '1',
        localDate: '2026-08-01',
        itch: 0,
        flaking: 0,
        oiliness: 1,
        tenderness: 0,
        sheddingVsUsual: 'more',
        sheddingOrBreakage: 'shedding',
      },
      {
        id: '2',
        localDate: '2026-11-05',
        itch: 0,
        flaking: 0,
        oiliness: 1,
        tenderness: 0,
        sheddingVsUsual: 'more',
        sheddingOrBreakage: 'shedding',
      },
    ]);
    expect(prolongedShedding.shouldShowDermatologistCard).toBe(true);
    expect(prolongedShedding.matchedTriggerIds).toContain('prolonged_shedding');
  });
});

describe('Monthly review observations and Doctor export', () => {
  it('withholds observations until at least 28 days of data exist, then reports sample size', () => {
    const start = '2026-11-01';
    const shortData = Array.from({ length: 15 }, (_, i) => ({
      localDate: addDays(start, i),
      stress: i % 2 === 0 ? 2 : 4,
    }));
    const tooShort = buildMonthlyReview({
      today: addDays(start, 14),
      habits: [],
      habitLogs: [],
      treatments: [],
      treatmentLogs: [],
      morningCheckins: [],
      eveningCheckins: shortData,
      scalpCheckins: [],
      breathingSessions: shortData
        .filter((_, i) => i % 2 === 0)
        .map((d) => ({ localDate: d.localDate, completedAt: 1 })),
      healthSummaries: [],
      lifeEvents: [],
      photoSessionCount: 0,
    });
    expect(tooShort.hasEnoughDataForObservations).toBe(false);
    expect(tooShort.observations).toEqual([]);

    const fullData = Array.from({ length: 30 }, (_, i) => ({
      localDate: addDays(start, i),
      stress: i % 2 === 0 ? 2 : 4,
    }));
    const full = buildMonthlyReview({
      today: addDays(start, 29),
      habits: [],
      habitLogs: [],
      treatments: [],
      treatmentLogs: [],
      morningCheckins: fullData.map((d, i) => ({
        localDate: d.localDate,
        sleepQuality: i % 2 === 0 ? 5 : 2,
      })),
      eveningCheckins: fullData,
      scalpCheckins: [],
      breathingSessions: fullData
        .filter((_, i) => i % 2 === 0)
        .map((d) => ({ localDate: d.localDate, completedAt: 1 })),
      healthSummaries: [],
      lifeEvents: [{ id: 'e1', type: 'illness', localDate: addDays(start, 10), note: 'Flu' }],
      photoSessionCount: 2,
    });
    expect(full.hasEnoughDataForObservations).toBe(true);
    expect(full.observations.length).toBeGreaterThanOrEqual(2);
    expect(full.observations[0]?.sampleSize).toBe(30);
    expect(full.trends.some((t) => t.events.length > 0)).toBe(true);
  });

  it('builds a doctor export with all required sections, biotin flag, and zero numeric doses', () => {
    const doc = buildDoctorExport({
      generatedDate: '2026-12-06',
      hairProfile: { answers: { scalp: ['oily'] }, sex: 'male' },
      treatments: [
        {
          id: 't1',
          name: 'Minoxidil (topical)',
          variant: 'foam',
          strength: null,
          schedule: { kind: 'daily', times: ['08:00', '20:00'] },
          courseStartDate: '2026-10-01',
          paused: false,
          endedAt: null,
          adherencePercent: 90,
        },
      ],
      routineAdherence: [
        { id: 'h1', name: 'Daily 4', kind: 'habit', completedDays: 24, scheduledDays: 30, percent: 80 },
      ],
      supplements: [{ name: 'Biotin', schedule: { kind: 'daily', times: ['09:00'] } }],
      sideEffects: [{ localDate: '2026-11-20', note: 'Mild dryness', treatmentName: 'Minoxidil (topical)' }],
      lifeEvents: [{ localDate: '2026-11-02', type: 'major_stressor', note: 'Work deadline' }],
      photoSessions: [{ localDate: '2026-11-01', viewCount: 5, journalNote: 'Baseline' }],
    });

    expect(doc.hasBiotinLogged).toBe(true);
    expect(doc.plainText).toContain('Biotin is logged');
    expect(doc.plainText).toContain('Mild dryness');
    expect(doc.plainText).toContain('Work deadline');
    expect(doc.html).toContain('<!doctype html>');
    // No numeric dose instructions (filter out adherence % figures which are not doses)
    const nonPercentDoses = findDoseLikeNumbers(doc.plainText).filter((m) => m.unit !== '%');
    expect(nonPercentDoses).toEqual([]);
  });

  it('formats hairline assessment history cleanly in doctor export without raw JSON', () => {
    let answers = writeAssessmentToAnswers(
      { scalp: ['oily'] },
      evaluateNorwoodAssessment({ pattern: 'm_shape', templeDepth: 'slight', crownDensity: 'full' }),
      '2026-10-01'
    );
    answers = writeAssessmentToAnswers(
      answers,
      evaluateNorwoodAssessment({
        pattern: 'm_shape',
        templeDepth: 'moderate',
        crownDensity: 'full',
      }),
      '2026-12-01'
    );
    const doc = buildDoctorExport({
      generatedDate: '2026-12-20',
      hairProfile: { answers, sex: 'male' },
      treatments: [],
      routineAdherence: [],
      supplements: [],
      sideEffects: [],
      lifeEvents: [],
      photoSessions: [],
    });
    expect(doc.plainText).toContain('2026-12-01 (Pattern M, Norwood III)');
    expect(doc.plainText).toContain('2026-10-01 (Pattern M, Norwood II)');
    expect(doc.plainText).not.toContain('hairline_assessment_history');
    expect(doc.plainText).not.toContain('norwood_level');
    expect(findDoseLikeNumbers(doc.plainText).filter((m) => m.unit !== '%')).toEqual([]);
  });
});

describe('Entitlements and RA 10173 privacy controls', () => {
  it('enforces free vs paid feature split', () => {
    const free = createEntitlements('free');
    expect(free.canUse('habits')).toBe(true);
    expect(free.canUse('learn')).toBe(true);
    expect(free.canUse('doctor_export')).toBe(false);
    expect(free.canUse('unlimited_photo_history')).toBe(false);

    const paid = createEntitlements('paid');
    expect(paid.canUse('doctor_export')).toBe(true);
    expect(paid.canUse('unlimited_photo_history')).toBe(true);
    expect(paid.maxPhotoSessions()).toBe(Number.POSITIVE_INFINITY);
  });

  it('records, withdraws consents, exports JSON, and wipes all data on delete', () => {
    const store = useAppStore.getState();
    store.recordConsent('local_health_data', true);
    expect(useAppStore.getState().getConsentStatus('local_health_data')).toBe(true);

    store.withdrawConsent('local_health_data');
    expect(useAppStore.getState().getConsentStatus('local_health_data')).toBe(false);

    store.addSideEffect({ note: 'Test note' });
    const exported = JSON.parse(useAppStore.getState().exportAllDataJson()) as {
      sideEffects: unknown[];
    };
    expect(exported.sideEffects).toHaveLength(1);

    store.deleteAllUserData();
    expect(useAppStore.getState().sideEffects).toHaveLength(0);
    expect(useAppStore.getState().consents).toHaveLength(0);
  });
});
