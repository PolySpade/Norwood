/**
 * Dose-like pattern detection.
 *
 * Decision 9: a dose is an instruction to the user about how much to take or
 * apply. UI strings must contain none. Study strengths inside database
 * evidence text ("5% minoxidil") are allowed, so the lint applies this only
 * to src/i18n/*.json. `findDoseLikeNumbers` is exported for later phases'
 * "no screen renders a numeric dose" tests.
 *
 * What counts as dose-like:
 *
 * - amount:   a quantity followed by a dose unit - "5 mg", "1-2 drops",
 *             "0.5 mL", "2 tablets", "two capsules", "5%".
 *             An i18n placeholder counts as a quantity before a mass, volume
 *             or count unit ("{{amount}} mg"), but NOT before "%": a
 *             "{{percent}}%" adherence or progress figure is not a dose.
 * - frequency: a take/apply/use instruction that carries a quantity and a
 *             frequency - "take 2 twice daily", "apply one once a day".
 *
 * A frequency on its own ("Twice daily", "3 times a week") is a schedule, not
 * a dose, and is not flagged: the spec asks for schedule pickers.
 */

import { makeSnippet, normaliseText } from './text';

export type DoseKind = 'amount' | 'frequency';

export interface DoseMatch {
  kind: DoseKind;
  match: string;
  index: number;
  /** Lower-cased unit for `amount` matches (for example "mg", "%"). */
  unit?: string;
  snippet: string;
}

const NUMBER_WORDS =
  'half|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve';
const NUMBER = '\\d+(?:[.,]\\d+)?(?:\\s*(?:-|to|or|\\/)\\s*\\d+(?:[.,]\\d+)?)?';
const PLACEHOLDER = '\\{\\{[^}]*\\}\\}';
const UNITS =
  'mg|mcg|\\u00B5g|\\u03BCg|ug|g|ml|iu|' +
  'drops?|tablets?|capsules?|pills?|softgels?|gummy|gummies|' +
  'puffs?|sprays?|pumps?|capfuls?|teaspoons?|tsp|tablespoons?|tbsp|scoops?|sachets?';
const NOT_BEFORE = '(?<![\\p{L}\\p{N}.,])';
const NOT_AFTER = '(?![\\p{L}\\p{N}])';

const AMOUNT_WITH_UNIT = new RegExp(
  `${NOT_BEFORE}(?:${NUMBER}|${PLACEHOLDER}|(?:${NUMBER_WORDS}))[\\s-]*(${UNITS})${NOT_AFTER}`,
  'giu',
);
const PERCENT = new RegExp(`${NOT_BEFORE}${NUMBER}\\s*(%|percent${NOT_AFTER})`, 'giu');
const FREQUENCY_WITH_QUANTITY = new RegExp(
  `${NOT_BEFORE}(?:take|apply|use|swallow)\\s+(?:${NUMBER}|${PLACEHOLDER}|(?:${NUMBER_WORDS}))${NOT_AFTER}` +
    `[^.!?]{0,40}?` +
    `(?:(?:once|twice|thrice|(?:\\d+|${NUMBER_WORDS})\\s+times)\\s+(?:(?:a|per|each|every)\\s+)?(?:day|daily|week|weekly)` +
    `|every\\s+(?:\\d+|${NUMBER_WORDS})\\s+(?:hours?|days?))${NOT_AFTER}`,
  'giu',
);

/** Find dose-like amounts in a piece of text. The text is normalised first. */
export function findDoseLikeNumbers(text: string): DoseMatch[] {
  const normalised = normaliseText(text);
  const matches: DoseMatch[] = [];
  const push = (kind: DoseKind, hit: RegExpExecArray, unit?: string): void => {
    matches.push({
      kind,
      match: hit[0],
      index: hit.index,
      ...(unit === undefined ? {} : { unit: unit.toLowerCase() }),
      snippet: makeSnippet(normalised, hit.index, hit[0].length),
    });
  };
  for (const hit of normalised.matchAll(AMOUNT_WITH_UNIT)) push('amount', hit, hit[1]);
  for (const hit of normalised.matchAll(PERCENT)) push('amount', hit, '%');
  for (const hit of normalised.matchAll(FREQUENCY_WITH_QUANTITY)) push('frequency', hit);
  return matches.sort((a, b) => a.index - b.index);
}
