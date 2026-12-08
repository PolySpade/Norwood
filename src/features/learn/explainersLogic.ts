/**
 * Content-gated Learn explainers logic (master prompt section 2 & 7.1).
 *
 * TODO(content): No `explainers` array exists in `data/evidence-database.json` yet
 * (e.g. "four mechanisms", "is it working?" expectations, shedding vs breakage).
 * Missing explainers stay hidden by default until curated database entries arrive
 * and any review flags are cleared.
 *
 * Strictly never reads, quotes, or surfaces `community_guides` or `community_insights`.
 */
import {
  getContent,
  isEntryHidden,
  isFieldHidden,
  type ContentDocument,
  type FlagOverride,
  type Grade,
} from '@/content';

const VALID_GRADES = new Set<Grade>(['A', 'B', 'C', 'D', 'W']);

export interface VisibleExplainer {
  id: string;
  title: string;
  summary: string | null;
  mechanisms: string[];
  limitations: string | null;
  cautions: string | null;
  grade: Grade | null;
  sources: string[];
  hasPendingFieldReview: boolean;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readOptionalString(
  entry: Record<string, unknown>,
  keys: readonly string[]
): { value: string | null; blockedByFlag: boolean } {
  for (const key of keys) {
    const raw = entry[key];
    if (typeof raw === 'string' && raw.trim().length > 0) {
      if (isFieldHidden(entry, key)) {
        return { value: null, blockedByFlag: true };
      }
      return { value: raw.trim(), blockedByFlag: false };
    }
  }
  return { value: null, blockedByFlag: false };
}

function readOptionalStringArray(
  entry: Record<string, unknown>,
  key: string
): { values: string[]; blockedByFlag: boolean } {
  const raw = entry[key];
  if (!Array.isArray(raw)) {
    return { values: [], blockedByFlag: false };
  }
  if (isFieldHidden(entry, key)) {
    return { values: [], blockedByFlag: true };
  }
  const values = raw
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map((item) => item.trim());
  return { values, blockedByFlag: false };
}

function readOptionalGrade(entry: Record<string, unknown>): Grade | null {
  const raw = entry.grade;
  if (typeof raw !== 'string' || !VALID_GRADES.has(raw as Grade)) {
    return null;
  }
  if (isFieldHidden(entry, 'grade')) {
    return null;
  }
  return raw as Grade;
}

/**
 * Returns visible explainer items from `doc.explainers` (if present in a future
 * content update), strictly filtering out any entry that fails `!isEntryHidden(entry)`.
 *
 * Returns `[]` on the bundled `data/evidence-database.json`.
 */
export function listVisibleExplainers(
  doc: ContentDocument = getContent(),
  _flagOverrides?: Readonly<Record<string, FlagOverride>>
): VisibleExplainer[] {
  const rawExplainers = (doc as Record<string, unknown>).explainers;
  if (!Array.isArray(rawExplainers)) {
    return [];
  }

  const results: VisibleExplainer[] = [];

  rawExplainers.forEach((entry, index) => {
    if (!isPlainRecord(entry)) return;
    if (isEntryHidden(entry)) return;

    const rawTitle =
      typeof entry.title === 'string' && entry.title.trim().length > 0
        ? entry.title.trim()
        : typeof entry.name === 'string' && entry.name.trim().length > 0
          ? entry.name.trim()
          : null;
    if (!rawTitle) return;

    const id =
      typeof entry.id === 'string' && entry.id.trim().length > 0
        ? entry.id.trim()
        : `explainer-${index}`;

    const summaryResult = readOptionalString(entry, [
      'summary',
      'body',
      'explanation',
      'what_studies_found',
    ]);
    const limitationsResult = readOptionalString(entry, ['limitations']);
    const cautionsResult = readOptionalString(entry, ['cautions']);
    const mechanismsResult = readOptionalStringArray(entry, 'mechanisms');
    const sourcesResult = readOptionalStringArray(entry, 'sources');
    const grade = readOptionalGrade(entry);

    const anyFieldFlagged = Object.keys(entry).some((key) => isFieldHidden(entry, key));

    results.push({
      id,
      title: rawTitle,
      summary: summaryResult.value,
      mechanisms: mechanismsResult.values,
      limitations: limitationsResult.value,
      cautions: cautionsResult.value,
      grade,
      sources: sourcesResult.values,
      hasPendingFieldReview:
        anyFieldFlagged ||
        summaryResult.blockedByFlag ||
        limitationsResult.blockedByFlag ||
        cautionsResult.blockedByFlag ||
        mechanismsResult.blockedByFlag ||
        sourcesResult.blockedByFlag,
    });
  });

  return results;
}
