/// <reference types="jest" />
import bundledDb from '../../data/evidence-database.json';
import { flaggedDb } from '../../test-utils/flaggedContent';

import {
  REVIEW_FLAGS,
  clearContentOverride,
  getContent,
  isEntryHidden,
  isFieldHidden,
  isToolEvidenceHidden,
  listReviewFlags,
  resolveShampooProfile,
  reviewFlagStore,
  scanReviewFlags,
  setContentOverride,
  setRemoteFlagOverrides,
  stressToolView,
  visible,
  type ReviewFlagHit,
} from '@/content';

const rawDb = flaggedDb();

type Json = Record<string, unknown>;
type MutableDb = {
  meta: { version: string; review_flags: string[] };
  interventions: Json[];
  shampoo_guide: { profiles: Json[]; myths: Json[] };
  massage: Json;
};

function cloneDb(): MutableDb {
  return structuredClone(rawDb) as unknown as MutableDb;
}

function byId<T extends { id: string }>(list: readonly T[], id: string): T {
  const found = list.find((item) => item.id === id);
  if (!found) throw new Error(`fixture: no entry with id ${id}`);
  return found;
}

function summary(hits: ReviewFlagHit[]): string[] {
  return hits.map((h) => `${h.path} | ${h.flag} | ${h.scope}${h.field ? `:${h.field}` : ''}`).sort();
}

beforeEach(() => {
  expect(setContentOverride(flaggedDb()).accepted).toBe(true);
});

afterEach(() => {
  setRemoteFlagOverrides({});
  clearContentOverride();
});

describe('the shipped database', () => {
  it('keeps only the homemade-mix strength flagged, which holds the pharmacist caution on screen', () => {
    expect(summary(scanReviewFlags(bundledDb))).toEqual([
      'care_routines.routines[1].mix.dilution_basis | needs_clinical_review | field:dilution_basis',
    ]);
  });
});

describe('scanReviewFlags on a flagged database', () => {
  const hits = scanReviewFlags(rawDb);
  const booleans = hits.filter((h) => h.source === 'boolean');
  const prose = hits.filter((h) => h.source === 'prose');

  it('finds exactly the 13 boolean flags with the right scopes', () => {
    expect(booleans).toHaveLength(13);
    expect(summary(booleans)).toEqual(
      [
        'hair_loss_types[5] | needs_source | entry',
        'treatment_presets.presets[2] | stop_and_see_doctor_needs_review | field:stop_and_see_doctor',
        'massage.do_not_massage | needs_clinical_review | entry',
        'care_routines.other_cautions | needs_clinical_review | entry',
        'shampoo_guide.profiles[0] | needs_source | entry',
        'shampoo_guide.profiles[3] | needs_source | entry',
        'shampoo_guide.myths[2] | needs_source | entry',
        'nutrition.supplements[2] | cautions_needs_clinical_review | field:cautions',
        'nutrition.foods_to_favor[4] | needs_source | entry',
        'nutrition.local_examples | needs_nutritionist_review | entry',
        'stress_and_recovery_tools[0] | needs_source | entry',
        'stress_and_recovery_tools[1] | needs_source | entry',
        'stress_and_recovery_tools[2] | needs_source | entry',
      ].sort(),
    );
  });

  it('finds exactly the 2 prose markers as field-scoped needs_clinical_review', () => {
    expect(summary(prose)).toEqual([
      'care_routines.patch_test.basis | needs_clinical_review | field:basis',
      'care_routines.routines[1].mix.dilution_basis | needs_clinical_review | field:dilution_basis',
    ]);
  });

  it('does not count the meta.review_flags legend', () => {
    expect(rawDb.meta.review_flags).toEqual([...REVIEW_FLAGS]);
    expect(hits).toHaveLength(15);
    expect(hits.filter((h) => h.path.startsWith('meta'))).toEqual([]);
  });

  it('reports entry ids', () => {
    const ids = Object.fromEntries(hits.map((h) => [h.path, h.entryId]));
    expect(ids['hair_loss_types[5]']).toBe('traction');
    expect(ids['treatment_presets.presets[2]']).toBe('finasteride');
    expect(ids['nutrition.supplements[2]']).toBe('saw_palmetto');
    expect(ids['care_routines.routines[1].mix.dilution_basis']).toBe('rosemary_coconut_scalp');
    expect(ids['massage.do_not_massage']).toBeUndefined();
  });

  it('gives every hit a unique key, section:id:flag where an id exists', () => {
    const keys = hits.map((h) => h.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toEqual(
      expect.arrayContaining([
        'hair_loss_types:traction:needs_source',
        'treatment_presets.presets:finasteride:stop_and_see_doctor_needs_review',
        'shampoo_guide.profiles:oily_flat:needs_source',
        'shampoo_guide.profiles:dry_damaged:needs_source',
        'nutrition.supplements:saw_palmetto:cautions_needs_clinical_review',
        'stress_and_recovery_tools:paced_breathing:needs_source',
        'care_routines.routines:rosemary_coconut_scalp:mix.dilution_basis:needs_clinical_review',
        'massage.do_not_massage:needs_clinical_review',
        'care_routines.other_cautions:needs_clinical_review',
        'care_routines.patch_test.basis:needs_clinical_review',
        'nutrition.local_examples:needs_nutritionist_review',
      ]),
    );
  });
});

describe('scanReviewFlags is generic', () => {
  it('finds flags added anywhere by a content update', () => {
    const db = cloneDb();
    db.interventions[0]!.needs_clinical_review = true;
    db.interventions[1]!.limitations_needs_clinical_review = true;
    db.interventions[2]!.needs_source = false;
    db.massage.shedding_notice = 'Placeholder text. needs_source';
    const added = scanReviewFlags(db).filter(
      (h) => h.path.startsWith('interventions') || h.path === 'massage.shedding_notice',
    );
    expect(summary(added)).toEqual([
      'interventions[0] | needs_clinical_review | entry',
      'interventions[1] | limitations_needs_clinical_review | field:limitations',
      'massage.shedding_notice | needs_source | field:shedding_notice',
    ]);
  });

  it('honours new flag names declared in the legend', () => {
    const db = cloneDb();
    db.meta.review_flags.push('pharmacist_signoff_pending');
    db.interventions[0]!.pharmacist_signoff_pending = true;
    expect(scanReviewFlags(db).map((h) => h.flag)).toContain('pharmacist_signoff_pending');
    expect(scanReviewFlags(db)).toHaveLength(16);
  });

  it('keys survive array reordering, with or without ids', () => {
    const db = cloneDb();
    db.shampoo_guide.profiles.reverse();
    db.shampoo_guide.myths.reverse();
    const before = scanReviewFlags(rawDb).map((h) => h.key).sort();
    const after = scanReviewFlags(db).map((h) => h.key).sort();
    expect(after).toEqual(before);
  });

  it('an id-less entry gets a new key when its content changes', () => {
    const mythKey = (doc: unknown): string | undefined =>
      scanReviewFlags(doc).find((h) => h.path.startsWith('shampoo_guide.myths'))?.key;
    const db = cloneDb();
    db.shampoo_guide.myths[2]!.fact = 'changed';
    expect(mythKey(db)).not.toBe(mythKey(rawDb));
  });

  it('returns nothing for non-documents', () => {
    expect(scanReviewFlags(null)).toEqual([]);
    expect(scanReviewFlags('needs_source')).toHaveLength(1);
    expect(scanReviewFlags(42)).toEqual([]);
  });
});

describe('entry-scoped flags', () => {
  it('hide flagged entries by default and leave unflagged ones visible', () => {
    const c = getContent();
    expect(isEntryHidden(byId(c.hair_loss_types, 'traction'))).toBe(true);
    expect(isEntryHidden(c.hair_loss_types[0])).toBe(false);
    expect(isEntryHidden(c.massage.do_not_massage)).toBe(true);
    expect(isEntryHidden(c.care_routines.other_cautions)).toBe(true);
    expect(isEntryHidden(c.nutrition.local_examples)).toBe(true);
    expect(isEntryHidden(c.shampoo_guide.myths[2])).toBe(true);
    expect(isEntryHidden(c.shampoo_guide.myths[0])).toBe(false);
    expect(isEntryHidden(c.nutrition.foods_to_favor[4])).toBe(true);
    expect(isEntryHidden(undefined)).toBe(true);
  });

  it('visible() filters lists', () => {
    const c = getContent();
    expect(visible(c.hair_loss_types).map((t) => t.id)).not.toContain('traction');
    expect(visible(c.hair_loss_types)).toHaveLength(c.hair_loss_types.length - 1);
    expect(visible(c.shampoo_guide.myths)).toHaveLength(2);
    expect(visible(c.shampoo_guide.profiles).map((p) => p.id)).toEqual([
      'dandruff_flaky',
      'sensitive',
      'balanced',
    ]);
    expect(visible(c.interventions)).toHaveLength(c.interventions.length);
  });

  it("become visible with a 'cleared' override and hidden again without it", () => {
    const traction = byId(getContent().hair_loss_types, 'traction');
    setRemoteFlagOverrides({ 'hair_loss_types:traction:needs_source': 'cleared' });
    expect(isEntryHidden(traction)).toBe(false);
    expect(visible(getContent().hair_loss_types)).toHaveLength(getContent().hair_loss_types.length);
    // Other flags are untouched.
    expect(isEntryHidden(getContent().nutrition.local_examples)).toBe(true);

    setRemoteFlagOverrides({ 'hair_loss_types:traction:needs_source': 'hidden' });
    expect(isEntryHidden(traction)).toBe(true);

    setRemoteFlagOverrides({});
    expect(isEntryHidden(traction)).toBe(true);
  });

  it('clears id-less entries through their path key', () => {
    const key = listReviewFlags().find((f) => f.path === 'shampoo_guide.myths[2]')?.key;
    expect(key).toBeDefined();
    setRemoteFlagOverrides({
      [key as string]: 'cleared',
      'nutrition.local_examples:needs_nutritionist_review': 'cleared',
    });
    expect(isEntryHidden(getContent().shampoo_guide.myths[2])).toBe(false);
    expect(isEntryHidden(getContent().nutrition.local_examples)).toBe(false);
  });

  it('a copy of a flagged entry stays hidden even when the flag is cleared', () => {
    const traction = byId(getContent().hair_loss_types, 'traction');
    setRemoteFlagOverrides({ 'hair_loss_types:traction:needs_source': 'cleared' });
    expect(isEntryHidden({ ...traction })).toBe(true);
    expect(isEntryHidden({ ...getContent().hair_loss_types[0] })).toBe(false);
  });
});

describe('field-scoped flags', () => {
  it('hide only the named field', () => {
    const c = getContent();
    const saw = byId(c.nutrition.supplements, 'saw_palmetto');
    expect(isEntryHidden(saw)).toBe(false);
    expect(isFieldHidden(saw, 'cautions')).toBe(true);
    expect(isFieldHidden(saw, 'verdict')).toBe(false);
    expect(visible(c.nutrition.supplements)).toHaveLength(c.nutrition.supplements.length);
    expect(isFieldHidden(byId(c.nutrition.supplements, 'biotin'), 'cautions')).toBe(false);

    const fin = byId(c.treatment_presets.presets, 'finasteride');
    expect(isEntryHidden(fin)).toBe(false);
    expect(isFieldHidden(fin, 'stop_and_see_doctor')).toBe(true);
    expect(isFieldHidden(fin, 'label_facts')).toBe(false);
    expect(
      isFieldHidden(byId(c.treatment_presets.presets, 'minoxidil_topical'), 'stop_and_see_doctor'),
    ).toBe(false);
  });

  it('are cleared per field', () => {
    const c = getContent();
    const saw = byId(c.nutrition.supplements, 'saw_palmetto');
    const fin = byId(c.treatment_presets.presets, 'finasteride');
    setRemoteFlagOverrides({
      'nutrition.supplements:saw_palmetto:cautions_needs_clinical_review': 'cleared',
    });
    expect(isFieldHidden(saw, 'cautions')).toBe(false);
    expect(isFieldHidden(fin, 'stop_and_see_doctor')).toBe(true);
  });

  it('every field of a hidden entry is hidden', () => {
    const traction = byId(getContent().hair_loss_types, 'traction');
    expect(isFieldHidden(traction, 'summary')).toBe(true);
  });

  it('prose markers (decision 14) flag the field that holds them', () => {
    const c = getContent();
    const mix = byId(c.care_routines.routines, 'rosemary_coconut_scalp').mix;
    expect(mix).toBeDefined();
    expect(isEntryHidden(mix)).toBe(false);
    expect(isFieldHidden(mix, 'dilution_basis')).toBe(true);
    expect(isFieldHidden(mix, 'dilution')).toBe(false);
    expect(isFieldHidden(c.care_routines.patch_test, 'basis')).toBe(true);
    expect(isFieldHidden(c.care_routines.patch_test, 'flow')).toBe(false);

    setRemoteFlagOverrides({
      'care_routines.routines:rosemary_coconut_scalp:mix.dilution_basis:needs_clinical_review':
        'cleared',
    });
    expect(isFieldHidden(mix, 'dilution_basis')).toBe(false);
    expect(isFieldHidden(c.care_routines.patch_test, 'basis')).toBe(true);
  });
});

describe('remote overrides fail closed', () => {
  const key = 'hair_loss_types:traction:needs_source';

  it.each([
    ['boolean true', true],
    ['wrong case', 'CLEARED'],
    ['other word', 'clear'],
    ['padded', ' cleared '],
    ['number', 1],
    ['null', null],
    ['object', { status: 'cleared' }],
    ['array', ['cleared']],
  ])('ignores a malformed value: %s', (_label, value) => {
    const result = setRemoteFlagOverrides({ [key]: value });
    expect(result).toEqual({ applied: [], ignored: [key] });
    expect(isEntryHidden(byId(getContent().hair_loss_types, 'traction'))).toBe(true);
  });

  it.each([
    ['null', null],
    ['string', 'cleared'],
    ['array', [key]],
    ['undefined', undefined],
  ])('treats a malformed map as no overrides: %s', (_label, input) => {
    setRemoteFlagOverrides({ [key]: 'cleared' });
    setRemoteFlagOverrides(input);
    expect(isEntryHidden(byId(getContent().hair_loss_types, 'traction'))).toBe(true);
  });

  it('keeps valid entries next to malformed ones and ignores unknown keys', () => {
    const result = setRemoteFlagOverrides({
      [key]: 'cleared',
      'nutrition.local_examples:needs_nutritionist_review': 'yes',
      'no.such:thing:needs_source': 'cleared',
    });
    expect(result.ignored).toEqual(['nutrition.local_examples:needs_nutritionist_review']);
    expect(isEntryHidden(byId(getContent().hair_loss_types, 'traction'))).toBe(false);
    expect(isEntryHidden(getContent().nutrition.local_examples)).toBe(true);
    expect(listReviewFlags().filter((f) => f.status === 'cleared')).toHaveLength(1);
  });

  it('a key for the wrong flag on the right entry does not clear it', () => {
    setRemoteFlagOverrides({ 'hair_loss_types:traction:needs_clinical_review': 'cleared' });
    expect(isEntryHidden(byId(getContent().hair_loss_types, 'traction'))).toBe(true);
  });

  it('notifies store subscribers', () => {
    const listener = jest.fn();
    const unsubscribe = reviewFlagStore.subscribe(listener);
    setRemoteFlagOverrides({ [key]: 'cleared' });
    unsubscribe();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(reviewFlagStore.getState().overrides).toEqual({ [key]: 'cleared' });
  });
});

describe('content updates', () => {
  it('a flag added by newer content hides that entry, and one removed shows it', () => {
    const db = cloneDb();
    db.meta.version = '99.0.0';
    db.interventions[0]!.needs_clinical_review = true;
    delete db.shampoo_guide.profiles[0]!.needs_source;
    expect(setContentOverride(db).accepted).toBe(true);

    const c = getContent();
    expect(isEntryHidden(c.interventions[0])).toBe(true);
    expect(visible(c.interventions)).toHaveLength(c.interventions.length - 1);
    expect(isEntryHidden(byId(c.shampoo_guide.profiles, 'oily_flat'))).toBe(false);
    expect(listReviewFlags()).toHaveLength(15);
  });

  it('a cleared override follows its entry when the array is reordered', () => {
    setRemoteFlagOverrides({ 'shampoo_guide.profiles:oily_flat:needs_source': 'cleared' });
    const db = cloneDb();
    db.meta.version = '99.0.0';
    db.shampoo_guide.profiles.reverse();
    setContentOverride(db);
    expect(visible(getContent().shampoo_guide.profiles).map((p) => p.id)).toEqual([
      'balanced',
      'sensitive',
      'dandruff_flaky',
      'oily_flat',
    ]);
  });
});

describe('stress tools (decision 1)', () => {
  it('keep the tool usable and hide only its evidence text', () => {
    const tools = getContent().stress_and_recovery_tools;
    const views = tools.map(stressToolView);
    expect(views).toHaveLength(4);
    expect(views.map((v) => v.id)).toEqual(tools.map((t) => t.id));
    expect(views.every((v) => v.name.length > 0)).toBe(true);
    expect(views.filter((v) => v.evidenceHidden).map((v) => v.id)).toEqual([
      'paced_breathing',
      'sleep_checkin',
      'stress_checkin',
    ]);
    expect(views.filter((v) => v.evidenceHidden).every((v) => v.evidence === null)).toBe(true);

    const log = byId(tools, 'life_event_log');
    expect(isToolEvidenceHidden(log)).toBe(false);
    expect(stressToolView(log).evidence).toEqual({
      grade: log.grade,
      in_app: log.in_app,
      rationale: log.rationale,
      sources: log.sources,
    });
  });

  it('show the evidence once the flag is cleared', () => {
    const breathing = byId(getContent().stress_and_recovery_tools, 'paced_breathing');
    expect(isToolEvidenceHidden(breathing)).toBe(true);
    setRemoteFlagOverrides({ 'stress_and_recovery_tools:paced_breathing:needs_source': 'cleared' });
    expect(isToolEvidenceHidden(breathing)).toBe(false);
    expect(stressToolView(breathing).evidence?.in_app).toBe(breathing.in_app);
  });
});

describe('resolveShampooProfile (decision 2)', () => {
  it('returns a visible profile as is', () => {
    const r = resolveShampooProfile('sensitive');
    expect(r.fellBack).toBe(false);
    expect(r.profile?.id).toBe('sensitive');
  });

  it.each(['oily_flat', 'dry_damaged', 'no_such_profile'])(
    'falls back to balanced for %s',
    (id) => {
      const r = resolveShampooProfile(id);
      expect(r).toMatchObject({ requestedId: id, fellBack: true });
      expect(r.profile?.id).toBe('balanced');
    },
  );

  it('stops falling back once the profile is cleared', () => {
    setRemoteFlagOverrides({ 'shampoo_guide.profiles:oily_flat:needs_source': 'cleared' });
    expect(resolveShampooProfile('oily_flat')).toMatchObject({ fellBack: false });
    expect(resolveShampooProfile('oily_flat').profile?.id).toBe('oily_flat');
    expect(resolveShampooProfile('dry_damaged').fellBack).toBe(true);
  });

  it('returns no profile if balanced itself is flagged', () => {
    const db = cloneDb();
    db.meta.version = '99.0.0';
    db.shampoo_guide.profiles[4]!.needs_source = true;
    setContentOverride(db);
    expect(resolveShampooProfile('oily_flat')).toEqual({
      requestedId: 'oily_flat',
      profile: null,
      fellBack: true,
    });
    expect(resolveShampooProfile('balanced')).toMatchObject({ profile: null, fellBack: true });
  });
});
