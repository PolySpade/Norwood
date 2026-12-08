/**
 * Shapes a massage routine from the content database for the routine detail
 * screen. Pure: everything it returns is copied from the database, nothing is
 * written here.
 *
 * Deliberately NOT read (see `scripts/copy-lint/field-classification.ts` and
 * master prompt 5.2):
 *   - `massage.studies[]` (`what_was_done` carries a device brand and rpm,
 *     `study_forces` carries force numbers). The evidence sheet is phase 4.
 *   - `massage.pressure_guidance_for_app`, `shedding_notice`, `technique_rules`,
 *     `pre_session_check`: they belong to the guided player (phase 4).
 *   - `massage.do_not_massage`: hidden behind `needs_clinical_review`.
 *   - `routines[].device_option`, `massage.tracking`, `content_needed`:
 *     instructions to the app, not user copy.
 *   - `routines[].region_rotation`: a developer note mixed with user wording.
 *   - `techniques[].how`: the one-line instruction for the player; some
 *     routines reuse a technique id on a zone its text does not describe.
 */
import { getContent, isEntryHidden, type ContentDocument, type Grade } from '@/content';

/**
 * The evidence entry that covers the massage routines. No routine carries an
 * explicit link; `routine_templates` pairs this habit id with `massage_routine`
 * ids, and its `what_studies_found` describes all three massage studies.
 */
export const MASSAGE_INTERVENTION_ID = 'scalp_massage';

export type MassageRoutineListItem = {
  id: string;
  name: string;
  minutes: number;
  frequency: string;
};

export type MassageRoutineStepView = {
  /** 1-based position in the routine. */
  position: number;
  /**
   * The step's own label, else its zone's label. Null when the database has
   * neither (the "region of the day" steps), so the screen falls back to a
   * neutral "Step N".
   */
  label: string | null;
  seconds: number;
  /** Technique id for rendering the step illustration (`press`, `circle`, etc.). */
  techniqueId: string;
  /** Stable seed for the placeholder thumbnail. */
  artSeed: string;
};

export type MassageRoutineGrade = {
  grade: Grade;
  /** `meta.grade_scale` text for this grade. */
  meaning: string;
};

export type MassageRoutineDetail = {
  id: string;
  name: string;
  minutes: number;
  frequency: string;
  /** How far the routine is from the study it is based on. Always shown. */
  fidelity: string;
  /** `massage.honest_summary`. */
  about: string;
  /** Null when the evidence entry is missing or hidden by a review flag. */
  grade: MassageRoutineGrade | null;
  /** Null while `massage.do_not_massage` is hidden by a review flag. */
  doNotMassage: string[] | null;
  steps: MassageRoutineStepView[];
  /** Sum of the step timings. */
  totalSeconds: number;
};

function visibleRoutines(doc: ContentDocument) {
  if (isEntryHidden(doc.massage)) return [];
  return doc.massage.routines.filter((routine) => !isEntryHidden(routine));
}

/** The massage routines that may be shown, in database order. */
export function listMassageRoutines(doc: ContentDocument = getContent()): MassageRoutineListItem[] {
  return visibleRoutines(doc).map(({ id, name, minutes, frequency }) => ({
    id,
    name,
    minutes,
    frequency,
  }));
}

function gradeFor(doc: ContentDocument): MassageRoutineGrade | null {
  const intervention = doc.interventions.find((entry) => entry.id === MASSAGE_INTERVENTION_ID);
  if (!intervention || isEntryHidden(intervention)) return null;
  return { grade: intervention.grade, meaning: doc.meta.grade_scale[intervention.grade] };
}

/** The detail view of one routine, or null if it does not exist or is hidden. */
export function getMassageRoutineDetail(
  id: string,
  doc: ContentDocument = getContent()
): MassageRoutineDetail | null {
  const routine = visibleRoutines(doc).find((entry) => entry.id === id);
  if (!routine) return null;

  const zoneLabels = new Map(doc.massage.zones.map((zone) => [zone.id, zone.label]));

  const steps = routine.steps.map((step, index): MassageRoutineStepView => ({
    position: index + 1,
    // TODO(content): `whole_scalp` and `region_of_the_day` are not in
    // `massage.zones`, and techniques have no display name, so some steps
    // have no label in the database.
    label: step.label ?? zoneLabels.get(step.zone) ?? null,
    seconds: step.seconds,
    techniqueId: step.technique,
    artSeed: `${routine.id}-${index}-${step.zone}-${step.technique}`,
  }));

  return {
    id: routine.id,
    name: routine.name,
    minutes: routine.minutes,
    frequency: routine.frequency,
    fidelity: routine.fidelity,
    about: doc.massage.honest_summary,
    // The grade belongs to the hair evidence entry, so a routine that may not
    // carry a hair claim (wind_down) shows none.
    grade: routine.hair_claim_allowed === false ? null : gradeFor(doc),
    doNotMassage: isEntryHidden(doc.massage.do_not_massage)
      ? null
      : [...doc.massage.do_not_massage.draft_list],
    steps,
    totalSeconds: steps.reduce((sum, step) => sum + step.seconds, 0),
  };
}

/** Splits a step length into whole minutes and leftover seconds for display. */
export function splitDuration(totalSeconds: number): { minutes: number; seconds: number } {
  const safe = Math.max(0, Math.round(totalSeconds));
  return { minutes: Math.floor(safe / 60), seconds: safe % 60 };
}
