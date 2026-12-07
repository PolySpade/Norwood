/**
 * Review flags (spec section 2, decisions 1, 2 and 14).
 *
 * Content that has not been reviewed carries a flag in the database. Flagged
 * content is built but hidden until the owner clears the flag remotely.
 *
 * How flags appear in the database:
 * - Boolean property on the object it concerns, e.g. `needs_source: true`.
 *   A bare `needs_*` name covers the whole entry (scope "entry").
 *   A prefixed name such as `cautions_needs_clinical_review` covers only the
 *   sibling field named by the prefix, here `cautions` (scope "field").
 * - Prose marker (decision 14): a flag name written inside a string value,
 *   e.g. `mix.dilution_basis`. It covers the field holding that string
 *   (scope "field").
 *
 * Nothing here is tied to today's flagged entries. The scanner walks the whole
 * document, so flags added by a content update are picked up automatically.
 *
 * Default is hidden. Only an explicit `'cleared'` override shows flagged content.
 *
 * How the UI should use this:
 * - Lists of entries: `visible(list)`.
 * - One entry or container: `isEntryHidden(entry)`.
 * - One field: `isFieldHidden(entry, 'cautions')`. Also true when the whole
 *   entry is hidden.
 * - Mix card (spec 5.3): `isFieldHidden(mix, 'dilution_basis')` is the "not yet
 *   cleared" signal that keeps the "check with a pharmacist or dermatologist"
 *   line on screen.
 * - Stress tools (decision 1): do NOT filter them with `visible()`. The tool
 *   stays usable; use `stressToolView(tool)` or `isToolEvidenceHidden(tool)`.
 * - Shampoo profiles (decision 2): `resolveShampooProfile(id)`.
 *
 * Pass objects obtained from `getContent()`. A copy of an entry cannot be
 * matched to a remote override, so a copy that carries a flag is always hidden.
 *
 * Hiding is not inherited: `isEntryHidden(child)` does not look at the child's
 * parents. Check a flagged container before rendering what is inside it.
 */
import { createStore } from 'zustand/vanilla';

import { getContent } from './loader';
import type { Grade, ShampooProfile, StressTool } from './schema';

export type ReviewFlagScope = 'entry' | 'field';

export interface ReviewFlagHit {
  /** Stable key used for remote overrides. See `scanReviewFlags`. */
  key: string;
  /**
   * JSON path. For a boolean flag: the object carrying it. For a prose marker:
   * the string containing it.
   */
  path: string;
  /** `id` of the nearest enclosing array entry that has one. */
  entryId?: string;
  /** Flag name, normally one of `REVIEW_FLAGS`. */
  flag: string;
  scope: ReviewFlagScope;
  /** For scope "field": the field of the flagged object that is covered. */
  field?: string;
  /** How the flag is written in the database. */
  source: 'boolean' | 'prose';
}

export type FlagOverride = 'cleared' | 'hidden';
export type FlagStatus = 'cleared' | 'hidden';

type JsonRecord = Record<string, unknown>;

type Segment =
  | { kind: 'key'; name: string }
  | { kind: 'index'; index: number; element: unknown };

interface InternalHit {
  hit: ReviewFlagHit;
  target: object | undefined;
}

interface ScanResult {
  hits: InternalHit[];
  byTarget: WeakMap<object, ReviewFlagHit[]>;
  known: WeakSet<object>;
}

// ------------------------------------------------------------ scanning

/** Matches the five known flags and same-shaped future ones. */
const FLAG_NAME = /^(?:[a-z][a-z0-9]*_)*needs_(?:source|(?:[a-z0-9]+_)*review)$/;
const PROSE_TOKEN = /[a-z][a-z0-9_]*/g;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readLegend(doc: unknown): ReadonlySet<string> {
  const names = new Set<string>();
  if (isRecord(doc) && isRecord(doc.meta) && Array.isArray(doc.meta.review_flags)) {
    for (const name of doc.meta.review_flags) {
      if (typeof name === 'string') names.add(name);
    }
  }
  return names;
}

function isFlagName(name: string, legend: ReadonlySet<string>): boolean {
  return legend.has(name) || FLAG_NAME.test(name);
}

/** `cautions_needs_clinical_review` -> `cautions`; `needs_source` -> undefined. */
function fieldPrefix(flag: string): string | undefined {
  const i = flag.indexOf('_needs_');
  return i > 0 ? flag.slice(0, i) : undefined;
}

function idOf(value: unknown): string | undefined {
  return isRecord(value) && typeof value.id === 'string' && value.id !== '' ? value.id : undefined;
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (isRecord(value)) {
    return `{${Object.keys(value)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

/** FNV-1a, 32 bit, as 8 hex characters. */
function contentHash(value: unknown): string {
  const text = canonical(value);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function jsonPath(segments: readonly Segment[]): string {
  let out = '';
  for (const s of segments) {
    if (s.kind === 'index') out += `[${s.index}]`;
    else out += out === '' ? s.name : `.${s.name}`;
  }
  return out;
}

/** Like `jsonPath`, but array positions become `[id]` or `[#contentHash]`. */
function stablePath(segments: readonly Segment[]): string {
  let out = '';
  for (const s of segments) {
    if (s.kind === 'index') out += `[${idOf(s.element) ?? `#${contentHash(s.element)}`}]`;
    else out += out === '' ? s.name : `.${s.name}`;
  }
  return out;
}

function describe(segments: readonly Segment[], flag: string): { key: string; entryId?: string } {
  for (let i = segments.length - 1; i >= 0; i--) {
    const s = segments[i]!;
    if (s.kind !== 'index') continue;
    const id = idOf(s.element);
    if (id === undefined) continue;
    const section = stablePath(segments.slice(0, i));
    const sub = stablePath(segments.slice(i + 1));
    return { key: [section, id, sub, flag].filter((p) => p !== '').join(':'), entryId: id };
  }
  return { key: `${stablePath(segments)}:${flag}` };
}

function scan(doc: unknown, legend: ReadonlySet<string> = readLegend(doc)): ScanResult {
  const result: ScanResult = { hits: [], byTarget: new WeakMap(), known: new WeakSet() };

  const push = (hit: ReviewFlagHit, target: object | undefined): void => {
    result.hits.push({ hit, target });
    if (!target) return;
    const list = result.byTarget.get(target);
    if (list) list.push(hit);
    else result.byTarget.set(target, [hit]);
  };

  const walk = (
    value: unknown,
    segments: readonly Segment[],
    owner: { record: JsonRecord; depth: number } | undefined,
  ): void => {
    if (typeof value === 'string') {
      const seen = new Set<string>();
      for (const token of value.match(PROSE_TOKEN) ?? []) {
        if (seen.has(token) || !isFlagName(token, legend)) continue;
        seen.add(token);
        const fieldSegment = owner ? segments[owner.depth] : undefined;
        push(
          {
            ...describe(segments, token),
            path: jsonPath(segments),
            flag: token,
            scope: 'field',
            field: fieldSegment?.kind === 'key' ? fieldSegment.name : undefined,
            source: 'prose',
          },
          owner?.record,
        );
      }
      return;
    }
    if (Array.isArray(value)) {
      value.forEach((element: unknown, index) => {
        walk(element, [...segments, { kind: 'index', index, element }], owner);
      });
      return;
    }
    if (!isRecord(value)) return;
    result.known.add(value);
    const isMeta = segments.length === 1 && segments[0]!.kind === 'key' && segments[0]!.name === 'meta';
    for (const [name, child] of Object.entries(value)) {
      // The legend lists the flag names; it is not itself flagged content.
      if (isMeta && name === 'review_flags') continue;
      if (isFlagName(name, legend)) {
        // Anything other than an explicit "off" counts as on (fail closed).
        if (child === false || child === null || child === undefined) continue;
        const field = fieldPrefix(name);
        push(
          {
            ...describe(segments, name),
            path: jsonPath(segments),
            flag: name,
            scope: field === undefined ? 'entry' : 'field',
            field,
            source: 'boolean',
          },
          value,
        );
        continue;
      }
      walk(child, [...segments, { kind: 'key', name }], { record: value, depth: segments.length });
    }
  };

  walk(doc, [], undefined);
  return result;
}

/**
 * Find every active review flag in a content document.
 *
 * Each hit has a stable `key` for remote overrides:
 * - `section:id:flag` when the flag sits on (or under) an array entry with an
 *   `id`, e.g. `shampoo_guide.profiles:oily_flat:needs_source`. If the flag is
 *   below the entry, the sub-path is included:
 *   `care_routines.routines:rosemary_coconut_scalp:mix.dilution_basis:needs_clinical_review`.
 * - `path:flag` otherwise, e.g. `massage.do_not_massage:needs_clinical_review`.
 *   Array positions without an `id` are written as `[#hash]`, a hash of the
 *   element's content, so reordering does not move an override onto a
 *   different element, and editing the element resets it to hidden.
 *
 * The `meta.review_flags` legend is not counted.
 */
export function scanReviewFlags(doc: unknown): ReviewFlagHit[] {
  return scan(doc).hits.map((h) => h.hit);
}

// ------------------------------------------------------ remote overrides

interface ReviewFlagState {
  overrides: Readonly<Record<string, FlagOverride>>;
}

/**
 * In-memory store of remote overrides. Subscribe with
 * `reviewFlagStore.subscribe(listener)`, or in React with
 * `useStore(reviewFlagStore, (s) => s.overrides)` from `zustand`.
 */
export const reviewFlagStore = createStore<ReviewFlagState>(() => ({ overrides: {} }));

/**
 * Replace the remote override map (`{ [key]: 'cleared' | 'hidden' }`).
 * The seam for remote control: the future backend client calls this with what
 * it fetched. Entries whose value is not exactly `'cleared'` or `'hidden'` are
 * dropped, so the flag stays hidden. A non-object input clears all overrides.
 */
export function setRemoteFlagOverrides(input: unknown): { applied: string[]; ignored: string[] } {
  const overrides: Record<string, FlagOverride> = {};
  const ignored: string[] = [];
  if (isRecord(input)) {
    for (const [key, value] of Object.entries(input)) {
      if (value === 'cleared' || value === 'hidden') overrides[key] = value;
      else ignored.push(key);
    }
  }
  reviewFlagStore.setState({ overrides });
  return { applied: Object.keys(overrides), ignored };
}

export function getRemoteFlagOverrides(): Readonly<Record<string, FlagOverride>> {
  return reviewFlagStore.getState().overrides;
}

function isCleared(key: string): boolean {
  const overrides = reviewFlagStore.getState().overrides;
  return Object.prototype.hasOwnProperty.call(overrides, key) && overrides[key] === 'cleared';
}

// ------------------------------------------------------------- queries

const scanCache = new WeakMap<object, ScanResult>();

function currentScan(): ScanResult {
  const doc = getContent();
  let cached = scanCache.get(doc);
  if (!cached) {
    cached = scan(doc);
    scanCache.set(doc, cached);
  }
  return cached;
}

/** Hits whose flagged object is `entry`. */
function hitsFor(entry: object): { hits: readonly ReviewFlagHit[]; overridable: boolean } {
  const current = currentScan();
  if (current.known.has(entry)) return { hits: current.byTarget.get(entry) ?? [], overridable: true };
  // Not an object from the current document (a copy, or stale content). Look at
  // it directly; with no trustworthy key, any flag found keeps it hidden.
  const own = scan(entry, readLegend(getContent()));
  return { hits: own.byTarget.get(entry) ?? [], overridable: false };
}

function blocks(hit: ReviewFlagHit, overridable: boolean): boolean {
  return !(overridable && isCleared(hit.key));
}

/** Every active flag in the current content with its current status. */
export function listReviewFlags(): (ReviewFlagHit & { status: FlagStatus })[] {
  return currentScan().hits.map(({ hit }) => ({
    ...hit,
    status: isCleared(hit.key) ? 'cleared' : 'hidden',
  }));
}

/**
 * True when `entry` carries an entry-scoped review flag that has not been
 * cleared. `null`/`undefined` count as hidden.
 */
export function isEntryHidden(entry: object | null | undefined): boolean {
  if (!entry) return true;
  const { hits, overridable } = hitsFor(entry);
  return hits.some((h) => h.scope === 'entry' && blocks(h, overridable));
}

/**
 * True when `fieldName` of `entry` must not be shown: the whole entry is
 * hidden, or the field is covered by an uncleared field-scoped flag
 * (`cautions_needs_clinical_review`, `stop_and_see_doctor_needs_review`, or a
 * prose marker inside that field).
 */
export function isFieldHidden(entry: object | null | undefined, fieldName: string): boolean {
  if (!entry) return true;
  const { hits, overridable } = hitsFor(entry);
  return hits.some(
    (h) => (h.scope === 'entry' || h.field === fieldName) && blocks(h, overridable),
  );
}

/** Keep only the entries that are not hidden by an entry-scoped flag. */
export function visible<T extends object>(list: readonly T[]): T[] {
  return list.filter((item) => !isEntryHidden(item));
}

// ------------------------------------------- decision 1: stress tools

/**
 * Decision 1: a flagged stress tool (timer, check-in form) stays usable; only
 * its evidence and descriptive text is hidden until the flag is cleared.
 * True when that text must be hidden. Use this instead of `isEntryHidden` /
 * `visible` for `stress_and_recovery_tools`.
 */
export function isToolEvidenceHidden(tool: StressTool | null | undefined): boolean {
  return isEntryHidden(tool);
}

export interface StressToolView {
  id: string;
  /** Shown always, so the tool can be listed and opened. */
  name: string;
  hairClaimAllowed: boolean;
  evidenceHidden: boolean;
  /** `null` while the tool's review flag is not cleared. */
  evidence: {
    grade: Grade;
    in_app: string;
    rationale?: string;
    sources: string[];
  } | null;
}

/** A stress tool split into its always-usable part and its gated text. */
export function stressToolView(tool: StressTool): StressToolView {
  const evidenceHidden = isToolEvidenceHidden(tool);
  return {
    id: tool.id,
    name: tool.name,
    hairClaimAllowed: tool.hair_claim_allowed,
    evidenceHidden,
    evidence: evidenceHidden
      ? null
      : {
          grade: tool.grade,
          in_app: tool.in_app,
          rationale: tool.rationale,
          sources: tool.sources ?? [],
        },
  };
}

// --------------------------------------- decision 2: shampoo profiles

export const FALLBACK_SHAMPOO_PROFILE_ID = 'balanced';

export interface ResolvedShampooProfile {
  requestedId: string;
  /** `null` only if the fallback profile itself is missing or hidden. */
  profile: ShampooProfile | null;
  /** True when `profile` is not the requested one. The UI then shows its "more guidance coming" note. */
  fellBack: boolean;
}

/**
 * Decision 2: a user matched to a hidden (or unknown) shampoo profile is shown
 * the `balanced` profile instead, marked with `fellBack: true`.
 */
export function resolveShampooProfile(id: string): ResolvedShampooProfile {
  const profiles = getContent().shampoo_guide.profiles;
  const requested = profiles.find((p) => p.id === id);
  if (requested && !isEntryHidden(requested)) {
    return { requestedId: id, profile: requested, fellBack: false };
  }
  const fallback = profiles.find((p) => p.id === FALLBACK_SHAMPOO_PROFILE_ID);
  return {
    requestedId: id,
    profile: fallback && !isEntryHidden(fallback) ? fallback : null,
    fellBack: true,
  };
}
