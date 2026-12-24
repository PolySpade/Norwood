/**
 * Photo progress protocol & private encrypted storage seam (master prompt 6.1).
 *
 * Rules:
 * - Guided capture for the 5 views in `photo_protocol.views`.
 * - Ghost overlay of the previous session's matching view + lighting check.
 * - Side-by-side and slider comparison between any two dates per view.
 * - Private journal note per session.
 * - NO automated scoring, density estimates, or AI assessment in v1.
 * - Stored locally in app private encrypted storage, excluded from system gallery.
 */
import { getContent, type ContentDocument } from '@/content';
import type { Entitlements } from '@/features/entitlements/entitlements';

export interface PhotoProtocolView {
  id: string;
  index: number;
}

export interface PhotoRecord {
  id: string;
  sessionId: string;
  viewId: string;
  encryptedFilePath: string;
  capturedAt: number;
}

export interface PhotoSessionRecord {
  id: string;
  localDate: string;
  journalNote: string | null;
  createdAt: number;
}

export interface PhotoStorageAdapter {
  /** Save raw capture into private encrypted app storage (never system gallery). */
  saveEncryptedPhoto(sessionId: string, viewId: string, sourceUri: string): Promise<string>;
  /** Read and decrypt a stored private photo as a base64 data URI, or null if unavailable. */
  readDecryptedPhotoDataUri(encryptedFilePath: string): Promise<string | null>;
  /** Delete a single stored encrypted photo file, if supported. */
  deletePhotoFile?(encryptedFilePath: string): Promise<void>;
  /** Delete all stored encrypted photo files (for in-app data deletion). */
  deleteAllPhotos(): Promise<void>;
}

/**
 * Default private-storage path builder for local/test environments.
 * On native builds, wrap with `expo-file-system` + AES-256-GCM encryption + keystore.
 */
export const localPhotoStorageAdapter: PhotoStorageAdapter = {
  async saveEncryptedPhoto(sessionId, viewId, _sourceUri) {
    return `app-private://encrypted-photos/${sessionId}/${viewId}.enc`;
  },
  async readDecryptedPhotoDataUri() {
    return null;
  },
  async deletePhotoFile() {},
  async deleteAllPhotos() {},
};

let activePhotoStorageAdapter: PhotoStorageAdapter = localPhotoStorageAdapter;

export function getPhotoStorageAdapter(): PhotoStorageAdapter {
  return activePhotoStorageAdapter;
}

export function setPhotoStorageAdapter(adapter: PhotoStorageAdapter): void {
  activePhotoStorageAdapter = adapter;
}

export function getPhotoProtocolViews(doc: ContentDocument = getContent()): PhotoProtocolView[] {
  return doc.photo_protocol.views.map((id, index) => ({ id, index }));
}

/**
 * Returns the most recent previous photo for a given `viewId` to use as the
 * semi-transparent ghost overlay during guided capture.
 */
export function findPreviousPhotoForView(
  viewId: string,
  sessions: readonly PhotoSessionRecord[],
  photos: readonly PhotoRecord[],
  excludeSessionId?: string
): PhotoRecord | null {
  const sortedSessions = [...sessions]
    .filter((s) => s.id !== excludeSessionId)
    .sort((a, b) => b.localDate.localeCompare(a.localDate) || b.createdAt - a.createdAt);

  for (const session of sortedSessions) {
    const match = photos.find((p) => p.sessionId === session.id && p.viewId === viewId);
    if (match) return match;
  }
  return null;
}

/**
 * Filters photo sessions by the user's subscription entitlement limit.
 * Free users see the latest N sessions; paid users see unlimited history.
 */
export function visiblePhotoSessions(
  sessions: readonly PhotoSessionRecord[],
  entitlements: Entitlements
): { visible: PhotoSessionRecord[]; hiddenCount: number } {
  const sorted = [...sessions].sort(
    (a, b) => b.localDate.localeCompare(a.localDate) || b.createdAt - a.createdAt
  );
  const limit = entitlements.maxPhotoSessions();
  if (!Number.isFinite(limit) || sorted.length <= limit) {
    return { visible: sorted, hiddenCount: 0 };
  }
  return {
    visible: sorted.slice(0, limit),
    hiddenCount: sorted.length - limit,
  };
}

export interface ComparisonPair {
  viewId: string;
  earlierSession: PhotoSessionRecord;
  laterSession: PhotoSessionRecord;
  earlierPhoto: PhotoRecord | null;
  laterPhoto: PhotoRecord | null;
}

export function buildComparisonPair(
  viewId: string,
  sessionA: PhotoSessionRecord,
  sessionB: PhotoSessionRecord,
  photos: readonly PhotoRecord[]
): ComparisonPair {
  const [earlier, later] =
    sessionA.localDate <= sessionB.localDate ? [sessionA, sessionB] : [sessionB, sessionA];
  return {
    viewId,
    earlierSession: earlier,
    laterSession: later,
    earlierPhoto: photos.find((p) => p.sessionId === earlier.id && p.viewId === viewId) ?? null,
    laterPhoto: photos.find((p) => p.sessionId === later.id && p.viewId === viewId) ?? null,
  };
}

/** Clamp comparison slider split percentage to the visible 10..90 range. */
export function clampSliderPercent(percent: number): number {
  if (!Number.isFinite(percent)) return 50;
  return Math.max(10, Math.min(90, Math.round(percent)));
}

/**
 * Resolve two distinct sessions for comparison, falling back cleanly to the
 * oldest and newest visible sessions when stored IDs are unset, equal, or stale.
 */
export function resolveComparisonPairSelection(
  sessions: readonly PhotoSessionRecord[],
  selectedEarlierId: string | null,
  selectedLaterId: string | null
): { earlierSession: PhotoSessionRecord; laterSession: PhotoSessionRecord } | null {
  if (sessions.length < 2) return null;

  const byId = new Map(sessions.map((s) => [s.id, s]));
  const fallbackEarlier = sessions[sessions.length - 1]!;
  const fallbackLater = sessions[0]!;

  let earlier = (selectedEarlierId ? byId.get(selectedEarlierId) : undefined) ?? fallbackEarlier;
  let later = (selectedLaterId ? byId.get(selectedLaterId) : undefined) ?? fallbackLater;

  if (earlier.id === later.id) {
    const alternative = sessions.find((s) => s.id !== earlier.id);
    if (!alternative) return null;
    if (selectedEarlierId && byId.has(selectedEarlierId)) {
      later = alternative;
    } else {
      earlier = alternative;
    }
  }

  return { earlierSession: earlier, laterSession: later };
}
