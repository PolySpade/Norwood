/**
 * Local-only JSON backup export/share and import/restore utilities.
 *
 * Uses Expo SDK 58 `expo-file-system` (`File`, `Paths`) and `expo-sharing`.
 * Degrades cleanly on web and Jest environments without native sharing/pickers.
 */
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { initialAppSnapshot, type AppDataSnapshot } from '@/data/appStore';

export type ExportJsonBackupResult =
  | { ok: true; bytes: number; shared: boolean; uri?: string }
  | { ok: false; bytes: number; reason: 'error' };

export type ParseBackupJsonResult =
  | { ok: true; snapshot: Partial<AppDataSnapshot> }
  | { ok: false; reason: 'empty' | 'invalid_json' | 'invalid_shape' };

export type PickJsonBackupResult =
  | { ok: true; text: string }
  | { ok: false; reason: 'canceled' | 'unavailable' | 'error' };

const SNAPSHOT_OBJECT_KEYS = new Set<string>([
  'onboarding',
  'hairProfile',
  'notificationSettings',
]);

const SNAPSHOT_ARRAY_KEYS = new Set<string>([
  'consents',
  'habits',
  'habitLogs',
  'washDayOrder',
  'routineRuns',
  'customRoutines',
  'treatments',
  'treatmentLogs',
  'sideEffects',
  'patchTests',
  'supplements',
  'morningCheckins',
  'eveningCheckins',
  'scalpCheckins',
  'lifeEvents',
  'photoSessions',
  'photos',
  'breathingSessions',
  'healthSummaries',
  'refillReminders',
]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Write `jsonString` to a temporary cache file and open the OS share sheet
 * when available. Always reports the byte length of the serialized backup.
 */
export async function exportAndShareJsonBackup(
  jsonString: string,
  dateStr: string,
  dialogTitle: string
): Promise<ExportJsonBackupResult> {
  const bytes = jsonString.length;
  const safeDate = dateStr.replace(/[^0-9-]/g, '') || 'backup';

  let uri: string | undefined;
  try {
    const file = new File(Paths.cache, `norwood-backup-${safeDate}.json`);
    file.create({ overwrite: true });
    await file.write(jsonString);
    uri = file.uri;
  } catch {
    return { ok: true, bytes, shared: false };
  }

  try {
    const available = await Sharing.isAvailableAsync();
    if (!available) {
      return { ok: true, bytes, shared: false, uri };
    }
    await Sharing.shareAsync(uri, {
      mimeType: 'application/json',
      UTI: 'public.json',
      dialogTitle,
    });
    return { ok: true, bytes, shared: true, uri };
  } catch {
    return { ok: true, bytes, shared: false, uri };
  }
}

/**
 * Parse and validate a JSON backup string into a sanitized partial
 * `AppDataSnapshot`. Unknown keys are stripped and mismatched object/array
 * shapes are rejected so arbitrary JSON cannot corrupt store state.
 */
export function parseBackupSnapshotJson(rawJson: string): ParseBackupJsonResult {
  const trimmed = rawJson.trim();
  if (!trimmed) {
    return { ok: false, reason: 'empty' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { ok: false, reason: 'invalid_json' };
  }

  if (!isPlainObject(parsed)) {
    return { ok: false, reason: 'invalid_shape' };
  }

  const allowedKeys = new Set<string>(Object.keys(initialAppSnapshot()));
  // A backup is an editable file, so it must not be able to grant the paid plan.
  allowedKeys.delete('subscriptionTier');
  const snapshot: Record<string, unknown> = {};
  let matchedCount = 0;

  for (const [key, value] of Object.entries(parsed)) {
    if (!allowedKeys.has(key)) continue;

    if (SNAPSHOT_OBJECT_KEYS.has(key)) {
      if (!isPlainObject(value)) {
        return { ok: false, reason: 'invalid_shape' };
      }
    } else if (SNAPSHOT_ARRAY_KEYS.has(key)) {
      if (!Array.isArray(value)) {
        return { ok: false, reason: 'invalid_shape' };
      }
    }

    snapshot[key] = value;
    matchedCount += 1;
  }

  if (matchedCount === 0) {
    return { ok: false, reason: 'invalid_shape' };
  }

  return { ok: true, snapshot: snapshot as Partial<AppDataSnapshot> };
}

/**
 * Open the platform file picker to read a `.json` backup file as UTF-8 text.
 */
export async function pickJsonBackupFileText(): Promise<PickJsonBackupResult> {
  try {
    const picked = await File.pickFileAsync({
      mimeTypes: ['application/json', 'text/plain'],
      multipleFiles: false,
    });
    if (picked.canceled || !picked.result) {
      return { ok: false, reason: 'canceled' };
    }
    const text = await picked.result.text();
    return { ok: true, text };
  } catch {
    return { ok: false, reason: 'unavailable' };
  }
}
