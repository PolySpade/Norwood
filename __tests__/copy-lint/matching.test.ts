import { findPhraseMatches, lintUiStrings, normaliseText } from '../../scripts/copy-lint/index';

import { uiStrings } from '../../scripts/copy-lint/test-fixtures';

const BANNED = ['cure', 'guaranteed', 'regrow your hair', 'diagnose', 'treats', 'doctor recommended'];

function hits(text: string, phrases: readonly string[] = BANNED): string[] {
  return findPhraseMatches(text, phrases).map((match) => match.phrase);
}

describe('whole-word phrase matching', () => {
  it('does not match a banned word inside a longer word', () => {
    expect(hits('Keep your account secure.')).toEqual([]);
    expect(hits('An accurate record.')).toEqual([]);
    expect(hits('Your treatment reminders.')).toEqual([]);
    expect(hits('Retreats and treatsome are not words we match.')).toEqual([]);
  });

  it('matches the word on its own, in any case, next to punctuation', () => {
    expect(hits('a cure')).toEqual(['cure']);
    expect(hits('Cure.')).toEqual(['cure']);
    expect(hits('CURE!')).toEqual(['cure']);
    expect(hits('(cure)')).toEqual(['cure']);
    expect(hits('It treats the cause.')).toEqual(['treats']);
  });

  it('matches simple inflections of single-word entries', () => {
    expect(hits('cures')).toEqual(['cure']);
    expect(hits('cured')).toEqual(['cure']);
    expect(hits('curing')).toEqual(['cure']);
    expect(hits('Diagnosed by a doctor')).toEqual(['diagnose']);
    expect(hits('diagnoses')).toEqual(['diagnose']);
    expect(hits('diagnosing')).toEqual(['diagnose']);
  });

  it('does not reduce entries to a stem', () => {
    expect(hits('a diagnosis')).toEqual([]);
    expect(hits('treated')).toEqual([]);
    expect(hits('a treat')).toEqual([]);
    expect(hits('curettage')).toEqual([]);
  });

  it('does not treat "-d" as an inflection of words that do not end in "e"', () => {
    expect(hits('a rubber band', ['ban'])).toEqual([]);
    expect(hits('banned', ['ban'])).toEqual(['ban']);
    expect(hits('banning', ['ban'])).toEqual(['ban']);
    expect(hits('avoided', ['avoid'])).toEqual(['avoid']);
  });

  it('matches multi-word phrases across odd spacing, line breaks and hyphens', () => {
    expect(hits('regrow  your hair')).toEqual(['regrow your hair']);
    expect(hits('Regrow\n\tyour hair today')).toEqual(['regrow your hair']);
    expect(hits('Doctor-recommended')).toEqual(['doctor recommended']);
    expect(hits('doctor‑recommended')).toEqual(['doctor recommended']);
  });

  it('matches multi-word phrases only as written', () => {
    expect(hits('regrow all of your hair')).toEqual([]);
    expect(hits('regrow your hairline')).toEqual([]);
  });

  it('reports the entry, the matched text and a snippet', () => {
    const [match] = findPhraseMatches('We never say it is Guaranteed to work.', BANNED);
    expect(match).toMatchObject({ phrase: 'guaranteed', match: 'Guaranteed' });
    expect(match?.snippet).toContain('Guaranteed to work');
  });

  it('treats regex characters in an entry literally', () => {
    expect(hits('a.b', ['a.b'])).toEqual(['a.b']);
    expect(hits('axb', ['a.b'])).toEqual([]);
  });
});

describe('normaliseText', () => {
  it('normalises smart quotes, typographic hyphens and whitespace', () => {
    expect(normaliseText('  “doctor’s” –  note here ')).toBe('"doctor\'s" - note here');
  });

  it('drops invisible characters that could split a word', () => {
    expect(hits('cu­re')).toEqual(['cure']);
    expect(hits('cu​re')).toEqual(['cure']);
  });
});

describe('UI strings and the banned list', () => {
  const lint = (entries: Record<string, string>, banned: readonly string[] = BANNED) =>
    lintUiStrings(uiStrings(entries), { bannedPhrases: banned });

  it('passes clean strings', () => {
    expect(lint({ 'settings.title': 'Keep your account secure', 'today.title': 'Your treatment reminders' })).toEqual([]);
  });

  it('fails a banned phrase with file, key, phrase and snippet', () => {
    const findings = lint({ 'home.title': 'The cure you wanted' });
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({
      source: 'ui',
      file: 'src/i18n/en.json',
      path: 'home.title',
      rule: 'banned-phrase',
      phrase: 'cure',
      severity: 'error',
      baselined: false,
    });
    expect(findings[0]?.snippet).toContain('The cure you wanted');
  });

  it('fails "diagnosed" outside the disclaimer and allows it under disclaimer.', () => {
    expect(lint({ 'screener.card': 'If you were diagnosed with something' }).map((f) => f.phrase)).toEqual(['diagnose']);
    expect(lint({ 'disclaimer.notMedicalAdvice': 'This app does not diagnose anything.' })).toEqual([]);
    expect(lint({ 'disclaimer.long.body': 'You have not been diagnosed by this app.' })).toEqual([]);
  });

  it('only exempts the top-level disclaimer prefix', () => {
    expect(lint({ 'onboarding.disclaimer.body': 'It does not diagnose.' })).toHaveLength(1);
    expect(lint({ disclaimerTitle: 'It does not diagnose.' })).toHaveLength(1);
  });

  it('uses whatever banned list it is given', () => {
    expect(lint({ 'a.b': 'A shiny pineapple' }, ['pineapple']).map((f) => f.phrase)).toEqual(['pineapple']);
    expect(lint({ 'a.b': 'The cure' }, ['pineapple'])).toEqual([]);
  });

  it('reports one finding per phrase per string', () => {
    expect(lint({ 'a.b': 'cure, cure and cured' })).toHaveLength(1);
  });
});

describe('section wording rules in UI strings', () => {
  const lint = (entries: Record<string, string>) => lintUiStrings(uiStrings(entries), { bannedPhrases: [] });

  it('fails "avoid" in nutrition keys only', () => {
    const findings = lint({
      'learn.nutrition.tip': 'Avoid this',
      'learn.food.header': 'Foods we ban',
      'settings.help': 'Avoid closing the app during backup',
    });
    expect(findings.map((f) => [f.path, f.rule, f.phrase])).toEqual([
      ['learn.nutrition.tip', 'section-wording', 'avoid'],
      ['learn.food.header', 'section-wording', 'ban'],
    ]);
  });

  it('fails "bad", "unsafe", "dangerous" and "toxic" in shampoo and ingredient checker keys only', () => {
    const findings = lint({
      'learn.shampoo.checker.result': 'Contains 2 bad ingredients',
      'ingredientChecker.summary': 'This looks unsafe',
      'learn.shampoo.note': 'Toxic and dangerous',
      'errors.network': 'Bad connection',
    });
    expect(findings.map((f) => [f.path, f.phrase])).toEqual([
      ['learn.shampoo.checker.result', 'bad'],
      ['ingredientChecker.summary', 'unsafe'],
      ['learn.shampoo.note', 'toxic'],
      ['learn.shampoo.note', 'dangerous'],
    ]);
  });
});
