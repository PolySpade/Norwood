import {
  applyBaseline,
  collectDatabaseStrings,
  lintDatabase,
  lintUiStrings,
  readBannedCopy,
  type BaselineEntry,
  type Finding,
} from '../../scripts/copy-lint/index';
import { FIXTURE_CLASSIFICATION, makeDatabase, uiStrings, type FixtureOptions } from '../../scripts/copy-lint/test-fixtures';

function lint(options: FixtureOptions): Finding[] {
  return lintDatabase(makeDatabase(options), { classification: FIXTURE_CLASSIFICATION }).findings;
}

describe('the banned list comes from the database', () => {
  it('reads banned_copy at runtime', () => {
    expect(readBannedCopy(makeDatabase({ banned: ['pineapple', 'mango'] }))).toEqual(['pineapple', 'mango']);
  });

  it('lints against the list in the database it is given, not a built-in one', () => {
    const articles = [{ id: 'a', title: 'A pineapple and a cure' }];
    expect(lint({ banned: ['pineapple'], articles }).map((f) => f.phrase)).toEqual(['pineapple']);
    expect(lint({ banned: ['cure'], articles }).map((f) => f.phrase)).toEqual(['cure']);
  });

  it('refuses to run against a missing or empty list', () => {
    expect(() => readBannedCopy({})).toThrow(/banned_copy/);
    expect(() => readBannedCopy({ banned_copy: [] })).toThrow(/banned_copy/);
    expect(() => readBannedCopy({ banned_copy: ['ok', 3] })).toThrow(/banned_copy/);
  });
});

describe('which database fields are linted', () => {
  it('lints user-facing fields and reports the JSON path', () => {
    const findings = lint({ articles: [{ id: 'a', title: 'Fine' }, { id: 'b', body: 'It treats everything.' }] });
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({
      source: 'database',
      path: 'articles[1].body',
      rule: 'banned-phrase',
      phrase: 'treats',
      severity: 'error',
      flagged: false,
    });
  });

  it('skips internal and structural fields', () => {
    const result = lintDatabase(
      makeDatabase({ articles: [{ id: 'cure', title: 'Fine', team_note: 'Never say cure or diagnose.' }] }),
      { classification: FIXTURE_CLASSIFICATION },
    );
    expect(result.findings).toEqual([]);
    expect(result.linted).toBe(1);
  });

  it('fails closed on a string field that has no classification', () => {
    const findings = lint({ articles: [{ id: 'a', extra: 'Some new field' }] });
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ rule: 'unclassified-field', path: 'articles[0].extra', severity: 'error' });
  });
});

describe('review flags', () => {
  it('still lints an entry hidden by a flag, and marks it as flagged content', () => {
    const findings = lint({ articles: [{ id: 'a', body: 'A cure.', needs_source: true }] });
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ severity: 'error', flagged: true, flagReason: 'needs_source' });
  });

  it('scopes a field-specific flag to that field', () => {
    const db = makeDatabase({
      articles: [{ id: 'a', title: 'Title', body: 'Body', caveat: 'Caveat', caveat_needs_review: true }],
    });
    const strings = collectDatabaseStrings(db, ['needs_source', 'caveat_needs_review'], FIXTURE_CLASSIFICATION);
    const flagged = strings.filter((s) => s.flagged).map((s) => s.path);
    expect(flagged).toEqual(['articles[0].caveat']);
  });

  it('ignores a flag that is not set to true', () => {
    const findings = lint({ articles: [{ id: 'a', body: 'A cure.', needs_source: false }] });
    expect(findings[0]?.flagged).toBe(false);
  });
});

describe('section wording rules in the database', () => {
  it('fails "avoid" in nutrition copy but not elsewhere', () => {
    const findings = lint({
      nutritionTips: ['Avoid this one', 'Go easy on that one'],
      articles: [{ id: 'a', body: 'Avoid rubbing.' }],
    });
    expect(findings.map((f) => [f.path, f.rule, f.phrase])).toEqual([['nutrition.tips[0]', 'section-wording', 'avoid']]);
  });

  it('fails "dangerous" and "toxic" in shampoo guide copy', () => {
    const findings = lint({ shampooNotes: ['This one is toxic', 'A dangerous one', 'A bad one'] });
    expect(findings.map((f) => [f.path, f.phrase])).toEqual([
      ['shampoo_guide.notes[0]', 'toxic'],
      ['shampoo_guide.notes[1]', 'dangerous'],
    ]);
  });

  it('reports drift when the rule text in the database no longer mentions the encoded terms', () => {
    const findings = lint({ nutritionRules: ['Be kind.'] });
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ rule: 'rule-drift', path: 'nutrition.app_rules', severity: 'error' });
  });
});

describe('baseline', () => {
  const articles = [
    { id: 'a', body: 'A cure that treats.' },
    { id: 'b', body: 'Another cure.' },
  ];
  const run = (baseline: BaselineEntry[]) => applyBaseline(lint({ articles }), baseline);
  const errors = (findings: Finding[]) => findings.filter((f) => f.severity === 'error').map((f) => `${f.path}:${f.phrase}`);

  it('fails every hit when the baseline is empty', () => {
    expect(errors(run([]).findings)).toEqual(['articles[0].body:cure', 'articles[0].body:treats', 'articles[1].body:cure']);
  });

  it('suppresses only the exact path and phrase, as a warning with its reason', () => {
    const outcome = run([{ path: 'articles[0].body', phrase: 'cure', reason: 'Reviewed.' }]);
    expect(errors(outcome.findings)).toEqual(['articles[0].body:treats', 'articles[1].body:cure']);
    const baselined = outcome.findings.filter((f) => f.baselined);
    expect(baselined).toHaveLength(1);
    expect(baselined[0]).toMatchObject({
      path: 'articles[0].body',
      phrase: 'cure',
      severity: 'warning',
      baselineReason: 'Reviewed.',
    });
    expect(outcome.stale).toEqual([]);
  });

  it('does not suppress the same phrase at another path, or another phrase at the same path', () => {
    const outcome = run([
      { path: 'articles[2].body', phrase: 'cure', reason: 'Wrong path.' },
      { path: 'articles[1].body', phrase: 'treats', reason: 'Wrong phrase.' },
      { path: 'articles[1]', phrase: 'cure', reason: 'Parent path.' },
    ]);
    expect(errors(outcome.findings)).toHaveLength(3);
    expect(outcome.stale).toHaveLength(3);
  });

  it('a new violation next to a baselined one still fails', () => {
    const baseline = [{ path: 'articles[0].body', phrase: 'cure', reason: 'Reviewed.' }];
    const before = applyBaseline(lint({ articles: [{ id: 'a', body: 'A cure.' }] }), baseline);
    expect(errors(before.findings)).toEqual([]);
    const after = applyBaseline(lint({ articles: [{ id: 'a', body: 'A cure.', title: 'It treats.' }] }), baseline);
    expect(errors(after.findings)).toEqual(['articles[0].title:treats']);
  });

  it('never suppresses UI strings, unclassified fields or rule drift', () => {
    const ui = lintUiStrings(uiStrings({ 'home.title': 'A cure' }), { bannedPhrases: ['cure'] });
    const db = lint({ articles: [{ id: 'a', extra: 'x' }], nutritionRules: [] });
    const outcome = applyBaseline(
      [...ui, ...db],
      [
        { path: 'home.title', phrase: 'cure', reason: 'No.' },
        { path: 'articles[0].extra', phrase: 'unclassified', reason: 'No.' },
        { path: 'nutrition.app_rules', phrase: 'nutrition-wording', reason: 'No.' },
      ],
    );
    expect(outcome.findings.filter((f) => f.severity === 'error')).toHaveLength(3);
    expect(outcome.findings.some((f) => f.baselined)).toBe(false);
  });
});
