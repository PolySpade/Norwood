/**
 * Human-readable and JSON reports.
 */

import { NOT_MECHANICALLY_CHECKED } from './section-rules';
import type { Finding, LintResult } from './types';

interface Group {
  title: string;
  findings: Finding[];
}

function groupFindings(findings: readonly Finding[]): Group[] {
  const ui = findings.filter((finding) => finding.source === 'ui');
  const database = findings.filter((finding) => finding.source === 'database' && !finding.flagged);
  const flagged = findings.filter((finding) => finding.source === 'database' && finding.flagged);
  return [
    { title: 'UI strings', findings: ui },
    { title: 'Database copy', findings: database },
    {
      title: 'Database copy - flagged content (hidden behind a review flag; ships when the flag clears)',
      findings: flagged,
    },
  ];
}

function label(finding: Finding): string {
  if (finding.baselined) return 'warning (baselined)';
  return finding.severity;
}

function formatFinding(finding: Finding): string[] {
  const where = finding.path.length > 0 ? `${finding.file} > ${finding.path}` : finding.file;
  const lines = [`  ${label(finding)}  [${finding.rule}]  ${where}`, `      ${finding.message}`];
  if (finding.snippet.length > 0) lines.push(`      text: "${finding.snippet}"`);
  if (finding.flagged && finding.flagReason !== undefined) lines.push(`      review flag: ${finding.flagReason}`);
  if (finding.baselined && finding.baselineReason !== undefined) {
    lines.push(`      baseline reason: ${finding.baselineReason}`);
  }
  return lines;
}

export function formatTextReport(result: LintResult): string {
  const { summary } = result;
  const lines: string[] = ['Copy lint', ''];
  for (const notice of result.notices) lines.push(notice);
  lines.push(
    `UI strings: ${summary.uiStrings} strings in ${summary.uiFiles} files.`,
    `Database copy: ${summary.databaseStringsLinted} user-facing strings linted ` +
      `(${summary.databaseStringsFlagged} behind a review flag), ` +
      `${summary.databaseStringsSkipped} internal or structural strings skipped.`,
    '',
  );

  for (const group of groupFindings(result.findings)) {
    if (group.findings.length === 0) continue;
    const errors = group.findings.filter((finding) => finding.severity === 'error');
    const warnings = group.findings.filter((finding) => finding.severity === 'warning');
    lines.push(`${group.title}: ${errors.length} errors, ${warnings.length} warnings`);
    for (const finding of [...errors, ...warnings]) lines.push(...formatFinding(finding));
    lines.push('');
  }

  lines.push(
    `Not checked by this lint (${NOT_MECHANICALLY_CHECKED.length} rules that need a human or a component test; ` +
      'see scripts/copy-lint/section-rules.ts):',
  );
  for (const rule of NOT_MECHANICALLY_CHECKED) lines.push(`  - ${rule.source}: ${rule.rule}`);
  lines.push('');

  lines.push(
    result.ok
      ? `PASS: 0 errors, ${summary.warnings} warnings (${summary.baselined} baselined).`
      : `FAIL: ${summary.errors} errors, ${summary.warnings} warnings (${summary.baselined} baselined).`,
  );
  return lines.join('\n');
}

export function formatJsonReport(result: LintResult): string {
  return JSON.stringify({ ...result, notCheckedMechanically: NOT_MECHANICALLY_CHECKED }, null, 2);
}
