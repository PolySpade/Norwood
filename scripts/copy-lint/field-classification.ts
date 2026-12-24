/**
 * THE classification of every string field in data/evidence-database.json.
 *
 * This is the single place that says which database strings are user-facing
 * copy (and so linted) and which are notes for the team (and so skipped).
 * Sources for each decision: CLAUDE_CODE_MASTER_PROMPT.md (sections 4-7) and
 * docs/decisions.md.
 *
 * Kinds
 * - `user`       Shown to users as written. Linted.
 * - `mixed`      A developer instruction that embeds or doubles as user copy
 *                (for example "At 8 weeks, show: '...'"). Linted as a whole,
 *                because the embedded wording ships.
 * - `internal`   Notes, rules and instructions for the team. Never shown.
 *                Not linted (they legitimately say things like "never diagnose").
 * - `structural` Ids, enum values, grades, dates and source URLs. Not prose.
 *                Not linted.
 *
 * Pattern syntax: dot-separated keys; `[]` is any array index; `*` is any one
 * key; `**` is any number of path segments (including none).
 *
 * The first matching rule wins, so specific rules come before general ones.
 * The lint fails closed: a string field that matches no rule is reported as
 * an `unclassified-field` error, so new database fields must be classified
 * here before they can ship.
 */

export type FieldKind = 'user' | 'mixed' | 'internal' | 'structural';

export interface FieldRule {
  pattern: string;
  kind: FieldKind;
  /** Why, when it is not obvious from the name. */
  note?: string;
  /** True for patterns that match nothing yet (fields planned by docs/decisions.md). */
  anticipated?: boolean;
}

export type PathToken = string | number;

export const FIELD_CLASSIFICATION: readonly FieldRule[] = [
  // --- Anywhere ---------------------------------------------------------
  {
    pattern: '**.rules.**',
    kind: 'internal',
    anticipated: true,
    note: 'Decision 5: machine-readable rule blocks added next to the prose they were derived from.',
  },
  { pattern: '**.sources[]', kind: 'structural', note: 'Source URLs.' },
  { pattern: '**.id', kind: 'structural' },
  { pattern: '**.status', kind: 'internal', note: 'DRAFT / review status lines for the team.' },
  { pattern: '**.app_rules[]', kind: 'internal', note: 'Rules for the app, enforced where checkable.' },
  { pattern: '**.copy_rule', kind: 'internal' },
  { pattern: '**.app_note', kind: 'internal', note: 'Spec 7.1: "Honor each app_note" - an instruction, not copy.' },
  { pattern: '**.in_app', kind: 'internal', note: 'Describes the feature to build.' },
  { pattern: '**.in_app_reminder', kind: 'internal' },
  { pattern: '**.grade', kind: 'structural' },
  {
    pattern: '**.allowed_claims[]',
    kind: 'user',
    note: 'The approved claim wordings; they are shown, so they are linted.',
  },

  // --- meta -------------------------------------------------------------
  { pattern: 'meta.grade_scale.*', kind: 'user', note: 'Spec 7.1: grade legend on list screens.' },
  { pattern: 'meta.**', kind: 'internal', note: 'Includes rules_for_app_copy, which says "Never diagnose".' },

  // --- hair_profile -----------------------------------------------------
  { pattern: 'hair_profile.questions[].label', kind: 'user' },
  { pattern: 'hair_profile.questions[].options[]', kind: 'structural', note: 'Enum values; labels live in i18n.' },
  { pattern: 'hair_profile.quick_picks[].label', kind: 'user' },
  { pattern: 'hair_profile.quick_picks[].sets.**', kind: 'structural' },
  {
    pattern: 'hair_profile.quick_picks[].note',
    kind: 'internal',
    note: 'Spec 4.1: "Quick-pick note text is background for us, not user-facing."',
  },
  { pattern: 'hair_profile.background.*', kind: 'user', note: 'Spec 4.1: rendered as a Learn article.' },
  { pattern: 'hair_profile.effects[]', kind: 'internal' },

  // --- hair_loss_types --------------------------------------------------
  { pattern: 'hair_loss_types[].name', kind: 'user' },
  { pattern: 'hair_loss_types[].summary', kind: 'user' },
  { pattern: 'hair_loss_types[].typical_course', kind: 'user' },
  { pattern: 'hair_loss_types[].notes', kind: 'user', note: 'Caveats on the entry; treated as shown.' },

  // --- interventions ----------------------------------------------------
  { pattern: 'interventions[].name', kind: 'user' },
  { pattern: 'interventions[].access', kind: 'user' },
  { pattern: 'interventions[].what_studies_found', kind: 'user' },
  { pattern: 'interventions[].limitations', kind: 'user' },
  { pattern: 'interventions[].category', kind: 'structural' },
  { pattern: 'interventions[].applies_to[]', kind: 'structural' },

  // --- explainers -------------------------------------------------------
  { pattern: 'explainers[].title', kind: 'user' },
  { pattern: 'explainers[].summary', kind: 'user' },
  { pattern: 'explainers[].mechanisms[]', kind: 'user' },
  { pattern: 'explainers[].limitations', kind: 'user' },

  // --- treatment_presets ------------------------------------------------
  {
    pattern: 'treatment_presets.global_rules[]',
    kind: 'mixed',
    note: 'Rules for the app, but the first one quotes the fixed opening line shown on every preset.',
  },
  { pattern: 'treatment_presets.combination_note', kind: 'internal' },
  { pattern: 'treatment_presets.presets[].name', kind: 'user' },
  { pattern: 'treatment_presets.presets[].intervention', kind: 'structural' },
  { pattern: 'treatment_presets.presets[].variants[]', kind: 'structural' },
  {
    pattern: 'treatment_presets.presets[].gate',
    kind: 'mixed',
    note: 'Gate logic for the app, but it quotes the confirmation wording the user sees.',
  },
  {
    pattern: 'treatment_presets.presets[].default_schedule',
    kind: 'mixed',
    note: 'Spec 5.5: used as schedule-picker helper text; also carries app behaviour notes.',
  },
  { pattern: 'treatment_presets.presets[].steps[].label', kind: 'user' },
  { pattern: 'treatment_presets.presets[].label_facts[]', kind: 'user' },
  { pattern: 'treatment_presets.presets[].stop_and_see_doctor[]', kind: 'user' },
  { pattern: 'treatment_presets.presets[].tracking', kind: 'internal', note: 'What the app records.' },
  {
    pattern: 'treatment_presets.presets[].after_course',
    kind: 'mixed',
    note: 'Instruction that quotes the message shown at the end of the course.',
  },
  { pattern: 'treatment_presets.presets[].integrates_with', kind: 'internal' },
  { pattern: 'treatment_presets.presets[].note', kind: 'internal' },

  // --- massage ----------------------------------------------------------
  { pattern: 'massage.honest_summary', kind: 'user' },
  { pattern: 'massage.studies[].what_was_done', kind: 'user', note: 'Spec 5.2: "About the evidence" sheet.' },
  { pattern: 'massage.studies[].who', kind: 'user' },
  { pattern: 'massage.studies[].findings', kind: 'user' },
  {
    pattern: 'massage.studies[].study_forces',
    kind: 'internal',
    note: 'Spec 5.2 and decision 9: study force numbers and the redness target are never shown.',
  },
  {
    pattern: 'massage.studies[].not_reported[]',
    kind: 'user',
    note: 'Not named by the spec; plain-language gaps that the evidence sheet may list, so linted.',
  },
  { pattern: 'massage.studies[].note', kind: 'user', note: 'Caveat on the study; treated as shown.' },
  { pattern: 'massage.studies[].source', kind: 'structural' },
  { pattern: 'massage.zones[].label', kind: 'user' },
  { pattern: 'massage.zones[].used_in[]', kind: 'structural' },
  { pattern: 'massage.techniques[].how', kind: 'user', note: 'Spec 5.2: one-line instruction in the player.' },
  { pattern: 'massage.techniques[].from', kind: 'internal', note: 'Study reference for the reviewer.' },
  { pattern: 'massage.routines[].name', kind: 'user' },
  { pattern: 'massage.routines[].frequency', kind: 'user' },
  { pattern: 'massage.routines[].fidelity', kind: 'user', note: 'Spec 5.2: fidelity note "in plain view".' },
  { pattern: 'massage.routines[].goal', kind: 'structural' },
  { pattern: 'massage.routines[].based_on', kind: 'structural' },
  { pattern: 'massage.routines[].device_option', kind: 'internal', note: 'Instruction to the app.' },
  {
    pattern: 'massage.routines[].region_rotation',
    kind: 'mixed',
    note: 'Rotation logic, phrased so that it may be shown beside the routine.',
  },
  { pattern: 'massage.routines[].steps[].label', kind: 'user' },
  { pattern: 'massage.routines[].steps[].zone', kind: 'structural' },
  { pattern: 'massage.routines[].steps[].technique', kind: 'structural' },
  {
    pattern: 'massage.pressure_guidance_for_app',
    kind: 'mixed',
    note: 'Spec 5.2: the only source of pressure wording; the rest is a note for the reviewer.',
  },
  { pattern: 'massage.technique_rules[]', kind: 'user' },
  { pattern: 'massage.pre_session_check.question', kind: 'user' },
  { pattern: 'massage.pre_session_check.if_yes', kind: 'internal' },
  {
    pattern: 'massage.shedding_notice',
    kind: 'mixed',
    note: 'Spec 5.2: shown before the first session; also carries an instruction to the app.',
  },
  { pattern: 'massage.do_not_massage.draft_list[]', kind: 'user' },
  { pattern: 'massage.region_rotation_order[]', kind: 'structural', note: 'Zone ids for region rotation order.' },
  { pattern: 'massage.tracking.**', kind: 'internal', note: 'What to log and show; wording lives in i18n.' },
  { pattern: 'massage.content_needed[]', kind: 'internal' },

  // --- care_routines ----------------------------------------------------
  { pattern: 'care_routines.honest_summary', kind: 'user' },
  { pattern: 'care_routines.routines[].name', kind: 'user' },
  { pattern: 'care_routines.routines[].goal', kind: 'structural' },
  { pattern: 'care_routines.routines[].default_area', kind: 'structural' },
  {
    pattern: 'care_routines.routines[].default_frequency',
    kind: 'mixed',
    note: 'A default for the app, phrased so that it may be shown.',
  },
  { pattern: 'care_routines.routines[].evidence.supported', kind: 'user', note: 'Spec 5.3: on every card.' },
  { pattern: 'care_routines.routines[].evidence.not_studied', kind: 'user', note: 'Spec 5.3: on every card.' },
  { pattern: 'care_routines.routines[].scalp_option', kind: 'internal' },
  { pattern: 'care_routines.routines[].steps[].label', kind: 'user' },
  { pattern: 'care_routines.routines[].steps[].massage_routine', kind: 'structural' },
  { pattern: 'care_routines.routines[].requires[]', kind: 'structural' },
  { pattern: 'care_routines.routines[].mix.dilution', kind: 'user', note: 'Spec 5.3: mix card.' },
  {
    pattern: 'care_routines.routines[].mix.dilution_basis',
    kind: 'internal',
    note: 'Decision 14: a prose review marker, not copy.',
  },
  { pattern: 'care_routines.routines[].mix.rule', kind: 'user' },
  { pattern: 'care_routines.routines[].mix.alternative', kind: 'user' },
  { pattern: 'care_routines.routines[].expectation_note', kind: 'user' },
  {
    pattern: 'care_routines.routines[].sequence[]',
    kind: 'internal',
    note: 'Routine ids and build notes; the Today timeline wording lives in i18n.',
  },
  { pattern: 'care_routines.microneedling_guide.techniques[].name', kind: 'user' },
  { pattern: 'care_routines.microneedling_guide.techniques[].summary', kind: 'user' },
  { pattern: 'care_routines.microneedling_guide.techniques[].steps[]', kind: 'user' },
  { pattern: 'care_routines.microneedling_guide.techniques[].pros[]', kind: 'user' },
  { pattern: 'care_routines.microneedling_guide.techniques[].watch_outs[]', kind: 'user' },
  { pattern: 'care_routines.microneedling_guide.soothing_agents.gentle_options[]', kind: 'user' },
  { pattern: 'care_routines.microneedling_guide.soothing_agents.skip_for_24h[]', kind: 'user' },
  { pattern: 'care_routines.microneedling_guide.hygiene_and_safety[]', kind: 'user' },
  {
    pattern: 'care_routines.scalp_oil_gate.why',
    kind: 'mixed',
    note: 'Spec 5.3: basis of "the explanation" shown when scalp oil is blocked.',
  },
  { pattern: 'care_routines.scalp_oil_gate.block_scalp_oil_when[]', kind: 'internal', note: 'Gate conditions.' },
  { pattern: 'care_routines.scalp_oil_gate.then', kind: 'internal' },
  { pattern: 'care_routines.patch_test.required_for[]', kind: 'structural' },
  {
    pattern: 'care_routines.patch_test.flow',
    kind: 'mixed',
    note: 'The instruction the user follows, plus what the app schedules.',
  },
  { pattern: 'care_routines.patch_test.basis', kind: 'internal', note: 'Decision 14: prose review marker.' },
  {
    pattern: 'care_routines.stop_rules[]',
    kind: 'mixed',
    note: 'Spec 5.3: applied by the "Something feels wrong" button; symptom wording is shown.',
  },
  { pattern: 'care_routines.other_cautions.draft_list[]', kind: 'user' },
  {
    pattern: 'care_routines.user_custom_routines',
    kind: 'mixed',
    note: 'Instruction that quotes the fixed "not reviewed" label.',
  },

  // --- shampoo_guide ----------------------------------------------------
  { pattern: 'shampoo_guide.honest_summary', kind: 'user' },
  { pattern: 'shampoo_guide.wash_frequency.finding', kind: 'user' },
  { pattern: 'shampoo_guide.wash_frequency.limitation', kind: 'user' },
  { pattern: 'shampoo_guide.wash_frequency.app_tip', kind: 'user' },
  { pattern: 'shampoo_guide.profiles[].for', kind: 'user' },
  { pattern: 'shampoo_guide.profiles[].look_for[]', kind: 'user' },
  { pattern: 'shampoo_guide.profiles[].go_easy_on[]', kind: 'user' },
  { pattern: 'shampoo_guide.profiles[].ingredients_to_check[]', kind: 'user' },
  { pattern: 'shampoo_guide.profiles[].wash', kind: 'user' },
  { pattern: 'shampoo_guide.profiles[].see_doctor_if', kind: 'user' },
  { pattern: 'shampoo_guide.profiles[].evidence_note', kind: 'user', note: 'Spec 7.2: always visible.' },
  { pattern: 'shampoo_guide.myths[].claim', kind: 'user' },
  { pattern: 'shampoo_guide.myths[].fact', kind: 'user' },
  { pattern: 'shampoo_guide.ingredient_checker_terms[].label', kind: 'user' },
  { pattern: 'shampoo_guide.ingredient_checker_terms[].aliases[]', kind: 'structural' },
  { pattern: 'shampoo_guide.ingredient_checker_terms[].category', kind: 'structural' },

  // --- nutrition --------------------------------------------------------
  { pattern: 'nutrition.honest_summary', kind: 'user' },
  { pattern: 'nutrition.supplements[].name', kind: 'user' },
  { pattern: 'nutrition.supplements[].verdict', kind: 'user' },
  { pattern: 'nutrition.supplements[].what_studies_found', kind: 'user' },
  { pattern: 'nutrition.supplements[].cautions', kind: 'user' },
  { pattern: 'nutrition.supplements[].app_tip', kind: 'user', note: 'Spec 7.3: the "tip" on supplement cards.' },
  { pattern: 'nutrition.foods_to_favor[].tip', kind: 'user' },
  { pattern: 'nutrition.foods_to_favor[].evidence', kind: 'user' },
  { pattern: 'nutrition.foods_to_favor[].strength', kind: 'user', note: 'Spec 7.3: strength label visible.' },
  { pattern: 'nutrition.foods_to_limit[].tip', kind: 'user' },
  { pattern: 'nutrition.foods_to_limit[].evidence', kind: 'user' },
  { pattern: 'nutrition.foods_to_limit[].strength', kind: 'user' },
  { pattern: 'nutrition.local_examples.note', kind: 'internal' },
  { pattern: 'nutrition.local_examples.*[]', kind: 'user', note: 'Hidden until its review flag clears.' },
  { pattern: 'nutrition.not_enough_evidence[]', kind: 'user' },
  { pattern: 'nutrition.not_enough_evidence_sources[]', kind: 'structural' },
  { pattern: 'nutrition.optional_habits[].name', kind: 'user' },
  { pattern: 'nutrition.optional_habits[].type', kind: 'structural' },

  // --- stress_and_recovery_tools, system_habits, routine_templates ------
  { pattern: 'stress_and_recovery_tools[].name', kind: 'user' },
  { pattern: 'stress_and_recovery_tools[].presets[].label', kind: 'user' },
  {
    pattern: 'stress_and_recovery_tools[].rationale',
    kind: 'mixed',
    note: 'Evidence text for the tool (decision 1), written partly as a design rationale.',
  },
  { pattern: 'system_habits[].name', kind: 'user' },
  { pattern: 'routine_templates[].name', kind: 'user' },
  {
    pattern: 'routine_templates[].for',
    kind: 'mixed',
    note: 'Audience description that may be shown as the template subtitle.',
  },
  { pattern: 'routine_templates[].items[].*', kind: 'structural' },

  // --- photo_protocol, see_a_doctor_triggers, research_updates ----------
  { pattern: 'photo_protocol.views[]', kind: 'structural' },
  { pattern: 'photo_protocol.cadence', kind: 'user' },
  { pattern: 'photo_protocol.consistency_rules[]', kind: 'user' },
  { pattern: 'photo_protocol.rationale', kind: 'user' },
  { pattern: 'see_a_doctor_triggers[].user_reports', kind: 'user', note: 'Spec 4: safety screener options.' },
  { pattern: 'research_updates[].month', kind: 'structural' },
  { pattern: 'research_updates[].finding', kind: 'user', note: 'Spec 7.1: "What\'s new in research".' },
  { pattern: 'research_updates[].use_in_app', kind: 'internal' },
  { pattern: 'research_updates[].pubmed', kind: 'structural' },
  { pattern: 'research_updates_note', kind: 'internal' },

  // --- Never shown ------------------------------------------------------
  {
    pattern: 'community_guides.**',
    kind: 'internal',
    note: 'Spec 7.1: background for us; never show their text in the app.',
  },
  { pattern: 'community_insights.**', kind: 'internal', note: 'Spec 7.1: background for us.' },
  { pattern: 'content_gaps[]', kind: 'internal' },
  { pattern: 'banned_copy[]', kind: 'internal', note: 'The banned list itself.' },
];

/**
 * Decision 14: these prose fields act as review flags. While the field's text
 * still names one of `meta.review_flags`, every string in the same object is
 * treated as flagged content.
 */
export const PROSE_REVIEW_MARKERS: readonly string[] = [
  'care_routines.routines[].mix.dilution_basis',
  'care_routines.patch_test.basis',
];

type PatternToken = { type: 'key'; key: string } | { type: 'index' } | { type: 'any' } | { type: 'deep' };

function parsePattern(pattern: string): PatternToken[] {
  const tokens: PatternToken[] = [];
  for (const part of pattern.split('.')) {
    let name = part;
    let indexes = 0;
    while (name.endsWith('[]')) {
      name = name.slice(0, -2);
      indexes += 1;
    }
    if (name === '**') tokens.push({ type: 'deep' });
    else if (name === '*') tokens.push({ type: 'any' });
    else if (name.length > 0) tokens.push({ type: 'key', key: name });
    for (let i = 0; i < indexes; i += 1) tokens.push({ type: 'index' });
  }
  return tokens;
}

function matchTokens(pattern: readonly PatternToken[], p: number, path: readonly PathToken[], i: number): boolean {
  if (p === pattern.length) return i === path.length;
  const token = pattern[p];
  if (token === undefined) return false;
  if (token.type === 'deep') {
    for (let skip = i; skip <= path.length; skip += 1) {
      if (matchTokens(pattern, p + 1, path, skip)) return true;
    }
    return false;
  }
  const segment = path[i];
  if (segment === undefined) return false;
  const matches =
    token.type === 'index'
      ? typeof segment === 'number'
      : token.type === 'any'
        ? typeof segment === 'string'
        : segment === token.key;
  return matches && matchTokens(pattern, p + 1, path, i + 1);
}

const parsedPatterns = new Map<string, PatternToken[]>();

/** True when a path (keys and array indexes) matches a pattern. */
export function matchesPattern(pattern: string, path: readonly PathToken[]): boolean {
  let parsed = parsedPatterns.get(pattern);
  if (parsed === undefined) {
    parsed = parsePattern(pattern);
    parsedPatterns.set(pattern, parsed);
  }
  return matchTokens(parsed, 0, path, 0);
}

/** The first classification rule that matches the path, if any. */
export function classifyField(
  path: readonly PathToken[],
  rules: readonly FieldRule[] = FIELD_CLASSIFICATION,
): FieldRule | undefined {
  return rules.find((rule) => matchesPattern(rule.pattern, path));
}

/** `['a', 'b', 1, 'c']` -> `a.b[1].c` */
export function formatPath(path: readonly PathToken[]): string {
  let out = '';
  for (const segment of path) {
    if (typeof segment === 'number') out += `[${segment}]`;
    else out += out.length === 0 ? segment : `.${segment}`;
  }
  return out;
}

export function isLintedKind(kind: FieldKind): boolean {
  return kind === 'user' || kind === 'mixed';
}
