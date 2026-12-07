/**
 * Content loader (spec 7.4).
 *
 * The evidence database ships bundled with the app and is validated once, on
 * first use. A newer document fetched later can replace it for the session via
 * `setContentOverride`. This module does no networking and no persistence: a
 * future remote client implements `ContentSource`, and a future cache rehydrates
 * by calling `setContentOverride` with the stored document at startup.
 */
import bundledJson from '../../data/evidence-database.json';

import { contentSchema, type ContentDocument } from './schema';
import { compareVersions } from './version';

/**
 * The seam for remote content. An implementation returns the latest raw
 * document it has (unvalidated), or `null` when it has nothing new.
 */
export interface ContentSource {
  /** Short name for logs, e.g. "backend". */
  readonly name: string;
  fetchLatest(): Promise<unknown | null>;
}

export type ContentOverrideResult =
  | { accepted: true; version: string }
  | {
      accepted: false;
      reason: 'invalid_document' | 'older_than_bundled' | 'nothing_to_apply';
      message: string;
    };

let bundled: ContentDocument | undefined;
let override: ContentDocument | undefined;
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of [...listeners]) listener();
}

/** The bundled document. Validated once; throws if the bundled JSON is invalid. */
export function getBundledContent(): ContentDocument {
  bundled ??= contentSchema.parse(bundledJson);
  return bundled;
}

/** The document the app should render: the accepted override, else the bundled one. */
export function getContent(): ContentDocument {
  return override ?? getBundledContent();
}

/** `meta.version` of the document currently in use. */
export function getContentVersion(): string {
  return getContent().meta.version;
}

export function getBundledContentVersion(): string {
  return getBundledContent().meta.version;
}

/** Where the current document came from. */
export function getContentOrigin(): 'bundled' | 'override' {
  return override ? 'override' : 'bundled';
}

/**
 * Replace the bundled document with `doc` if it validates against the schema
 * and its `meta.version` is >= the bundled version. Anything else is rejected
 * and the current content stays in place.
 */
export function setContentOverride(doc: unknown): ContentOverrideResult {
  const parsed = contentSchema.safeParse(doc);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    const where = first ? `${first.path.join('.')}: ${first.message}` : 'unknown issue';
    return {
      accepted: false,
      reason: 'invalid_document',
      message: `${parsed.error.issues.length} schema issue(s); first at ${where}`,
    };
  }
  const version = parsed.data.meta.version;
  const bundledVersion = getBundledContentVersion();
  const order = compareVersions(version, bundledVersion);
  if (order === null || order < 0) {
    return {
      accepted: false,
      reason: 'older_than_bundled',
      message: `version ${version} is older than bundled ${bundledVersion}`,
    };
  }
  override = parsed.data;
  notify();
  return { accepted: true, version };
}

/** Drop the override and go back to the bundled document. */
export function clearContentOverride(): void {
  if (!override) return;
  override = undefined;
  notify();
}

/** Pull from a `ContentSource` and apply the result through `setContentOverride`. */
export async function refreshContentFrom(source: ContentSource): Promise<ContentOverrideResult> {
  const doc = await source.fetchLatest();
  if (doc === null || doc === undefined) {
    return {
      accepted: false,
      reason: 'nothing_to_apply',
      message: `${source.name} returned no document`,
    };
  }
  return setContentOverride(doc);
}

/** Called whenever the document in use changes. Returns an unsubscribe function. */
export function subscribeContent(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
