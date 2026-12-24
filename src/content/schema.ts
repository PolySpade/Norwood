/**
 * Zod schemas and inferred types for `data/evidence-database.json`.
 *
 * Rules followed here:
 * - Every object is "loose": unknown keys are kept, never stripped. This matters
 *   for safety, because a review flag added to an entry by a content update must
 *   survive validation so the review-flag scanner can still see it.
 * - Fields the app reads are typed exactly. Fields that only some entries carry
 *   are optional.
 * - No health copy lives in this file. It only describes shapes.
 */
import { z } from 'zod';

/** The five review flags named in the spec (section 2) and in `meta.review_flags`. */
export const REVIEW_FLAGS = [
  'needs_source',
  'needs_clinical_review',
  'needs_nutritionist_review',
  'cautions_needs_clinical_review',
  'stop_and_see_doctor_needs_review',
] as const;

export type ReviewFlag = (typeof REVIEW_FLAGS)[number];

const reviewFlagFields = {
  needs_source: z.boolean().optional(),
  needs_clinical_review: z.boolean().optional(),
  needs_nutritionist_review: z.boolean().optional(),
  cautions_needs_clinical_review: z.boolean().optional(),
  stop_and_see_doctor_needs_review: z.boolean().optional(),
};

/** Loose object that may carry any of the review flags. */
function entry<S extends z.ZodRawShape>(shape: S) {
  return z.looseObject({ ...reviewFlagFields, ...shape });
}

const str = z.string();
const strList = z.array(z.string());

/** `major.minor.patch` with optional pre-release and build parts. */
export const SEMVER_PATTERN =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z.-]+)?$/;

export const gradeSchema = z.enum(['A', 'B', 'C', 'D', 'W']);
export type Grade = z.infer<typeof gradeSchema>;

// ---------------------------------------------------------------- meta

export const metaSchema = z.looseObject({
  title: str,
  version: z.string().regex(SEMVER_PATTERN, 'meta.version must be a semver string'),
  compiled: str,
  status: str,
  purpose: str,
  grade_scale: z.looseObject({ A: str, B: str, C: str, D: str, W: str }),
  rules_for_app_copy: strList,
  external_references: z.record(z.string(), z.string()),
  pairs_with: str,
  review_flags: strList,
});

// -------------------------------------------------------- hair_profile

export const hairProfileQuestionSchema = entry({
  id: str,
  label: str,
  options: strList,
  multi: z.boolean().optional(),
});

export const hairProfileQuickPickSchema = entry({
  id: str,
  label: str,
  /** Question id -> preselected answer (single value or list for multi questions). */
  sets: z.record(z.string(), z.union([z.string(), strList])),
  note: str.optional(),
});

export const hairProfileSchema = entry({
  status: str,
  questions: z.array(hairProfileQuestionSchema),
  quick_picks: z.array(hairProfileQuickPickSchema),
  background: entry({
    asian_hair: str,
    why_it_matters: str,
    oiliness: str,
    sources: strList,
  }),
  effects: strList,
});

// ------------------------------------------------------ hair_loss_types

export const hairLossTypeSchema = entry({
  id: str,
  name: str,
  summary: str,
  typical_course: str,
  notes: str.optional(),
  sources: strList,
});

// -------------------------------------------------------- interventions

export const interventionSchema = entry({
  id: str,
  name: str,
  category: str,
  access: str,
  grade: gradeSchema,
  applies_to: strList,
  what_studies_found: str,
  limitations: str,
  trackable_as_habit: z.boolean(),
  requires_clinician: z.boolean(),
  app_note: str.optional(),
  sources: strList,
});

// ---------------------------------------------------- treatment_presets

export const treatmentPresetStepSchema = entry({
  label: str,
  timer_optional: z.boolean().optional(),
});

export const treatmentPresetSchema = entry({
  id: str,
  name: str,
  /** Id of the matching `interventions` entry; absent on the free-form preset. */
  intervention: str.optional(),
  gate: str,
  variants: strList.optional(),
  default_schedule: str.optional(),
  steps: z.array(treatmentPresetStepSchema),
  label_facts: strList,
  stop_and_see_doctor: strList.optional(),
  tracking: str.optional(),
  after_course: str.optional(),
  integrates_with: str.optional(),
  note: str.optional(),
  sources: strList.optional(),
});

export const treatmentPresetsSchema = entry({
  status: str,
  global_rules: strList,
  presets: z.array(treatmentPresetSchema),
  combination_note: str,
});

// -------------------------------------------------------------- massage

export const massageStudySchema = entry({
  id: str,
  what_was_done: str,
  who: str,
  study_forces: str.optional(),
  findings: str.optional(),
  not_reported: strList,
  note: str.optional(),
  source: str,
});

export const massageZoneSchema = entry({
  id: str,
  label: str,
  used_in: strList.optional(),
});

export const massageTechniqueSchema = entry({
  id: str,
  how: str,
  from: str,
});

export const massageStepSchema = entry({
  zone: str,
  technique: str,
  seconds: z.number(),
  label: str.optional(),
});

export const massageRoutineSchema = entry({
  id: str,
  name: str,
  goal: str,
  minutes: z.number(),
  frequency: str,
  based_on: str,
  fidelity: str,
  device_option: str.optional(),
  region_rotation: str.optional(),
  hair_claim_allowed: z.boolean().optional(),
  steps: z.array(massageStepSchema),
});

/** A list that is still a draft: `{ needs_clinical_review, draft_list }`. */
export const draftListSchema = entry({
  draft_list: strList,
});

export const massageSchema = entry({
  status: str,
  honest_summary: str,
  studies: z.array(massageStudySchema),
  zones: z.array(massageZoneSchema),
  techniques: z.array(massageTechniqueSchema),
  routines: z.array(massageRoutineSchema),
  pressure_guidance_for_app: str,
  technique_rules: strList,
  pre_session_check: entry({ question: str, if_yes: str }),
  shedding_notice: str,
  do_not_massage: draftListSchema,
  region_rotation_order: strList.optional(),
  tracking: entry({ log: strList, show: str, copy_rule: str }),
  allowed_claims: strList,
  content_needed: strList,
});

// -------------------------------------------------------- care_routines

export const careRoutineStepSchema = entry({
  label: str,
  seconds: z.number(),
  timer: z.boolean().optional(),
  notify_when_done: z.boolean().optional(),
  massage_routine: str.optional(),
});

export const careRoutineEvidenceSchema = entry({
  grade: gradeSchema,
  supported: str,
  not_studied: str,
  sources: strList.optional(),
});

export const careRoutineMixSchema = entry({
  dilution: str,
  dilution_basis: str,
  rule: str,
  alternative: str,
});

export const careRoutineSchema = entry({
  id: str,
  name: str,
  goal: str,
  total_minutes: z.number().optional(),
  default_frequency: str,
  evidence: careRoutineEvidenceSchema,
  default_area: str.optional(),
  scalp_option: str.optional(),
  requires: strList.optional(),
  mix: careRoutineMixSchema.optional(),
  /** Timed steps. Absent on routines that are only an ordered `sequence`. */
  steps: z.array(careRoutineStepSchema).optional(),
  sequence: strList.optional(),
  expectation_note: str.optional(),
});

export const microneedlingTechniqueSchema = entry({
  id: z.enum(['dermaroller', 'dermastamp']),
  name: str,
  summary: str,
  steps: strList,
  pros: strList,
  watch_outs: strList,
});

export const microneedlingGuideSchema = entry({
  techniques: z.array(microneedlingTechniqueSchema),
  soothing_agents: entry({
    gentle_options: strList,
    skip_for_24h: strList,
  }),
  hygiene_and_safety: strList,
});

export const careRoutinesSchema = entry({
  status: str,
  honest_summary: str,
  routines: z.array(careRoutineSchema),
  microneedling_guide: microneedlingGuideSchema.optional(),
  scalp_oil_gate: entry({
    why: str,
    block_scalp_oil_when: strList,
    then: str,
    sources: strList,
  }),
  patch_test: entry({
    required_for: strList,
    flow: str,
    basis: str,
    sources: strList,
  }),
  stop_rules: strList,
  other_cautions: draftListSchema,
  allowed_claims: strList,
  user_custom_routines: str,
});

// -------------------------------------------------------- shampoo_guide

export const shampooProfileSchema = entry({
  id: str,
  for: str,
  look_for: strList,
  go_easy_on: strList.optional(),
  ingredients_to_check: strList.optional(),
  wash: str,
  see_doctor_if: str.optional(),
  evidence_note: str,
  sources: strList.optional(),
});

export const shampooMythSchema = entry({
  claim: str,
  fact: str,
});

export const ingredientCheckerTermSchema = entry({
  id: str,
  label: str,
  aliases: strList,
  category: z.enum(['sensitive_check', 'anti_dandruff_active']),
});

export const shampooGuideSchema = entry({
  status: str,
  honest_summary: str,
  app_rules: strList,
  wash_frequency: entry({
    finding: str,
    limitation: str,
    app_tip: str,
    sources: strList,
  }),
  profiles: z.array(shampooProfileSchema),
  myths: z.array(shampooMythSchema),
  allowed_claims: strList,
  ingredient_checker_terms: z.array(ingredientCheckerTermSchema).optional(),
});

// ------------------------------------------------------------ nutrition

export const supplementSchema = entry({
  id: str,
  name: str,
  grade: gradeSchema,
  verdict: str,
  what_studies_found: str,
  cautions: str,
  app_tip: str,
  in_app_reminder: str.optional(),
  sources: strList,
});

export const foodTipSchema = entry({
  id: str,
  tip: str,
  evidence: str,
  strength: str,
  sources: strList,
});

export const localExamplesSchema = entry({
  note: str,
  protein: strList,
  vegetables_and_herbs: strList,
  iron_and_zinc: strList,
});

export const optionalHabitSchema = entry({
  id: str,
  name: str,
  type: str,
  copy_rule: str.optional(),
});

export const nutritionSchema = entry({
  status: str,
  honest_summary: str,
  app_rules: strList,
  supplements: z.array(supplementSchema),
  foods_to_favor: z.array(foodTipSchema),
  local_examples: localExamplesSchema,
  foods_to_limit: z.array(foodTipSchema),
  not_enough_evidence: strList,
  not_enough_evidence_sources: strList,
  optional_habits: z.array(optionalHabitSchema),
  allowed_claims: strList,
});

// ------------------------------------------- stress_and_recovery_tools

export const breathingPresetSchema = entry({
  id: str,
  label: str,
  inhale_seconds: z.number(),
  hold_seconds: z.number(),
  exhale_seconds: z.number(),
  duration_minutes: z.number(),
});

export const stressToolSchema = entry({
  id: str,
  name: str,
  grade: gradeSchema,
  in_app: str,
  hair_claim_allowed: z.boolean(),
  rationale: str.optional(),
  sources: strList.optional(),
  presets: z.array(breathingPresetSchema).optional(),
});

// ------------------------------------------- habits, templates, photos

export const systemHabitSchema = entry({
  id: str,
  name: str,
  in_app: str,
});

export const routineTemplateItemSchema = entry({
  habit: str,
  when: str,
  minutes: z.number().optional(),
  massage_routine: str.optional(),
});

export const routineTemplateSchema = entry({
  id: str,
  name: str,
  for: str,
  items: z.array(routineTemplateItemSchema),
});

export const photoProtocolSchema = entry({
  views: strList,
  cadence: str,
  consistency_rules: strList,
  rationale: str,
  sources: strList,
});

export const seeDoctorTriggerSchema = entry({
  id: str,
  user_reports: str,
  sources: strList,
});

export const researchUpdateSchema = entry({
  month: str,
  finding: str,
  use_in_app: str,
  pubmed: str,
});

// ------------------------------- background only (never shown in app)

export const communityGuideSchema = entry({
  id: str,
  title: str,
  url: str,
  author_type: str,
  status: str,
  framework: entry({
    name: str,
    idea: str,
    pillars: z.array(
      entry({
        mechanism: str,
        guide_recommends: str,
        maps_to: str,
        our_grade: str,
        agreement: str,
      }),
    ),
  }),
  other_points: strList,
  claims_to_treat_with_caution: z.array(entry({ claim: str, check: str })),
  excluded_from_app: strList,
  product_implications: strList,
});

export const communityInsightsSchema = entry({
  status: str,
  source: str,
  observations: z.array(entry({ signal: str, product_implication: str })),
});

// ------------------------------------------------------------ document

/** The whole database: all 20 top-level keys. */
export const contentSchema = z.looseObject({
  meta: metaSchema,
  hair_profile: hairProfileSchema,
  hair_loss_types: z.array(hairLossTypeSchema),
  interventions: z.array(interventionSchema),
  treatment_presets: treatmentPresetsSchema,
  massage: massageSchema,
  care_routines: careRoutinesSchema,
  shampoo_guide: shampooGuideSchema,
  nutrition: nutritionSchema,
  stress_and_recovery_tools: z.array(stressToolSchema),
  system_habits: z.array(systemHabitSchema),
  routine_templates: z.array(routineTemplateSchema),
  photo_protocol: photoProtocolSchema,
  see_a_doctor_triggers: z.array(seeDoctorTriggerSchema),
  research_updates: z.array(researchUpdateSchema),
  research_updates_note: str,
  community_guides: z.array(communityGuideSchema),
  community_insights: communityInsightsSchema,
  content_gaps: strList,
  banned_copy: strList,
});

export type ContentDocument = z.infer<typeof contentSchema>;
export type ContentMeta = z.infer<typeof metaSchema>;
export type HairProfile = z.infer<typeof hairProfileSchema>;
export type HairProfileQuestion = z.infer<typeof hairProfileQuestionSchema>;
export type HairProfileQuickPick = z.infer<typeof hairProfileQuickPickSchema>;
export type HairLossType = z.infer<typeof hairLossTypeSchema>;
export type Intervention = z.infer<typeof interventionSchema>;
export type TreatmentPresets = z.infer<typeof treatmentPresetsSchema>;
export type TreatmentPreset = z.infer<typeof treatmentPresetSchema>;
export type TreatmentPresetStep = z.infer<typeof treatmentPresetStepSchema>;
export type Massage = z.infer<typeof massageSchema>;
export type MassageStudy = z.infer<typeof massageStudySchema>;
export type MassageZone = z.infer<typeof massageZoneSchema>;
export type MassageTechnique = z.infer<typeof massageTechniqueSchema>;
export type MassageRoutine = z.infer<typeof massageRoutineSchema>;
export type MassageStep = z.infer<typeof massageStepSchema>;
export type DraftList = z.infer<typeof draftListSchema>;
export type CareRoutines = z.infer<typeof careRoutinesSchema>;
export type CareRoutine = z.infer<typeof careRoutineSchema>;
export type CareRoutineStep = z.infer<typeof careRoutineStepSchema>;
export type CareRoutineMix = z.infer<typeof careRoutineMixSchema>;
export type MicroneedlingTechnique = z.infer<typeof microneedlingTechniqueSchema>;
export type MicroneedlingGuide = z.infer<typeof microneedlingGuideSchema>;
export type ShampooGuide = z.infer<typeof shampooGuideSchema>;
export type ShampooProfile = z.infer<typeof shampooProfileSchema>;
export type ShampooMyth = z.infer<typeof shampooMythSchema>;
export type IngredientCheckerTerm = z.infer<typeof ingredientCheckerTermSchema>;
export type BreathingPresetContent = z.infer<typeof breathingPresetSchema>;
export type Nutrition = z.infer<typeof nutritionSchema>;
export type Supplement = z.infer<typeof supplementSchema>;
export type FoodTip = z.infer<typeof foodTipSchema>;
export type LocalExamples = z.infer<typeof localExamplesSchema>;
export type OptionalHabit = z.infer<typeof optionalHabitSchema>;
export type StressTool = z.infer<typeof stressToolSchema>;
export type SystemHabit = z.infer<typeof systemHabitSchema>;
export type RoutineTemplate = z.infer<typeof routineTemplateSchema>;
export type RoutineTemplateItem = z.infer<typeof routineTemplateItemSchema>;
export type PhotoProtocol = z.infer<typeof photoProtocolSchema>;
export type SeeDoctorTrigger = z.infer<typeof seeDoctorTriggerSchema>;
export type ResearchUpdate = z.infer<typeof researchUpdateSchema>;
export type CommunityGuide = z.infer<typeof communityGuideSchema>;
export type CommunityInsights = z.infer<typeof communityInsightsSchema>;
