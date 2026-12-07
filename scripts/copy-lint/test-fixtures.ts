import type { FieldRule, UiString } from './index';

/** Classification for the small fixture database below. */
export const FIXTURE_CLASSIFICATION: readonly FieldRule[] = [
  { pattern: 'meta.**', kind: 'internal' },
  { pattern: 'banned_copy[]', kind: 'internal' },
  { pattern: '**.app_rules[]', kind: 'internal' },
  { pattern: '**.id', kind: 'structural' },
  { pattern: 'articles[].title', kind: 'user' },
  { pattern: 'articles[].body', kind: 'user' },
  { pattern: 'articles[].caveat', kind: 'user' },
  { pattern: 'articles[].team_note', kind: 'internal' },
  { pattern: 'nutrition.tips[]', kind: 'user' },
  { pattern: 'shampoo_guide.notes[]', kind: 'user' },
];

export interface FixtureArticle {
  id: string;
  title?: string;
  body?: string;
  caveat?: string;
  team_note?: string;
  needs_source?: boolean;
  caveat_needs_review?: boolean;
  extra?: string;
}

export interface FixtureOptions {
  banned?: string[];
  articles?: FixtureArticle[];
  nutritionTips?: string[];
  shampooNotes?: string[];
  nutritionRules?: string[];
  shampooRules?: string[];
}

/** A small database with the same shape of rules and flags as the real one. No health content. */
export function makeDatabase(options: FixtureOptions = {}): unknown {
  return {
    meta: { review_flags: ['needs_source', 'caveat_needs_review'] },
    articles: options.articles ?? [],
    nutrition: {
      app_rules: options.nutritionRules ?? ["Say 'limit', never 'avoid', 'ban' or 'bad food'."],
      tips: options.nutritionTips ?? [],
    },
    shampoo_guide: {
      app_rules: options.shampooRules ?? ['Never framed as dangerous or toxic.'],
      notes: options.shampooNotes ?? [],
    },
    banned_copy: options.banned ?? ['cure', 'treats', 'diagnose', 'regrow your hair'],
  };
}

export function uiStrings(entries: Record<string, string>, file = 'src/i18n/en.json'): UiString[] {
  return Object.entries(entries).map(([key, value]) => ({ file, key, value }));
}
