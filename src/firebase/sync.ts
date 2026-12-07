/**
 * End-to-end encrypted Firebase Cloud Backup & Sync (Firestore + Storage).
 *
 * Strict opt-in gates (master prompt sections 6.1, 9, 10):
 * 1. Cloud backup is OFF by default and requires explicit `cloud_backup` consent.
 * 2. Requires an active Firebase account (`uid`) and `cloud_backup` paid entitlement.
 * 3. Health data is encrypted client-side (AES-256-GCM) before touching Firestore.
 * 4. Deleting cloud data erases the Firestore backup document and all Storage photo blobs.
 */
import { deleteDoc, doc, getDoc, setDoc } from 'firebase/firestore';
import { deleteObject, listAll, ref, uploadBytes } from 'firebase/storage';

import type { AppDataSnapshot } from '@/data/appStore';
import type { Entitlements } from '@/features/entitlements/entitlements';

import { getFirebaseDb, getFirebaseStorage } from './config';
import {
  decryptBackupPayload,
  encryptBackupPayload,
  type EncryptedEnvelope,
} from './crypto';

export interface CloudBackupGateInput {
  configured: boolean;
  uid: string | null;
  cloudBackupConsentGranted: boolean;
  entitlements: Entitlements;
}

export type CloudBackupGateResult =
  | { allowed: true }
  | {
      allowed: false;
      reason: 'not_configured' | 'not_signed_in' | 'consent_required' | 'paid_plan_required';
    };

/** Enforce every precondition before sending any encrypted health snapshot off-device. */
export function evaluateCloudBackupGate(input: CloudBackupGateInput): CloudBackupGateResult {
  if (!input.configured) return { allowed: false, reason: 'not_configured' };
  if (!input.uid) return { allowed: false, reason: 'not_signed_in' };
  if (!input.cloudBackupConsentGranted) return { allowed: false, reason: 'consent_required' };
  if (!input.entitlements.canUse('cloud_backup')) {
    return { allowed: false, reason: 'paid_plan_required' };
  }
  return { allowed: true };
}

export interface StoredBackupRecord {
  envelope: EncryptedEnvelope;
  updatedAt: number;
  schemaVersion: 1;
}

export interface BackupPersistenceAdapter {
  writeBackup(uid: string, record: StoredBackupRecord): Promise<void>;
  readBackup(uid: string): Promise<StoredBackupRecord | null>;
  deleteBackupAndPhotos(uid: string): Promise<void>;
  uploadEncryptedPhotoBlob(
    uid: string,
    sessionId: string,
    viewId: string,
    encryptedBytes: Uint8Array
  ): Promise<string>;
}

/** Production Firestore + Firebase Storage persistence adapter. */
export const firebaseBackupAdapter: BackupPersistenceAdapter = {
  async writeBackup(uid, record) {
    const db = getFirebaseDb();
    if (!db) throw new Error('Firebase Firestore is not configured.');
    await setDoc(doc(db, 'users', uid, 'backups', 'latest'), record);
  },

  async readBackup(uid) {
    const db = getFirebaseDb();
    if (!db) throw new Error('Firebase Firestore is not configured.');
    const snap = await getDoc(doc(db, 'users', uid, 'backups', 'latest'));
    if (!snap.exists()) return null;
    return snap.data() as StoredBackupRecord;
  },

  async deleteBackupAndPhotos(uid) {
    const db = getFirebaseDb();
    if (db) {
      await deleteDoc(doc(db, 'users', uid, 'backups', 'latest'));
    }
    const storage = getFirebaseStorage();
    if (storage) {
      const rootRef = ref(storage, `users/${uid}/photos`);
      const listed = await listAll(rootRef);
      for (const prefix of listed.prefixes) {
        const sub = await listAll(prefix);
        await Promise.all(sub.items.map((item) => deleteObject(item)));
      }
      await Promise.all(listed.items.map((item) => deleteObject(item)));
    }
  },

  async uploadEncryptedPhotoBlob(uid, sessionId, viewId, encryptedBytes) {
    const storage = getFirebaseStorage();
    if (!storage) throw new Error('Firebase Storage is not configured.');
    const path = `users/${uid}/photos/${sessionId}/${viewId}.enc`;
    const targetRef = ref(storage, path);
    await uploadBytes(targetRef, encryptedBytes, { contentType: 'application/octet-stream' });
    return path;
  },
};

export type BackupOperationResult =
  | { ok: true; updatedAt: number }
  | { ok: false; reason: string; message: string };

export async function uploadEncryptedBackup(
  gate: CloudBackupGateInput,
  snapshot: AppDataSnapshot,
  passphrase: string,
  adapter: BackupPersistenceAdapter = firebaseBackupAdapter
): Promise<BackupOperationResult> {
  const check = evaluateCloudBackupGate(gate);
  if (!check.allowed) {
    return { ok: false, reason: check.reason, message: `Cloud backup blocked: ${check.reason}` };
  }
  try {
    const envelope = await encryptBackupPayload(JSON.stringify(snapshot), passphrase);
    const updatedAt = Date.now();
    await adapter.writeBackup(gate.uid!, {
      envelope,
      updatedAt,
      schemaVersion: 1,
    });
    return { ok: true, updatedAt };
  } catch (err) {
    return {
      ok: false,
      reason: 'backup_failed',
      message: err instanceof Error ? err.message : 'Encrypted backup failed.',
    };
  }
}

export type RestoreOperationResult =
  | { ok: true; snapshot: AppDataSnapshot; updatedAt: number }
  | { ok: false; reason: string; message: string };

export async function downloadAndDecryptBackup(
  gate: CloudBackupGateInput,
  passphrase: string,
  adapter: BackupPersistenceAdapter = firebaseBackupAdapter
): Promise<RestoreOperationResult> {
  const check = evaluateCloudBackupGate(gate);
  if (!check.allowed) {
    return { ok: false, reason: check.reason, message: `Cloud restore blocked: ${check.reason}` };
  }
  try {
    const record = await adapter.readBackup(gate.uid!);
    if (!record) {
      return { ok: false, reason: 'not_found', message: 'No cloud backup found for this account.' };
    }
    const plaintext = await decryptBackupPayload(record.envelope, passphrase);
    const parsed = JSON.parse(plaintext) as AppDataSnapshot;
    if (!parsed || typeof parsed !== 'object' || !('onboarding' in parsed) || !('hairProfile' in parsed)) {
      return { ok: false, reason: 'invalid_backup', message: 'Backup payload is malformed.' };
    }
    return { ok: true, snapshot: parsed, updatedAt: record.updatedAt };
  } catch (err) {
    return {
      ok: false,
      reason: 'decrypt_or_fetch_failed',
      message: err instanceof Error ? err.message : 'Could not decrypt cloud backup.',
    };
  }
}

export async function deleteAllCloudUserData(
  uid: string,
  adapter: BackupPersistenceAdapter = firebaseBackupAdapter
): Promise<{ ok: boolean; message?: string }> {
  try {
    await adapter.deleteBackupAndPhotos(uid);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Could not delete cloud backup.',
    };
  }
}
