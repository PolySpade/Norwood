/**
 * Shared types for the copy lint.
 *
 * The lint checks two sources of user-facing text: UI strings (src/i18n/*.json)
 * and the user-facing fields of data/evidence-database.json.
 */

export type FindingSource = 'ui' | 'database';

export type Severity = 'error' | 'warning';

export type RuleId =
  /** A phrase from the database's `banned_copy` list. */
  | 'banned-phrase'
  /** A wording rule derived from a section's `app_rules` (see section-rules.ts). */
  | 'section-wording'
  /** A dose-like amount in a UI string (decision 9). */
  | 'dose'
  /** A URL in a UI string; affiliate-style parameters are errors. */
  | 'url'
  /** A database string field with no entry in field-classification.ts. */
  | 'unclassified-field'
  /** The prose of an `app_rules` entry no longer matches the rule encoded here. */
  | 'rule-drift'
  /** A baseline entry that no longer matches any hit. */
  | 'stale-baseline'
  /** A UI string file that could not be parsed. */
  | 'invalid-json';

export interface Finding {
  source: FindingSource;
  /** Path of the file, relative to the repo root, with forward slashes. */
  file: string;
  /** i18n key (`a.b.c`) or database JSON path (`a.b[1].c`). */
  path: string;
  rule: RuleId;
  /** The list entry or rule term that was hit (lower-cased). Baseline entries match on this. */
  phrase: string;
  /** The text that actually matched, as written. */
  match: string;
  /** A short excerpt of the string around the match. */
  snippet: string;
  severity: Severity;
  message: string;
  /** True when the string sits behind a review flag (hidden until cleared, but still linted). */
  flagged: boolean;
  flagReason?: string;
  /** True when a baseline entry downgraded this hit from error to warning. */
  baselined: boolean;
  baselineReason?: string;
}

export interface BaselineEntry {
  /** Exact database JSON path, e.g. `massage.do_not_massage.draft_list[1]`. */
  path: string;
  /** Exact list entry or rule term, e.g. `diagnose`. */
  phrase: string;
  /** Informational: which rule produced the hit. Not used for matching. */
  rule?: string;
  /** Why this hit is accepted for now. Required, reviewed by the owner. */
  reason: string;
}

export interface LintSummary {
  uiFiles: number;
  uiStrings: number;
  databaseStringsLinted: number;
  databaseStringsFlagged: number;
  databaseStringsSkipped: number;
  errors: number;
  warnings: number;
  baselined: number;
}

export interface LintResult {
  ok: boolean;
  summary: LintSummary;
  findings: Finding[];
  /** Informational lines (for example "0 UI string files"). Never affect the exit code. */
  notices: string[];
}
