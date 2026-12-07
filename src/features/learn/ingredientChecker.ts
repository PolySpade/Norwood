/**
 * Shampoo ingredient checker (master prompt 7.2, decision 6, section 12 tests).
 *
 * Pure, normalized, case-insensitive, punctuation-ignoring string matching
 * against:
 * 1. `shampoo_guide.profiles` -> `sensitive.ingredients_to_check`
 * 2. `shampoo_guide.profiles` -> `dandruff_flaky.look_for` anti-dandruff actives
 *
 * Rules:
 * - Output wording is strictly neutral ("Contains N ingredients some sensitive
 *   scalps react to"), NEVER "bad", "unsafe", "dangerous", or "toxic".
 * - No scoring, barcode scanning, brands, or product database.
 */
import { getContent, type ContentDocument } from '@/content';

export interface IngredientTerm {
  id: string;
  label: string;
  /** Aliases matched after normalization (lowercase, punctuation stripped). */
  aliases: readonly string[];
  category: 'sensitive_check' | 'anti_dandruff_active';
}

/**
 * Terms derived directly from `shampoo_guide.profiles` (`sensitive.ingredients_to_check`
 * and `dandruff_flaky.look_for`) in `data/evidence-database.json`.
 * TODO(content): migrate this matchable alias list into `data/evidence-database.json`
 * once owner review (decision 6) clears it.
 */
export const CHECKER_TERMS: readonly IngredientTerm[] = [
  // From `sensitive.ingredients_to_check`
  {
    id: 'fragrance',
    label: 'Fragrance / parfum',
    aliases: ['fragrance', 'parfum', 'aroma', 'perfume'],
    category: 'sensitive_check',
  },
  {
    id: 'cocamidopropyl_betaine',
    label: 'Cocamidopropyl betaine',
    aliases: ['cocamidopropyl betaine', 'cocamidopropylbetaine'],
    category: 'sensitive_check',
  },
  {
    id: 'methylisothiazolinone',
    label: 'Methylisothiazolinone',
    aliases: ['methylisothiazolinone'],
    category: 'sensitive_check',
  },
  {
    id: 'methylchloroisothiazolinone',
    label: 'Methylchloroisothiazolinone',
    aliases: ['methylchloroisothiazolinone'],
    category: 'sensitive_check',
  },
  {
    id: 'dmdm_hydantoin',
    label: 'DMDM hydantoin',
    aliases: ['dmdm hydantoin'],
    category: 'sensitive_check',
  },
  {
    id: 'quaternium_15',
    label: 'Quaternium-15',
    aliases: ['quaternium 15', 'quaternium15'],
    category: 'sensitive_check',
  },
  {
    id: 'imidazolidinyl_urea',
    label: 'Imidazolidinyl urea',
    aliases: ['imidazolidinyl urea'],
    category: 'sensitive_check',
  },
  {
    id: 'propylene_glycol',
    label: 'Propylene glycol',
    aliases: ['propylene glycol'],
    category: 'sensitive_check',
  },
  {
    id: 'sodium_lauryl_sulfate',
    label: 'Sodium lauryl sulfate',
    aliases: ['sodium lauryl sulfate', 'sodium lauryl sulphate'],
    category: 'sensitive_check',
  },
  // From `dandruff_flaky.look_for` anti-dandruff actives
  {
    id: 'ketoconazole',
    label: 'Ketoconazole',
    aliases: ['ketoconazole'],
    category: 'anti_dandruff_active',
  },
  {
    id: 'zinc_pyrithione',
    label: 'Zinc pyrithione',
    aliases: ['zinc pyrithione', 'pyrithione zinc'],
    category: 'anti_dandruff_active',
  },
  {
    id: 'selenium_sulfide',
    label: 'Selenium sulfide',
    aliases: ['selenium sulfide', 'selenium sulphide'],
    category: 'anti_dandruff_active',
  },
];

/**
 * Normalize an ingredient string: lowercase, replace punctuation/hyphens/slashes
 * with spaces, collapse whitespace.
 */
export function normalizeIngredientText(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function containsWholePhrase(normalizedHaystack: string, normalizedNeedle: string): boolean {
  if (!normalizedNeedle) return false;
  const pattern = new RegExp(`(?:^| )${escapeRegex(normalizedNeedle)}(?: |$)`);
  return pattern.test(normalizedHaystack);
}

export interface IngredientCheckResult {
  /** Matched ingredients from `ingredients_to_check`. */
  sensitiveMatches: IngredientTerm[];
  /** Matched anti-dandruff actives. */
  antiDandruffMatches: IngredientTerm[];
  /** True when the input was non-empty after trimming. */
  hasInput: boolean;
}

export function checkIngredients(
  ingredientListText: string,
  _doc: ContentDocument = getContent()
): IngredientCheckResult {
  const normalized = normalizeIngredientText(ingredientListText);
  if (!normalized) {
    return { sensitiveMatches: [], antiDandruffMatches: [], hasInput: false };
  }

  const sensitiveMatches: IngredientTerm[] = [];
  const antiDandruffMatches: IngredientTerm[] = [];

  for (const term of CHECKER_TERMS) {
    const matched = term.aliases.some((alias) =>
      containsWholePhrase(normalized, normalizeIngredientText(alias))
    );
    if (!matched) continue;
    if (term.category === 'sensitive_check') {
      sensitiveMatches.push(term);
    } else {
      antiDandruffMatches.push(term);
    }
  }

  return { sensitiveMatches, antiDandruffMatches, hasInput: true };
}
