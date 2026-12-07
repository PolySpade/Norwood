/**
 * The copy lint itself: pure functions over UI strings and the database,
 * plus `runCopyLint`, which reads the repo and applies the baseline.
 */

import path from 'node:path';

import { DEFAULT_BASELINE_PATH, applyBaseline, loadBaseline } from './baseline';
import {
  DEFAULT_DATABASE_PATH,
  collectDatabaseStrings,
  loadDatabase,
  readBannedCopy,
  readReviewFlags,
} from './database';
import { findDoseLikeNumbers } from './dose';
import { FIELD_CLASSIFICATION, isLintedKind, type FieldRule } from './field-classification';
import { SECTION_WORDING_RULES, uiSectionsForKey, type SectionWordingRule } from './section-rules';
import { findPhraseMatches, type PhraseMatch } from './text';
import type { BaselineEntry, Finding, FindingSource, LintResult } from './types';
import { DEFAULT_I18N_DIR, isDisclaimerKey, loadUiStrings, type UiString } from './ui-strings';
import { findUrls } from './urls';

/** One finding per phrase per string: the first occurrence is enough to act on. */
function firstPerPhrase(matches: readonly PhraseMatch[]): PhraseMatch[] {
  const seen = new Set<string>();
  return matches.filter((match) => {
    if (seen.has(match.phrase)) return false;
    seen.add(match.phrase);
    return true;
  });
}

interface Location {
  source: FindingSource;
  file: string;
  path: string;
  flagged: boolean;
  flagReason?: string;
}

function locate(location: Location): Pick<Finding, 'source' | 'file' | 'path' | 'flagged' | 'flagReason' | 'baselined'> {
  return {
    source: location.source,
    file: location.file,
    path: location.path,
    flagged: location.flagged,
    ...(location.flagReason === undefined ? {} : { flagReason: location.flagReason }),
    baselined: false,
  };
}

function bannedFindings(text: string, bannedPhrases: readonly string[], location: Location): Finding[] {
  return firstPerPhrase(findPhraseMatches(text, bannedPhrases)).map((match) => ({
    ...locate(location),
    rule: 'banned-phrase',
    phrase: match.phrase,
    match: match.match,
    snippet: match.snippet,
    severity: 'error',
    message: `Banned phrase "${match.phrase}" (banned_copy).`,
  }));
}

function wordingFindings(text: string, rules: readonly SectionWordingRule[], location: Location): Finding[] {
  return rules.flatMap((rule) =>
    firstPerPhrase(findPhraseMatches(text, rule.terms)).map(
      (match): Finding => ({
        ...locate(location),
        rule: 'section-wording',
        phrase: match.phrase,
        match: match.match,
        snippet: match.snippet,
        severity: 'error',
        message: `"${match.phrase}" breaks ${rule.source}: ${rule.summary}`,
      }),
    ),
  );
}

export interface UiLintContext {
  bannedPhrases: readonly string[];
  wordingRules?: readonly SectionWordingRule[];
}

/**
 * Lint UI strings: banned phrases (except under `disclaimer.`), section
 * wording rules, dose-like amounts and URLs.
 */
export function lintUiStrings(strings: readonly UiString[], context: UiLintContext): Finding[] {
  const wordingRules = (context.wordingRules ?? SECTION_WORDING_RULES).filter((rule) => rule.appliesToUi);
  const findings: Finding[] = [];
  for (const entry of strings) {
    const location: Location = { source: 'ui', file: entry.file, path: entry.key, flagged: false };

    if (!isDisclaimerKey(entry.key)) {
      findings.push(...bannedFindings(entry.value, context.bannedPhrases, location));
    }

    const sections = uiSectionsForKey(entry.key);
    findings.push(
      ...wordingFindings(
        entry.value,
        wordingRules.filter((rule) => sections.includes(rule.section)),
        location,
      ),
    );

    for (const dose of findDoseLikeNumbers(entry.value)) {
      findings.push({
        ...locate(location),
        rule: 'dose',
        phrase: dose.match.toLowerCase(),
        match: dose.match,
        snippet: dose.snippet,
        severity: 'error',
        message: `Dose-like ${dose.kind} "${dose.match}". UI strings must not contain doses (decision 9); amounts come only from label_facts and mix in the database.`,
      });
    }

    for (const url of findUrls(entry.value)) {
      const affiliate = url.affiliateParam !== undefined;
      findings.push({
        ...locate(location),
        rule: 'url',
        phrase: affiliate ? `${url.affiliateParam}=` : 'url',
        match: url.url,
        snippet: url.snippet,
        severity: affiliate ? 'error' : 'warning',
        message: affiliate
          ? `URL with an affiliate or campaign parameter ("${url.affiliateParam}="). No shop or affiliate links.`
          : 'URL in a UI string. Source links belong in the database; no brand, shop or affiliate links.',
      });
    }
  }
  return findings;
}

export interface DatabaseLintOptions {
  /** File name used in findings. */
  file?: string;
  /** Override the banned list instead of reading `banned_copy` (tests only). */
  bannedPhrases?: readonly string[];
  classification?: readonly FieldRule[];
  wordingRules?: readonly SectionWordingRule[];
}

export interface DatabaseLintResult {
  findings: Finding[];
  linted: number;
  flagged: number;
  skipped: number;
}

function appRulesOf(db: unknown, section: string): string[] {
  if (typeof db !== 'object' || db === null) return [];
  const sectionValue: unknown = (db as { readonly [key: string]: unknown })[section];
  if (typeof sectionValue !== 'object' || sectionValue === null) return [];
  const rules: unknown = (sectionValue as { readonly [key: string]: unknown })['app_rules'];
  return Array.isArray(rules) ? rules.filter((rule): rule is string => typeof rule === 'string') : [];
}

function driftFindings(db: unknown, file: string, rules: readonly SectionWordingRule[]): Finding[] {
  const findings: Finding[] = [];
  for (const rule of rules) {
    const drift = rule.drift;
    if (drift === undefined) continue;
    const stillThere = appRulesOf(db, drift.appRulesOf).some((text) =>
      drift.mustMention.every((term) => text.toLowerCase().includes(term.toLowerCase())),
    );
    if (stillThere) continue;
    findings.push({
      source: 'database',
      file,
      path: `${drift.appRulesOf}.app_rules`,
      rule: 'rule-drift',
      phrase: rule.id,
      match: '',
      snippet: rule.summary,
      severity: 'error',
      message: `No entry of ${drift.appRulesOf}.app_rules mentions ${drift.mustMention.join(', ')} any more. The rule text changed: update "${rule.id}" in scripts/copy-lint/section-rules.ts.`,
      flagged: false,
      baselined: false,
    });
  }
  return findings;
}

/**
 * Lint the user-facing fields of the database (before the baseline is
 * applied). Flagged entries are linted too: they ship when their flag clears.
 */
export function lintDatabase(db: unknown, options: DatabaseLintOptions = {}): DatabaseLintResult {
  const file = options.file ?? DEFAULT_DATABASE_PATH;
  const bannedPhrases = options.bannedPhrases ?? readBannedCopy(db);
  const allWordingRules = options.wordingRules ?? SECTION_WORDING_RULES;
  const wordingRules = allWordingRules.filter((rule) => rule.appliesToDatabase);
  const strings = collectDatabaseStrings(db, readReviewFlags(db), options.classification ?? FIELD_CLASSIFICATION);

  const findings: Finding[] = driftFindings(db, file, allWordingRules);
  let linted = 0;
  let flagged = 0;
  let skipped = 0;

  for (const entry of strings) {
    const location: Location = {
      source: 'database',
      file,
      path: entry.path,
      flagged: entry.flagged,
      ...(entry.flagReason === undefined ? {} : { flagReason: entry.flagReason }),
    };
    if (entry.rule === undefined) {
      findings.push({
        ...locate(location),
        rule: 'unclassified-field',
        phrase: 'unclassified',
        match: '',
        snippet: entry.value.length > 80 ? `${entry.value.slice(0, 80)}...` : entry.value,
        severity: 'error',
        message:
          'This string field has no entry in scripts/copy-lint/field-classification.ts. Classify it as user, mixed, internal or structural.',
      });
      continue;
    }
    if (!isLintedKind(entry.rule.kind)) {
      skipped += 1;
      continue;
    }
    linted += 1;
    if (entry.flagged) flagged += 1;
    findings.push(...bannedFindings(entry.value, bannedPhrases, location));
    findings.push(
      ...wordingFindings(
        entry.value,
        wordingRules.filter((rule) => rule.section === entry.section),
        location,
      ),
    );
  }
  return { findings, linted, flagged, skipped };
}

export interface CopyLintOptions {
  /** Repo root. Paths below are relative to it. */
  rootDir: string;
  databasePath?: string;
  i18nDir?: string;
  baselinePath?: string;
  /** Use these baseline entries instead of reading the baseline file. */
  baseline?: readonly BaselineEntry[];
}

/** Run the whole lint over a repo checkout. */
export function runCopyLint(options: CopyLintOptions): LintResult {
  const databasePath = options.databasePath ?? DEFAULT_DATABASE_PATH;
  const i18nDir = options.i18nDir ?? DEFAULT_I18N_DIR;
  const baselinePath = options.baselinePath ?? DEFAULT_BASELINE_PATH;
  const notices: string[] = [];

  const db = loadDatabase(path.resolve(options.rootDir, databasePath));
  const bannedPhrases = readBannedCopy(db);
  notices.push(`Banned list: ${bannedPhrases.length} phrases read from ${databasePath} (banned_copy).`);

  // UI strings
  const ui = loadUiStrings(options.rootDir, i18nDir);
  if (!ui.directoryExists) {
    notices.push(`UI strings: ${i18nDir}/ does not exist yet - 0 files linted.`);
  } else if (ui.files.length === 0) {
    notices.push(`UI strings: no *.json files in ${i18nDir}/ - 0 files linted.`);
  }
  const uiFindings: Finding[] = ui.errors.map((error) => ({
    source: 'ui',
    file: error.file,
    path: '',
    rule: 'invalid-json',
    phrase: 'invalid-json',
    match: '',
    snippet: error.message,
    severity: 'error',
    message: 'This file is not valid JSON, so its strings could not be linted.',
    flagged: false,
    baselined: false,
  }));
  uiFindings.push(...lintUiStrings(ui.strings, { bannedPhrases }));

  // Database copy
  const database = lintDatabase(db, { file: databasePath, bannedPhrases });
  const baseline = options.baseline ?? loadBaseline(path.resolve(options.rootDir, baselinePath));
  const outcome = applyBaseline(database.findings, baseline);
  const staleFindings: Finding[] = outcome.stale.map((entry) => ({
    source: 'database',
    file: baselinePath,
    path: entry.path,
    rule: 'stale-baseline',
    phrase: entry.phrase,
    match: '',
    snippet: entry.reason,
    severity: 'warning',
    message: 'This baseline entry no longer matches any hit. Remove it from the baseline.',
    flagged: false,
    baselined: false,
  }));

  const findings = [...uiFindings, ...outcome.findings, ...staleFindings];
  const errors = findings.filter((finding) => finding.severity === 'error').length;
  return {
    ok: errors === 0,
    summary: {
      uiFiles: ui.files.length,
      uiStrings: ui.strings.length,
      databaseStringsLinted: database.linted,
      databaseStringsFlagged: database.flagged,
      databaseStringsSkipped: database.skipped,
      errors,
      warnings: findings.length - errors,
      baselined: findings.filter((finding) => finding.baselined).length,
    },
    findings,
    notices,
  };
}
