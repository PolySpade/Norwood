/**
 * The reviewed baseline of existing database hits.
 *
 * The database may contain banned or rule-breaking words in its own prose.
 * Hits listed in scripts/copy-lint/baseline.json (exact path + phrase, each
 * with a reason) are downgraded from errors to warnings, so the owner keeps
 * seeing them without the build failing. Anything not listed fails the build.
 *
 * Only database hits of the `banned-phrase` and `section-wording` rules can
 * be baselined. UI strings can never be baselined: fix the string.
 */

import fs from 'node:fs';

import { z } from 'zod';

import { normalisePhrase } from './text';
import type { BaselineEntry, Finding } from './types';

export const DEFAULT_BASELINE_PATH = 'scripts/copy-lint/baseline.json';

const baselineSchema = z.object({
  entries: z.array(
    z.object({
      path: z.string().min(1),
      phrase: z.string().min(1),
      rule: z.string().optional(),
      reason: z.string().trim().min(1),
    }),
  ),
});

/** Read the baseline file. A missing file is an empty baseline; a malformed one throws. */
export function loadBaseline(filePath: string): BaselineEntry[] {
  if (!fs.existsSync(filePath)) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`Copy lint: ${filePath} is not valid JSON (${detail}).`);
  }
  const result = baselineSchema.safeParse(parsed);
  if (!result.success) {
    throw new Error(
      `Copy lint: ${filePath} must be { "entries": [{ "path", "phrase", "reason" }] } and every entry needs a reason.`,
    );
  }
  return result.data.entries.map((entry) => ({
    path: entry.path,
    phrase: entry.phrase,
    reason: entry.reason,
    ...(entry.rule === undefined ? {} : { rule: entry.rule }),
  }));
}

function canBeBaselined(finding: Finding): boolean {
  return (
    finding.source === 'database' &&
    finding.severity === 'error' &&
    (finding.rule === 'banned-phrase' || finding.rule === 'section-wording')
  );
}

export interface BaselineOutcome {
  findings: Finding[];
  /** Entries that matched no hit: the text was fixed or moved, so the entry should be removed. */
  stale: BaselineEntry[];
}

/** Downgrade database hits that exactly match a baseline entry (same path, same phrase). */
export function applyBaseline(findings: readonly Finding[], baseline: readonly BaselineEntry[]): BaselineOutcome {
  const used = new Set<BaselineEntry>();
  const out = findings.map((finding): Finding => {
    if (!canBeBaselined(finding)) return finding;
    const entry = baseline.find(
      (candidate) => candidate.path === finding.path && normalisePhrase(candidate.phrase) === finding.phrase,
    );
    if (entry === undefined) return finding;
    used.add(entry);
    return { ...finding, severity: 'warning', baselined: true, baselineReason: entry.reason };
  });
  return { findings: out, stale: baseline.filter((entry) => !used.has(entry)) };
}
