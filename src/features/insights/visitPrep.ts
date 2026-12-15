/**
 * Clinician visit-preparation checklist builder.
 *
 * Clinical/health tips are extracted strictly from `data/evidence-database.json`
 * (`treatment_presets`, `nutrition.supplements`, and `see_a_doctor_triggers`).
 */
import { getContent, isEntryHidden, isFieldHidden, visible, type ContentDocument } from '@/content';
import {
  evaluatePersistentScalpTriggers,
  type ScalpCheckinRecord,
} from '@/features/calm/calmLogic';

export type VisitPrepItemKind =
  | 'finasteride_psa'
  | 'biotin_lab'
  | 'persistent_scalp'
  | 'screener_triggers'
  | 'side_effects'
  | 'photo_sessions';

export interface VisitPrepItem {
  id: VisitPrepItemKind;
  kind: VisitPrepItemKind;
  /** Exact clinical/evidence text from `data/evidence-database.json`, when applicable. */
  evidenceText: string | null;
  /** Exact `user_reports` lines from `see_a_doctor_triggers`, when applicable. */
  reasons: string[];
  /** Count of logged records for summary items (`side_effects`, `photo_sessions`). */
  count?: number;
  /** Most recent local date (`YYYY-MM-DD`) when applicable. */
  latestDate?: string;
  /** True when the item highlights a clinician discussion note; false for neutral log counts. */
  isCaution: boolean;
}

export interface VisitPrepInput {
  treatments: readonly { presetId: string; paused: boolean; endedAt: number | null }[];
  supplements: readonly { name: string }[];
  scalpCheckins: readonly ScalpCheckinRecord[];
  screenerTriggers: readonly string[];
  sideEffects: readonly { localDate: string; note: string }[];
  photoSessions: readonly { localDate: string }[];
}

/** Presets whose label says the medicine changes PSA blood test results. */
const PSA_PRESET_IDS: readonly string[] = [
  'finasteride',
  'oral_finasteride',
  'finasteride_topical',
  'dutasteride',
];

export function buildVisitPrepChecklist(
  input: VisitPrepInput,
  doc: ContentDocument = getContent()
): VisitPrepItem[] {
  const items: VisitPrepItem[] = [];

  // 1. Active finasteride or dutasteride -> PSA blood-test reminder from that
  //    preset's treatment_presets label_facts
  const activePsaTreatment = input.treatments.find(
    (t) => PSA_PRESET_IDS.includes(t.presetId) && !t.paused && t.endedAt === null
  );
  if (activePsaTreatment && !isEntryHidden(doc.treatment_presets)) {
    const finPreset = doc.treatment_presets.presets.find(
      (p) => p.id === activePsaTreatment.presetId
    );
    if (finPreset && !isFieldHidden(finPreset, 'label_facts')) {
      const psaSentence = finPreset.label_facts.find((fact) => /PSA/i.test(fact));
      if (psaSentence) {
        items.push({
          id: 'finasteride_psa',
          kind: 'finasteride_psa',
          evidenceText: psaSentence,
          reasons: [],
          isCaution: true,
        });
      }
    }
  }

  // 2. Biotin supplement logged -> lab-test warning from nutrition.supplements
  const hasBiotinLogged = input.supplements.some((s) => /\bbiotin\b|vitamin\s*b7/i.test(s.name));
  if (hasBiotinLogged && !isEntryHidden(doc.nutrition)) {
    const biotinEntry = doc.nutrition.supplements.find((s) => s.id === 'biotin');
    if (biotinEntry && !isFieldHidden(biotinEntry, 'app_tip')) {
      items.push({
        id: 'biotin_lab',
        kind: 'biotin_lab',
        evidenceText: biotinEntry.app_tip,
        reasons: [],
        isCaution: true,
      });
    }
  }

  // Lookup map of visible `see_a_doctor_triggers`
  const visibleTriggers = visible(doc.see_a_doctor_triggers);
  const triggerMap = new Map(visibleTriggers.map((t) => [t.id, t.user_reports]));

  // 3. Persistent scalp / prolonged shedding triggers from weekly scalp check-ins
  const scalpTriggerResult = evaluatePersistentScalpTriggers(input.scalpCheckins, doc);
  const scalpReasons = scalpTriggerResult.matchedTriggerIds
    .map((id) => triggerMap.get(id))
    .filter((v): v is string => Boolean(v));
  if (scalpTriggerResult.shouldShowDermatologistCard && scalpReasons.length > 0) {
    items.push({
      id: 'persistent_scalp',
      kind: 'persistent_scalp',
      evidenceText: scalpReasons.join(' · '),
      reasons: scalpReasons,
      isCaution: true,
    });
  }

  // 4. Onboarding screener triggers from `see_a_doctor_triggers`
  const screenerReasons = Array.from(new Set(input.screenerTriggers))
    .map((id) => triggerMap.get(id))
    .filter((v): v is string => Boolean(v));
  if (screenerReasons.length > 0) {
    items.push({
      id: 'screener_triggers',
      kind: 'screener_triggers',
      evidenceText: screenerReasons.join(' · '),
      reasons: screenerReasons,
      isCaution: true,
    });
  }

  // 5. Logged side-effect notes summary
  if (input.sideEffects.length > 0) {
    const latestDate = [...input.sideEffects].map((se) => se.localDate).sort().pop();
    items.push({
      id: 'side_effects',
      kind: 'side_effects',
      evidenceText: null,
      reasons: [],
      count: input.sideEffects.length,
      latestDate,
      isCaution: false,
    });
  }

  // 6. Dated photo sessions summary
  if (input.photoSessions.length > 0) {
    const latestDate = [...input.photoSessions].map((ps) => ps.localDate).sort().pop();
    items.push({
      id: 'photo_sessions',
      kind: 'photo_sessions',
      evidenceText: null,
      reasons: [],
      count: input.photoSessions.length,
      latestDate,
      isCaution: false,
    });
  }

  return items;
}
