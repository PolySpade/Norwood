/**
 * String infrastructure. Every user-facing string lives in `./<language>.json`
 * and is read through `t()`.
 *
 * Rules for the JSON files (enforced by the copy lint in CI):
 * - Notices saying the app is not a medical device / not medical advice live
 *   under the top-level `disclaimer.` key. Only there may the otherwise banned
 *   wording appear.
 * - No health claims, tips, routine steps, statistics or doses: that content
 *   comes from the evidence database, never from these files.
 *
 * REVIEW: all strings in en.json are drafts written during the build
 * (docs/decisions.md, item 8) and need owner and lawyer review before launch,
 * `disclaimer.*` in particular.
 *
 * Bundled languages: `en` and `fil` (both statically imported into `resources`).
 */
import { getLocales } from 'expo-localization';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from './en.json';
import fil from './fil.json';

export const resources = {
  en: { translation: en },
  fil: { translation: fil },
} as const;

export type AppLanguage = keyof typeof resources;

export const fallbackLanguage: AppLanguage = 'en';

export const supportedLanguages = Object.keys(resources) as AppLanguage[];

/** First device language we have strings for (`fil`/`tl` -> `fil`, `en` -> `en`), else English. */
export function resolveLanguage(deviceLanguages: readonly (string | null)[]): AppLanguage {
  for (const raw of deviceLanguages) {
    if (!raw) continue;
    const prefix = raw.trim().toLowerCase().split(/[-_]/)[0];
    if (prefix === 'fil' || prefix === 'tl') return 'fil';
    if (prefix === 'en') return 'en';
  }
  return fallbackLanguage;
}

/** Apply `'system'` or an explicit language preference to the active i18next instance. */
export function applyLanguagePreference(pref: 'system' | AppLanguage): AppLanguage {
  const target: AppLanguage =
    pref === 'system'
      ? resolveLanguage(getLocales().map((l) => l.languageCode))
      : pref;
  if (i18n.language !== target) {
    void i18n.changeLanguage(target);
  }
  return target;
}

if (!i18n.isInitialized) {
  // Resources are bundled, so initialisation is synchronous: strings are
  // ready before the first render and no loading state is needed.
  void i18n.use(initReactI18next).init({
    resources,
    lng: resolveLanguage(getLocales().map((locale) => locale.languageCode)),
    fallbackLng: fallbackLanguage,
    defaultNS: 'translation',
    initAsync: false,
    interpolation: { escapeValue: false },
    returnNull: false,
  });
}

export default i18n;
