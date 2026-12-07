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
 * Adding Filipino later: create `fil.json` with the same keys, import it
 * below and add it to `resources`. Nothing else changes.
 */
import { getLocales } from 'expo-localization';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from './en.json';

export const resources = {
  en: { translation: en },
} as const;

export type AppLanguage = keyof typeof resources;

export const fallbackLanguage: AppLanguage = 'en';

export const supportedLanguages = Object.keys(resources) as AppLanguage[];

/** First device language we have strings for, else English. */
export function resolveLanguage(deviceLanguages: readonly (string | null)[]): AppLanguage {
  const match = deviceLanguages.find(
    (code): code is AppLanguage => code !== null && code in resources
  );
  return match ?? fallbackLanguage;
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
