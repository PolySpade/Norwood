import en from '@/i18n/en.json';
import fil from '@/i18n/fil.json';
import i18n, {
  applyLanguagePreference,
  resolveLanguage,
  supportedLanguages,
} from '@/i18n';

function flattenEntries(node: unknown, prefix = ''): [string, string][] {
  if (typeof node === 'string') return [[prefix, node]];
  return Object.entries(node as Record<string, unknown>).flatMap(([key, value]) =>
    flattenEntries(value, prefix ? `${prefix}.${key}` : key)
  );
}

function extractPlaceholders(value: string): string[] {
  const matches = value.match(/\{\{[^}]+\}\}/g) ?? [];
  return [...new Set(matches)].sort();
}

describe('Filipino (fil) i18n translations and language resolution', () => {
  const enEntries = flattenEntries(en);
  const filEntries = flattenEntries(fil);
  const enMap = new Map(enEntries);
  const filMap = new Map(filEntries);

  afterEach(() => {
    applyLanguagePreference('en');
  });

  it('has exact 1:1 flattened key parity between en.json and fil.json', () => {
    const missingInFil = enEntries.map(([k]) => k).filter((k) => !filMap.has(k));
    const extraInFil = filEntries.map(([k]) => k).filter((k) => !enMap.has(k));

    expect(missingInFil).toEqual([]);
    expect(extraInFil).toEqual([]);
    expect(filEntries.length).toBe(enEntries.length);
  });

  it('has non-empty strings for all keys in fil.json', () => {
    const empty = filEntries.filter(([, v]) => v.trim().length === 0).map(([k]) => k);
    expect(empty).toEqual([]);
  });

  it('preserves identical {{...}} placeholder sets across en.json and fil.json', () => {
    const mismatches: { key: string; en: string[]; fil: string[] }[] = [];
    for (const [key, enVal] of enEntries) {
      const filVal = filMap.get(key) ?? '';
      const enPlaceholders = extractPlaceholders(enVal);
      const filPlaceholders = extractPlaceholders(filVal);
      if (JSON.stringify(enPlaceholders) !== JSON.stringify(filPlaceholders)) {
        mismatches.push({ key, en: enPlaceholders, fil: filPlaceholders });
      }
    }
    expect(mismatches).toEqual([]);
  });

  it('keeps [APP_NAME] only in app.name and uses $t(app.name) elsewhere', () => {
    expect(fil.app.name).toBe('[APP_NAME]');
    const literalUses = filEntries
      .filter(([key, val]) => key !== 'app.name' && val.includes('[APP_NAME]'))
      .map(([key]) => key);
    expect(literalUses).toEqual([]);
  });

  it('resolves tl and fil variants to fil, en variants to en, and unknown locales to en', () => {
    expect(supportedLanguages).toEqual(['en', 'fil']);
    expect(resolveLanguage(['tl'])).toBe('fil');
    expect(resolveLanguage(['fil-PH'])).toBe('fil');
    expect(resolveLanguage(['tl-PH'])).toBe('fil');
    expect(resolveLanguage(['fil_PH'])).toBe('fil');
    expect(resolveLanguage([null, 'tl'])).toBe('fil');
    expect(resolveLanguage(['en-PH'])).toBe('en');
    expect(resolveLanguage(['fr'])).toBe('en');
    expect(resolveLanguage([])).toBe('en');
  });

  it('switches active i18n language via applyLanguagePreference', () => {
    expect(applyLanguagePreference('fil')).toBe('fil');
    expect(i18n.language).toBe('fil');
    expect(i18n.t('tabs.today')).toBe(fil.tabs.today);

    expect(applyLanguagePreference('en')).toBe('en');
    expect(i18n.language).toBe('en');
    expect(i18n.t('tabs.today')).toBe(en.tabs.today);
  });
});
