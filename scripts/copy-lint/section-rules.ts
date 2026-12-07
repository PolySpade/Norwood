/**
 * Section wording rules: the parts of each section's `app_rules` (and of the
 * matching spec sections) that string matching can genuinely check.
 *
 * The rules in the database are prose, so their terms have to be written out
 * here. To keep the two from drifting apart, every rule that comes from the
 * database names the `app_rules` list it was read from and the quoted terms
 * that rule must still contain; if no entry of that list contains them any
 * more, the lint reports a `rule-drift` error and this file must be updated.
 *
 * Rules that cannot be checked mechanically are listed, with the reason, in
 * NOT_MECHANICALLY_CHECKED. They are printed by the CLI; nothing pretends to
 * enforce them.
 */

export type SectionId = 'nutrition' | 'shampoo_guide';

export interface SectionWordingRule {
  id: string;
  section: SectionId;
  /** Terms that must not appear. Matched as whole words, like banned phrases. */
  terms: readonly string[];
  /** Where the rule comes from, for reports. */
  source: string;
  /** What the rule says, for reports. */
  summary: string;
  /** Apply to user-facing database fields under this top-level key. */
  appliesToDatabase: boolean;
  /** Apply to UI strings whose key belongs to the section (see uiSectionsForKey). */
  appliesToUi: boolean;
  /** Database `app_rules` list one of whose entries must still contain every `mustMention` term. */
  drift?: { appRulesOf: SectionId; mustMention: readonly string[] };
}

export const SECTION_WORDING_RULES: readonly SectionWordingRule[] = [
  {
    id: 'nutrition-wording',
    section: 'nutrition',
    terms: ['avoid', 'ban', 'bad food', 'bad foods'],
    source: 'nutrition.app_rules',
    summary: "Say 'limit' or 'go easy on', never 'avoid', 'ban' or 'bad food'.",
    appliesToDatabase: true,
    appliesToUi: true,
    drift: { appRulesOf: 'nutrition', mustMention: ["'avoid'", "'ban'", "'bad food'"] },
  },
  {
    id: 'shampoo-ingredient-framing',
    section: 'shampoo_guide',
    terms: ['dangerous', 'toxic'],
    source: 'shampoo_guide.app_rules',
    summary: "'Ingredients to check' is framed as 'if your scalp reacts', never as dangerous or toxic.",
    appliesToDatabase: true,
    appliesToUi: true,
    drift: { appRulesOf: 'shampoo_guide', mustMention: ['dangerous', 'toxic'] },
  },
  {
    id: 'shampoo-checker-wording',
    section: 'shampoo_guide',
    terms: ['bad', 'unsafe'],
    source: 'CLAUDE_CODE_MASTER_PROMPT.md section 7.2',
    summary: 'Ingredient checker output is never worded as "bad" or "unsafe".',
    // The spec states this for the checker's output strings, which live in i18n.
    appliesToDatabase: false,
    appliesToUi: true,
  },
];

/**
 * Which sections a UI string key belongs to, judged from the key itself.
 * A key belongs to a section when any part of it contains one of these words
 * (case-insensitive): for example `learn.shampoo.checker.result` or
 * `nutrition.supplementCard.footer`.
 */
const UI_SECTION_KEY_WORDS: Readonly<Record<SectionId, RegExp>> = {
  nutrition: /nutrition|food|supplement|diet/i,
  shampoo_guide: /shampoo|ingredient/i,
};

export function uiSectionsForKey(key: string): SectionId[] {
  const sections: SectionId[] = [];
  for (const section of ['nutrition', 'shampoo_guide'] as const) {
    if (UI_SECTION_KEY_WORDS[section].test(key)) sections.push(section);
  }
  return sections;
}

export interface UncheckedRule {
  source: string;
  rule: string;
  why: string;
}

/** Rules the lint does NOT enforce, and why. Reported, not faked. */
export const NOT_MECHANICALLY_CHECKED: readonly UncheckedRule[] = [
  {
    source: '*.allowed_claims (massage, care_routines, shampoo_guide, nutrition)',
    rule: 'Copy may only make the allowed claims.',
    why: 'Whether free text stays within a set of claims is a judgement about meaning. Use getAllowedClaims() to render claims from the list instead.',
  },
  {
    source: 'meta.rules_for_app_copy',
    rule: 'Describe what studies found; never promise a result. Never diagnose. Medicines for education only. Every intervention screen shows grade, limitations and sources.',
    why: 'Promises and diagnoses can be phrased in unlimited ways; only the banned_copy phrases are matched. The last rule is about screen structure, not strings.',
  },
  {
    source: 'shampoo_guide.app_rules / nutrition.app_rules / spec section 2',
    rule: 'No brand names or rankings.',
    why: 'There is no list of brand names to match against. Only URLs in UI strings are checked.',
  },
  {
    source: 'nutrition.app_rules',
    rule: 'No doses in nutrition copy.',
    why: 'Checked for UI strings only. Database evidence text legitimately quotes study figures (decision 9), and a pattern cannot tell a study figure from an instruction.',
  },
  {
    source: 'nutrition.app_rules',
    rule: 'No calorie targets, weight goals, food scoring or restrictive plans. Never encourage cutting food groups.',
    why: 'About features and meaning, not fixed wording.',
  },
  {
    source: 'nutrition.app_rules',
    rule: 'Every supplement card ends with: tell your doctor or pharmacist what you take.',
    why: 'About screen structure; needs a component test in the Learn phase.',
  },
  {
    source: 'shampoo_guide.app_rules',
    rule: 'Any persistent flaking, itch or redness routes to the dermatologist card.',
    why: 'App behaviour, not wording.',
  },
  {
    source: 'treatment_presets.global_rules',
    rule: 'The app never tells a user to start, stop, increase or combine a medicine; label facts are shown with their source; presets link to evidence and the side-effect log.',
    why: 'About meaning and screen structure.',
  },
  {
    source: 'massage.tracking.copy_rule, nutrition.optional_habits[].copy_rule, hair_claim_allowed: false',
    rule: 'No hours target or implied result; neutral counts with no warnings or shaming; no hair claim on stress tools.',
    why: 'About meaning and presentation.',
  },
];
