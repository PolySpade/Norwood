import rawDb from '../data/evidence-database.json';

type Json = Record<string, unknown>;

/**
 * A copy of the bundled database with review flags put back on.
 *
 * The shipped content has almost no flags left, so tests of the hiding
 * behaviour use this instead of depending on what is currently flagged.
 */
export function flaggedDb(): typeof rawDb {
  const db = structuredClone(rawDb);
  const flag = (entry: unknown, name: string): void => {
    if (!entry) throw new Error(`fixture: nothing to flag with ${name}`);
    (entry as Json)[name] = true;
  };
  const byId = (list: readonly { id: string }[], id: string) => list.find((e) => e.id === id);

  flag(byId(db.hair_loss_types, 'traction'), 'needs_source');
  flag(byId(db.treatment_presets.presets, 'finasteride'), 'stop_and_see_doctor_needs_review');
  flag(db.massage.do_not_massage, 'needs_clinical_review');
  flag(db.care_routines.other_cautions, 'needs_clinical_review');
  flag(byId(db.shampoo_guide.profiles, 'oily_flat'), 'needs_source');
  flag(byId(db.shampoo_guide.profiles, 'dry_damaged'), 'needs_source');
  flag(db.shampoo_guide.myths[2], 'needs_source');
  flag(byId(db.nutrition.supplements, 'saw_palmetto'), 'cautions_needs_clinical_review');
  flag(byId(db.nutrition.foods_to_favor, 'nutrient_foods'), 'needs_source');
  flag(db.nutrition.local_examples, 'needs_nutritionist_review');
  for (const id of ['paced_breathing', 'sleep_checkin', 'stress_checkin']) {
    flag(byId(db.stress_and_recovery_tools, id), 'needs_source');
  }
  db.care_routines.patch_test.basis += ' needs_clinical_review';
  return db;
}
