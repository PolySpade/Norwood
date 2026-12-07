/**
 * URL detection for UI strings ("No brands, rankings, shop or affiliate links").
 *
 * Kept deliberately simple:
 * - any http(s) URL in a UI string is a warning (source links belong in the
 *   database, next to the claim they support);
 * - a URL carrying an affiliate- or campaign-style query parameter
 *   (`ref=`, `ref_=`, `aff...=`, `utm_...=`) is an error.
 *
 * There is no shop-domain list: it would be incomplete by construction.
 */

import { makeSnippet, normaliseText } from './text';

export interface UrlMatch {
  url: string;
  index: number;
  /** The offending parameter name when the URL looks like an affiliate link. */
  affiliateParam?: string;
  snippet: string;
}

const URL_PATTERN = /https?:\/\/[^\s"'<>)\]]+/giu;
const AFFILIATE_PARAM = /[?&#;]((?:ref_?|aff[a-z0-9_-]*|utm_[a-z0-9_]+))=/iu;

export function findUrls(text: string): UrlMatch[] {
  const normalised = normaliseText(text);
  const matches: UrlMatch[] = [];
  for (const hit of normalised.matchAll(URL_PATTERN)) {
    const url = hit[0];
    const param = AFFILIATE_PARAM.exec(url);
    matches.push({
      url,
      index: hit.index,
      ...(param?.[1] === undefined ? {} : { affiliateParam: param[1].toLowerCase() }),
      snippet: makeSnippet(normalised, hit.index, url.length),
    });
  }
  return matches;
}
