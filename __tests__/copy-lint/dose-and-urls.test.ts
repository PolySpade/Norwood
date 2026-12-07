import { findDoseLikeNumbers, findUrls, lintUiStrings } from '../../scripts/copy-lint/index';

import { uiStrings } from '../../scripts/copy-lint/test-fixtures';

const doses = (text: string): string[] => findDoseLikeNumbers(text).map((match) => match.match);

describe('findDoseLikeNumbers', () => {
  it.each([
    ['Take 5 mg', '5 mg'],
    ['500mcg', '500mcg'],
    ['2.5 g of powder', '2.5 g'],
    ['Apply 1 mL to the area', '1 mL'],
    ['1 ml', '1 ml'],
    ['1000 IU', '1000 IU'],
    ['1-2 drops', '1-2 drops'],
    ['2 tablets', '2 tablets'],
    ['two capsules', 'two capsules'],
    ['Use the 5% one', '5%'],
    ['about 2 % strength', '2 %'],
    ['half teaspoon', 'half teaspoon'],
    ['{{amount}} mg', '{{amount}} mg'],
  ])('flags the amount in %j', (text, expected) => {
    const found = findDoseLikeNumbers(text);
    expect(found.map((match) => match.match)).toEqual([expected]);
    expect(found[0]?.kind).toBe('amount');
  });

  it('reports the unit', () => {
    expect(findDoseLikeNumbers('5 MG')[0]?.unit).toBe('mg');
    expect(findDoseLikeNumbers('5%')[0]?.unit).toBe('%');
  });

  it('flags an instruction that carries a quantity and a frequency', () => {
    const found = findDoseLikeNumbers('Take 2 twice daily with food');
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ kind: 'frequency', match: 'Take 2 twice daily' });
    expect(findDoseLikeNumbers('Apply one every 12 hours')[0]?.kind).toBe('frequency');
  });

  it('does not flag schedules, durations, counts or plain numbers', () => {
    expect(doses('Twice daily')).toEqual([]);
    expect(doses('Once a day, at a time you pick')).toEqual([]);
    expect(doses('3 times a week')).toEqual([]);
    expect(doses('Leave on for 10 minutes')).toEqual([]);
    expect(doses('Week 3 of 8')).toEqual([]);
    expect(doses('4 months')).toEqual([]);
    expect(doses('18 and over')).toEqual([]);
    expect(doses('Sessions this week: {{count}}')).toEqual([]);
    expect(doses('5 goals, 2 gates')).toEqual([]);
    expect(doses('Version 1.2.3')).toEqual([]);
  });

  it('does not flag a percentage placeholder (adherence, progress)', () => {
    expect(doses('{{percent}}% of sessions done')).toEqual([]);
  });
});

describe('doses in UI strings', () => {
  it('is an error', () => {
    const findings = lintUiStrings(uiStrings({ 'treatment.helper': 'Apply 1 mL twice a day' }), { bannedPhrases: [] });
    expect(findings.every((f) => f.rule === 'dose' && f.severity === 'error' && f.path === 'treatment.helper')).toBe(true);
    expect(findings.map((f) => f.match)).toEqual(['Apply 1 mL twice a day', '1 mL']);
  });

  it('applies under the disclaimer prefix too', () => {
    const findings = lintUiStrings(uiStrings({ 'disclaimer.x': 'Not advice to take 5 mg' }), { bannedPhrases: [] });
    expect(findings.map((f) => f.rule)).toEqual(['dose']);
  });
});

describe('URLs in UI strings', () => {
  const lint = (value: string) => lintUiStrings(uiStrings({ 'learn.link': value }), { bannedPhrases: [] });

  it('warns on any http(s) URL', () => {
    const findings = lint('Read more at https://example.org/page.');
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ rule: 'url', severity: 'warning' });
  });

  it.each([
    ['https://example.org/item?ref=abc', 'ref'],
    ['https://example.org/item?x=1&utm_source=app', 'utm_source'],
    ['http://example.org/?affiliate_id=9', 'affiliate_id'],
    ['https://example.org/?aff=9', 'aff'],
  ])('errors on affiliate-style parameters in %s', (url, param) => {
    expect(findUrls(url)[0]?.affiliateParam).toBe(param);
    expect(lint(`Buy here: ${url}`)[0]).toMatchObject({ rule: 'url', severity: 'error', phrase: `${param}=` });
  });

  it('does not mistake ordinary parameters for affiliate ones', () => {
    expect(findUrls('https://example.org/?preference=1&staff=2')[0]?.affiliateParam).toBeUndefined();
  });

  it('finds nothing in plain text', () => {
    expect(findUrls('No links here.')).toEqual([]);
  });
});
