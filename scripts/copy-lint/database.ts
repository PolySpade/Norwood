/**
 * Reading the evidence database for the copy lint: the banned list, the
 * review flags, the allowed claims, and every string field with its
 * classification and review-flag state.
 */

import fs from 'node:fs';
import path from 'node:path';

import { z } from 'zod';

import {
  FIELD_CLASSIFICATION,
  PROSE_REVIEW_MARKERS,
  classifyField,
  formatPath,
  matchesPattern,
  type FieldRule,
  type PathToken,
} from './field-classification';

export const DEFAULT_DATABASE_PATH = 'data/evidence-database.json';

const stringList = z.array(z.string().trim().min(1)).min(1);
const bannedCopySchema = z.object({ banned_copy: stringList });
const reviewFlagsSchema = z.object({ meta: z.object({ review_flags: stringList }) });

type JsonObject = { readonly [key: string]: unknown };

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Read and parse a database file. Throws with a clear message if it is missing or invalid. */
export function loadDatabase(filePath: string): unknown {
  let raw: string;
  try {
    raw = fs.readFileSync(filePath, 'utf8');
  } catch {
    throw new Error(`Copy lint: cannot read the evidence database at ${filePath}.`);
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed;
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`Copy lint: ${filePath} is not valid JSON (${detail}).`);
  }
}

/**
 * The banned phrases, read from the database's `banned_copy`. The list is
 * never hard-coded. A missing or empty list throws: silently linting against
 * nothing would make the check meaningless.
 */
export function readBannedCopy(db: unknown): string[] {
  const parsed = bannedCopySchema.safeParse(db);
  if (!parsed.success) {
    throw new Error('Copy lint: the database has no usable `banned_copy` list (expected a non-empty array of strings).');
  }
  return parsed.data.banned_copy;
}

/** The review flag names, read from `meta.review_flags`. */
export function readReviewFlags(db: unknown): string[] {
  const parsed = reviewFlagsSchema.safeParse(db);
  if (!parsed.success) {
    throw new Error('Copy lint: the database has no usable `meta.review_flags` list.');
  }
  return parsed.data.meta.review_flags;
}

export const CLAIM_SECTIONS = ['massage', 'care_routines', 'shampoo_guide', 'nutrition'] as const;
export type ClaimSection = (typeof CLAIM_SECTIONS)[number];

/**
 * The `allowed_claims` of a section.
 *
 * NOT enforced by the lint: whether free text stays within a set of allowed
 * claims is a judgement about meaning, which string matching cannot make.
 * This helper exists so later phases can render claims from this list (and
 * test that claim components only ever show one of these strings) instead of
 * writing claims by hand.
 *
 * Pass the parsed database, or omit it to read data/evidence-database.json
 * from the current working directory.
 */
export function getAllowedClaims(section: ClaimSection, db?: unknown): string[] {
  const source = db ?? loadDatabase(path.resolve(process.cwd(), DEFAULT_DATABASE_PATH));
  const sectionValue = isObject(source) ? source[section] : undefined;
  const claims = isObject(sectionValue) ? sectionValue['allowed_claims'] : undefined;
  const parsed = z.array(z.string()).safeParse(claims);
  if (!parsed.success) {
    throw new Error(`Copy lint: the database has no \`${section}.allowed_claims\` list.`);
  }
  return parsed.data;
}

export interface DatabaseString {
  /** JSON path, e.g. `nutrition.supplements[5].cautions`. */
  path: string;
  tokens: readonly PathToken[];
  /** Top-level key, e.g. `nutrition`. */
  section: string;
  value: string;
  /** The matching classification rule, or undefined when the field is unclassified. */
  rule: FieldRule | undefined;
  /** True when the string is hidden behind a review flag. */
  flagged: boolean;
  flagReason?: string;
}

interface FlagState {
  flagged: boolean;
  reason?: string;
}

/**
 * Work out which keys of an object are hidden by a review flag set on it.
 *
 * - `needs_source: true` (and the like) hides the whole entry.
 * - A flag named after a sibling field hides only that field:
 *   `cautions_needs_clinical_review` hides `cautions`,
 *   `stop_and_see_doctor_needs_review` hides `stop_and_see_doctor`.
 * - A prose review marker (decision 14) that still names a flag hides the
 *   whole object it sits in.
 */
function flagsForObject(
  value: JsonObject,
  tokens: readonly PathToken[],
  reviewFlags: readonly string[],
): { whole?: string; fields: Map<string, string> } {
  const fields = new Map<string, string>();
  let whole: string | undefined;
  for (const flag of reviewFlags) {
    if (value[flag] !== true) continue;
    const sibling = Object.keys(value).find((key) => key !== flag && flag.startsWith(`${key}_`));
    if (sibling === undefined) whole ??= flag;
    else fields.set(sibling, flag);
  }
  for (const [key, child] of Object.entries(value)) {
    if (typeof child !== 'string') continue;
    const childTokens = [...tokens, key];
    if (!PROSE_REVIEW_MARKERS.some((pattern) => matchesPattern(pattern, childTokens))) continue;
    const named = reviewFlags.find((flag) => child.includes(flag));
    if (named !== undefined) whole ??= `${named} (prose marker in ${key})`;
  }
  return whole === undefined ? { fields } : { whole, fields };
}

/** Every string in the database, with its classification and review-flag state. */
export function collectDatabaseStrings(
  db: unknown,
  reviewFlags: readonly string[],
  rules: readonly FieldRule[] = FIELD_CLASSIFICATION,
): DatabaseString[] {
  const out: DatabaseString[] = [];

  const visit = (value: unknown, tokens: readonly PathToken[], state: FlagState): void => {
    if (typeof value === 'string') {
      const first = tokens[0];
      out.push({
        path: formatPath(tokens),
        tokens,
        section: typeof first === 'string' ? first : '',
        value,
        rule: classifyField(tokens, rules),
        flagged: state.flagged,
        ...(state.reason === undefined ? {} : { flagReason: state.reason }),
      });
      return;
    }
    if (Array.isArray(value)) {
      value.forEach((item: unknown, index) => visit(item, [...tokens, index], state));
      return;
    }
    if (!isObject(value)) return;
    const flags = flagsForObject(value, tokens, reviewFlags);
    const objectState: FlagState =
      !state.flagged && flags.whole !== undefined ? { flagged: true, reason: flags.whole } : state;
    for (const [key, child] of Object.entries(value)) {
      const fieldFlag = flags.fields.get(key);
      const childState: FlagState =
        !objectState.flagged && fieldFlag !== undefined ? { flagged: true, reason: fieldFlag } : objectState;
      visit(child, [...tokens, key], childState);
    }
  };

  visit(db, [], { flagged: false });
  return out;
}
