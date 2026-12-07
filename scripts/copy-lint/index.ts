/**
 * Copy lint library. The CLI entry is scripts/copy-lint.ts.
 *
 * Import this file as `scripts/copy-lint/index`, with the `/index`: the bare
 * path `scripts/copy-lint` resolves to the CLI file next to this folder.
 */

export * from './types';
export { buildPhrasePattern, findPhraseMatches, normalisePhrase, normaliseText } from './text';
export type { PhraseMatch, PhraseMatcherOptions } from './text';
export { findDoseLikeNumbers } from './dose';
export type { DoseKind, DoseMatch } from './dose';
export { findUrls } from './urls';
export type { UrlMatch } from './urls';
export {
  FIELD_CLASSIFICATION,
  PROSE_REVIEW_MARKERS,
  classifyField,
  formatPath,
  isLintedKind,
  matchesPattern,
} from './field-classification';
export type { FieldKind, FieldRule, PathToken } from './field-classification';
export {
  CLAIM_SECTIONS,
  DEFAULT_DATABASE_PATH,
  collectDatabaseStrings,
  getAllowedClaims,
  loadDatabase,
  readBannedCopy,
  readReviewFlags,
} from './database';
export type { ClaimSection, DatabaseString } from './database';
export { NOT_MECHANICALLY_CHECKED, SECTION_WORDING_RULES, uiSectionsForKey } from './section-rules';
export type { SectionId, SectionWordingRule, UncheckedRule } from './section-rules';
export { DEFAULT_I18N_DIR, DISCLAIMER_PREFIX, flattenStrings, isDisclaimerKey, loadUiStrings } from './ui-strings';
export type { UiFileError, UiString, UiStringsLoad } from './ui-strings';
export { DEFAULT_BASELINE_PATH, applyBaseline, loadBaseline } from './baseline';
export type { BaselineOutcome } from './baseline';
export { lintDatabase, lintUiStrings, runCopyLint } from './lint';
export type { CopyLintOptions, DatabaseLintOptions, DatabaseLintResult, UiLintContext } from './lint';
export { formatJsonReport, formatTextReport } from './report';
