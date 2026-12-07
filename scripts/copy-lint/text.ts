/**
 * Text normalisation and whole-word phrase matching.
 *
 * Matching rules (decision 10 in docs/decisions.md, plus the choices made here):
 *
 * - Case-insensitive.
 * - Whole words only: a match may not be preceded or followed by a letter or a
 *   digit. "secure" does not match "cure"; "treatment" does not match "treats".
 * - Text is normalised first: smart quotes and typographic hyphens become
 *   ASCII, invisible characters are dropped and runs of whitespace collapse
 *   to one space. So "regrow  your\nhair" matches "regrow your hair".
 * - Words of a multi-word phrase may be separated by spaces or hyphens, so
 *   "doctor-recommended" matches "doctor recommended".
 * - Single-word entries also match their simple inflections: -s, -d, -ed and
 *   -ing (with the usual dropped "e" or doubled final consonant). "cures",
 *   "cured" and "curing" match "cure"; "diagnosed" and "diagnoses" match
 *   "diagnose".
 * - Entries are NOT reduced to a stem. "treats" does not match "treat",
 *   "treated" or "treatment"; "diagnose" does not match "diagnosis" or
 *   "diagnostic"; "guaranteed" does not match "guarantee". If those forms
 *   should be banned, they must be added to the list in the database.
 * - Multi-word phrases match only as written (no inflection, no words in
 *   between). "stop pattern hair loss" does not match "stop hair loss".
 */

export interface PhraseMatch {
  /** The list entry that matched, normalised and lower-cased. */
  phrase: string;
  /** The text that matched, as it appears in the normalised string. */
  match: string;
  index: number;
  snippet: string;
}

const SINGLE_QUOTES = /[‘’‚‛′ʼ`´]/g;
const DOUBLE_QUOTES = /[“”„‟″«»]/g;
const HYPHENS = /[‐‑‒–—―−﹘﹣－]/g;
const INVISIBLE = /[­​‌‍⁠﻿]/g;

/** Normalise quotes, hyphens and whitespace. Does not change case. */
export function normaliseText(input: string): string {
  return input
    .normalize('NFKC')
    .replace(INVISIBLE, '')
    .replace(SINGLE_QUOTES, "'")
    .replace(DOUBLE_QUOTES, '"')
    .replace(HYPHENS, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Normalised, lower-cased form of a list entry. Used as the identity of a phrase. */
export function normalisePhrase(phrase: string): string {
  return normaliseText(phrase).toLowerCase();
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function inflectedWordPattern(word: string): string {
  const alternatives: string[] = [];
  if (word.length > 2 && word.endsWith('e')) {
    // cure -> cures, cured, curing
    alternatives.push(`${escapeRegExp(word)}(?:s|d)?`, `${escapeRegExp(word.slice(0, -1))}ing`);
  } else {
    // avoid -> avoids, avoided, avoiding. A bare "-d" is not added here: "ban" must not match "band".
    alternatives.push(`${escapeRegExp(word)}(?:s|ed|ing)?`);
  }
  if (/[^aeiou][aeiou][bdgklmnprt]$/.test(word)) {
    // ban -> banned, banning
    alternatives.push(`${escapeRegExp(word)}${escapeRegExp(word.slice(-1))}(?:ed|ing)`);
  }
  return `(?:${alternatives.join('|')})`;
}

export interface PhraseMatcherOptions {
  /** Match -s/-d/-ed/-ing forms of single-word entries. Default true. */
  inflect?: boolean;
}

/** Build the whole-word, case-insensitive pattern for one list entry. */
export function buildPhrasePattern(phrase: string, options: PhraseMatcherOptions = {}): RegExp {
  const inflect = options.inflect ?? true;
  const words = normalisePhrase(phrase)
    .split(/[\s-]+/)
    .filter((word) => word.length > 0);
  if (words.length === 0) {
    throw new Error('Copy lint: cannot build a matcher for an empty phrase.');
  }
  const only = words.length === 1 ? words[0] : undefined;
  const body =
    only !== undefined && inflect
      ? inflectedWordPattern(only)
      : words.map(escapeRegExp).join('[\\s-]+');
  return new RegExp(`(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`, 'giu');
}

/** A short excerpt around a match, for reports. */
export function makeSnippet(text: string, index: number, length: number, radius = 40): string {
  const start = Math.max(0, index - radius);
  const end = Math.min(text.length, index + length + radius);
  return `${start > 0 ? '...' : ''}${text.slice(start, end)}${end < text.length ? '...' : ''}`;
}

/** Find every occurrence of every phrase in the text. The text is normalised first. */
export function findPhraseMatches(
  text: string,
  phrases: readonly string[],
  options: PhraseMatcherOptions = {},
): PhraseMatch[] {
  const normalised = normaliseText(text);
  const matches: PhraseMatch[] = [];
  for (const phrase of phrases) {
    const key = normalisePhrase(phrase);
    if (key.length === 0) continue;
    for (const hit of normalised.matchAll(buildPhrasePattern(phrase, options))) {
      matches.push({
        phrase: key,
        match: hit[0],
        index: hit.index,
        snippet: makeSnippet(normalised, hit.index, hit[0].length),
      });
    }
  }
  return matches.sort((a, b) => a.index - b.index);
}
