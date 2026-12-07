/**
 * Firebase Remote Content Delivery & Review-Flag Control (master prompt 7.4).
 *
 * Reads public read-only documents from Firestore:
 * - `content/latest`       -> validated via `refreshContentFrom()` (schema + semver >= bundled)
 * - `content/review_flags` -> applied via `setRemoteFlagOverrides()`
 *
 * Always degrades gracefully to bundled `data/evidence-database.json` and
 * default-hidden review flags when offline or unconfigured.
 */
import { doc, getDoc } from 'firebase/firestore';

import {
  refreshContentFrom,
  setRemoteFlagOverrides,
  type ContentOverrideResult,
  type ContentSource,
} from '@/content';

import { getFirebaseDb } from './config';

export interface RemoteContentTransport {
  fetchLatestContentDoc(): Promise<unknown | null>;
  fetchReviewFlagOverrides(): Promise<unknown | null>;
}

/** Production Firestore transport reading `content/latest` and `content/review_flags`. */
export const firestoreContentTransport: RemoteContentTransport = {
  async fetchLatestContentDoc() {
    const db = getFirebaseDb();
    if (!db) return null;
    const snap = await getDoc(doc(db, 'content', 'latest'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return 'document' in data ? data.document : data;
  },

  async fetchReviewFlagOverrides() {
    const db = getFirebaseDb();
    if (!db) return null;
    const snap = await getDoc(doc(db, 'content', 'review_flags'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return 'overrides' in data ? data.overrides : data;
  },
};

export function createFirebaseContentSource(
  transport: RemoteContentTransport = firestoreContentTransport
): ContentSource {
  return {
    name: 'firebase-firestore',
    async fetchLatest() {
      return transport.fetchLatestContentDoc();
    },
  };
}

export interface RemoteSyncSummary {
  content: ContentOverrideResult;
  flagsApplied: string[];
  flagsIgnored: string[];
}

/**
 * Fetch and apply remote content updates and review-flag overrides from Firebase.
 * Safe to call on app launch or manually from Profile.
 */
export async function syncRemoteContentAndFlags(
  transport: RemoteContentTransport = firestoreContentTransport
): Promise<RemoteSyncSummary> {
  const source = createFirebaseContentSource(transport);
  let contentResult: ContentOverrideResult;
  try {
    contentResult = await refreshContentFrom(source);
  } catch (err) {
    contentResult = {
      accepted: false,
      reason: 'nothing_to_apply',
      message: err instanceof Error ? err.message : 'Remote content fetch failed.',
    };
  }

  let flagsApplied: string[] = [];
  let flagsIgnored: string[] = [];
  try {
    const rawOverrides = await transport.fetchReviewFlagOverrides();
    if (rawOverrides !== null && rawOverrides !== undefined) {
      const outcome = setRemoteFlagOverrides(rawOverrides);
      flagsApplied = outcome.applied;
      flagsIgnored = outcome.ignored;
    }
  } catch {
    // Fail closed: leave existing/default hidden flags untouched.
  }

  return {
    content: contentResult,
    flagsApplied,
    flagsIgnored,
  };
}
