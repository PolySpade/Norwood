import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  CLAIM_SECTIONS,
  DEFAULT_BASELINE_PATH,
  DEFAULT_DATABASE_PATH,
  FIELD_CLASSIFICATION,
  classifyField,
  collectDatabaseStrings,
  formatJsonReport,
  formatTextReport,
  getAllowedClaims,
  loadBaseline,
  loadDatabase,
  loadUiStrings,
  matchesPattern,
  readBannedCopy,
  readReviewFlags,
  runCopyLint,
} from '../../scripts/copy-lint/index';
import { flaggedDb } from '../../test-utils/flaggedContent';

const ROOT = path.resolve(__dirname, '..', '..');
const realDatabase = (): unknown => loadDatabase(path.join(ROOT, DEFAULT_DATABASE_PATH));

/** A throwaway repo root holding a copy of the real database (optionally edited) and the real baseline. */
function makeTempRoot(edit?: (db: Record<string, unknown>) => void): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'copy-lint-'));
  const db = JSON.parse(fs.readFileSync(path.join(ROOT, DEFAULT_DATABASE_PATH), 'utf8')) as Record<string, unknown>;
  edit?.(db);
  fs.mkdirSync(path.join(root, 'data'), { recursive: true });
  fs.writeFileSync(path.join(root, DEFAULT_DATABASE_PATH), JSON.stringify(db));
  fs.mkdirSync(path.dirname(path.join(root, DEFAULT_BASELINE_PATH)), { recursive: true });
  fs.copyFileSync(path.join(ROOT, DEFAULT_BASELINE_PATH), path.join(root, DEFAULT_BASELINE_PATH));
  return root;
}

const tempRoots: string[] = [];
function tempRoot(edit?: (db: Record<string, unknown>) => void): string {
  const root = makeTempRoot(edit);
  tempRoots.push(root);
  return root;
}
afterAll(() => {
  for (const root of tempRoots) fs.rmSync(root, { recursive: true, force: true });
});

describe('the real repo', () => {
  it('has zero non-baselined errors in the database and the UI strings', () => {
    const result = runCopyLint({ rootDir: ROOT });
    expect(result.findings.filter((f) => f.severity === 'error')).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('every baseline entry still matches a real hit and has a reason', () => {
    const result = runCopyLint({ rootDir: ROOT });
    const baseline = loadBaseline(path.join(ROOT, DEFAULT_BASELINE_PATH));
    expect(result.findings.filter((f) => f.rule === 'stale-baseline')).toEqual([]);
    expect(result.summary.baselined).toBe(baseline.length);
    for (const entry of baseline) expect(entry.reason.length).toBeGreaterThan(20);
  });

  it('fails without the baseline, so the baseline is what is holding those hits', () => {
    const result = runCopyLint({ rootDir: ROOT, baseline: [] });
    const baseline = loadBaseline(path.join(ROOT, DEFAULT_BASELINE_PATH));
    const errors = result.findings.filter((f) => f.severity === 'error' && f.source === 'database');
    expect(errors.map((f) => `${f.path}:${f.phrase}`).sort()).toEqual(
      baseline.map((entry) => `${entry.path}:${entry.phrase}`).sort(),
    );
  });

  it('reads a non-empty banned list from the real database', () => {
    expect(readBannedCopy(realDatabase()).length).toBeGreaterThan(0);
  });

  it('classifies every string field, and has no classification rule that matches nothing', () => {
    const db = realDatabase();
    const strings = collectDatabaseStrings(db, readReviewFlags(db));
    expect(strings.filter((s) => s.rule === undefined).map((s) => s.path)).toEqual([]);
    const dead = FIELD_CLASSIFICATION.filter(
      (rule) => rule.anticipated !== true && !strings.some((s) => s.rule === rule),
    ).map((rule) => rule.pattern);
    expect(dead).toEqual([]);
  });

  it('keeps team-only fields out of the lint and user-facing fields in it', () => {
    const kind = (...tokens: (string | number)[]) => classifyField(tokens)?.kind;
    expect(kind('banned_copy', 0)).toBe('internal');
    expect(kind('meta', 'rules_for_app_copy', 1)).toBe('internal');
    expect(kind('community_guides', 0, 'framework', 'pillars', 0, 'guide_recommends')).toBe('internal');
    expect(kind('community_insights', 'observations', 0, 'signal')).toBe('internal');
    expect(kind('hair_profile', 'quick_picks', 0, 'note')).toBe('internal');
    expect(kind('massage', 'studies', 1, 'study_forces')).toBe('internal');
    expect(kind('interventions', 0, 'app_note')).toBe('internal');
    expect(kind('interventions', 0, 'sources', 0)).toBe('structural');
    expect(kind('meta', 'grade_scale', 'A')).toBe('user');
    expect(kind('interventions', 0, 'what_studies_found')).toBe('user');
    expect(kind('treatment_presets', 'presets', 0, 'label_facts', 0)).toBe('user');
    expect(kind('nutrition', 'supplements', 0, 'cautions')).toBe('user');
    expect(kind('some_future_section', 'rules', 'min_gap_days')).toBe('internal');
    expect(kind('some_future_section', 'text')).toBeUndefined();
  });

  it('marks content behind review flags, including field-scoped flags and prose markers', () => {
    const db = flaggedDb();
    const strings = collectDatabaseStrings(db, readReviewFlags(db));
    const flagged = (pattern: string) =>
      strings.filter((s) => matchesPattern(pattern, s.tokens)).map((s) => s.flagged);
    expect(flagged('massage.do_not_massage.draft_list[]')).toEqual([true, true, true, true]);
    expect(flagged('nutrition.local_examples.protein[]').every(Boolean)).toBe(true);
    expect(flagged('care_routines.routines[].mix.dilution')).toEqual([true]);
    expect(flagged('care_routines.patch_test.flow')).toEqual([true]);
    expect(flagged('massage.honest_summary')).toEqual([false]);
    // cautions_needs_clinical_review hides the cautions field only
    const sawPalmetto = strings.filter((s) => s.path.startsWith('nutrition.supplements[2].'));
    expect(sawPalmetto.filter((s) => s.flagged).map((s) => s.path)).toEqual(['nutrition.supplements[2].cautions']);
  });

  it('getAllowedClaims returns each section list as written in the database', () => {
    const db = realDatabase() as Record<string, { allowed_claims: string[] }>;
    for (const section of CLAIM_SECTIONS) {
      const claims = getAllowedClaims(section, db);
      expect(claims.length).toBeGreaterThan(0);
      expect(claims).toEqual(db[section]?.allowed_claims);
    }
    expect(() => getAllowedClaims('massage', {})).toThrow(/allowed_claims/);
  });
});

describe('a repo checkout', () => {
  it('handles a missing i18n directory with a "0 files" notice, not a crash', () => {
    const root = tempRoot();
    expect(loadUiStrings(root)).toEqual({ directoryExists: false, files: [], strings: [], errors: [] });
    const result = runCopyLint({ rootDir: root });
    expect(result.ok).toBe(true);
    expect(result.summary.uiFiles).toBe(0);
    expect(result.notices.join('\n')).toMatch(/src\/i18n\/ does not exist yet - 0 files linted/);
    expect(formatTextReport(result)).toMatch(/0 files linted/);
  });

  it('handles an empty i18n directory', () => {
    const root = tempRoot();
    fs.mkdirSync(path.join(root, 'src', 'i18n'), { recursive: true });
    const result = runCopyLint({ rootDir: root });
    expect(result.ok).toBe(true);
    expect(result.notices.join('\n')).toMatch(/no \*\.json files/);
  });

  it('fails on a new database violation that is not in the baseline', () => {
    const root = tempRoot((db) => {
      const types = db['hair_loss_types'] as { summary: string }[];
      const first = types[0];
      if (first === undefined) throw new Error('fixture: no hair_loss_types');
      first.summary = `${first.summary} Guaranteed.`;
    });
    const result = runCopyLint({ rootDir: root });
    const errors = result.findings.filter((f) => f.severity === 'error');
    expect(result.ok).toBe(false);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({
      source: 'database',
      file: 'data/evidence-database.json',
      path: 'hair_loss_types[0].summary',
      rule: 'banned-phrase',
      phrase: 'guaranteed',
    });
    expect(formatTextReport(result)).toMatch(/^FAIL: 1 errors/m);
  });

  it('lints every string in every i18n file, and exempts only disclaimer.* from the banned list', () => {
    const root = tempRoot();
    const dir = path.join(root, 'src', 'i18n');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(
      path.join(dir, 'en.json'),
      JSON.stringify({
        disclaimer: { body: 'This app does not diagnose.' },
        home: { title: 'Welcome', lines: ['Fine', 'Clinically proven'] },
      }),
    );
    fs.writeFileSync(path.join(dir, 'fil.json'), JSON.stringify({ home: { title: 'A cure' } }));
    fs.writeFileSync(path.join(dir, 'broken.json'), '{ not json');
    fs.writeFileSync(path.join(dir, 'notes.txt'), 'cure');
    const result = runCopyLint({ rootDir: root });
    expect(result.summary.uiFiles).toBe(3);
    expect(result.summary.uiStrings).toBe(5);
    const errors = result.findings.filter((f) => f.severity === 'error').map((f) => [f.file, f.path, f.rule, f.phrase]);
    expect(errors).toEqual([
      ['src/i18n/broken.json', '', 'invalid-json', 'invalid-json'],
      ['src/i18n/en.json', 'home.lines[1]', 'banned-phrase', 'clinically proven'],
      ['src/i18n/fil.json', 'home.title', 'banned-phrase', 'cure'],
    ]);
  });

  it('produces machine-readable output', () => {
    const parsed = JSON.parse(formatJsonReport(runCopyLint({ rootDir: tempRoot() }))) as {
      ok: boolean;
      findings: unknown[];
      summary: { errors: number };
    };
    expect(parsed.ok).toBe(true);
    expect(parsed.summary.errors).toBe(0);
    expect(Array.isArray(parsed.findings)).toBe(true);
  });
});
