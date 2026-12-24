/**
 * Encrypted full backup: all app data plus progress photos in one file.
 *
 * File layout: magic, version byte, 16-byte salt, then records. Each record is
 * a 4-byte big-endian length and an AES-256-GCM sealed block. Record 0 is the
 * JSON manifest; the photos follow in manifest order. The record number is
 * authenticated, so records cannot be swapped, and photos are processed one at
 * a time to keep memory use low.
 *
 * The key comes from a random 125-bit recovery code, not a chosen password, so
 * a single SHA-256 is enough and no slow password hashing is needed.
 */
import {
  AESEncryptionKey,
  AESSealedData,
  aesDecryptAsync,
  aesEncryptAsync,
  CryptoDigestAlgorithm,
  digestStringAsync,
  getRandomBytes,
} from 'expo-crypto';
import { Directory, File, FileMode, Paths, type FileHandle } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import * as Sharing from 'expo-sharing';

import { useAppStore, type AppDataSnapshot } from '@/data/appStore';
import { bytesToHex } from '@/db/encryption';
import {
  deletePhotosExcept,
  deleteStoredPhoto,
  isStoredPhotoPath,
  readPhotoBytes,
  writePhotoBytes,
} from '@/features/photos/encryptedPhotoStorage';

import { parseBackupSnapshotJson } from './localBackup';

export const BACKUP_CODE_STORAGE_KEY = 'norwood.backup.code.v1';

const MAGIC = 'NORWOODB';
const FORMAT_VERSION = 1;
const SALT_BYTES = 16;
const HEADER_BYTES = MAGIC.length + 1 + SALT_BYTES;
/** Far above any phone photo; stops a damaged length from exhausting memory. */
const MAX_RECORD_BYTES = 128 * 1024 * 1024;
/** Stored in place of a photo that could not be read. No JPEG is this short. */
const MISSING_PHOTO = new Uint8Array([0]);

const CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const CODE_LENGTH = 25;

export type BackupProgress = (done: number, total: number) => void;

export type CreateFullBackupResult =
  | { ok: true; shared: boolean; photos: number; missingPhotos: number }
  | { ok: false; reason: 'error' };

export type RestoreFullBackupResult =
  | { ok: true; photos: number; missingPhotos: number }
  | {
      ok: false;
      reason: 'invalid_code' | 'canceled' | 'not_a_backup' | 'wrong_code' | 'damaged' | 'error';
    };

class BackupError extends Error {
  constructor(readonly reason: 'not_a_backup' | 'wrong_code' | 'damaged') {
    super(reason);
  }
}

/** Accepts any spacing or case, and the letters people misread as 0 and 1. */
export function normalizeRecoveryCode(input: string): string | null {
  const code = input
    .toUpperCase()
    .replace(/[\s-]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
  if (code.length !== CODE_LENGTH) return null;
  return [...code].every((char) => CODE_ALPHABET.includes(char)) ? code : null;
}

export function formatRecoveryCode(code: string): string {
  return code.match(/.{1,5}/g)?.join('-') ?? code;
}

async function saveRecoveryCode(code: string): Promise<void> {
  await SecureStore.setItemAsync(BACKUP_CODE_STORAGE_KEY, code, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

async function readRecoveryCode(): Promise<string | null> {
  const stored = await SecureStore.getItemAsync(BACKUP_CODE_STORAGE_KEY);
  return stored ? normalizeRecoveryCode(stored) : null;
}

/** One code per phone, so every backup made on it opens with the same code. */
export async function getOrCreateRecoveryCode(): Promise<string> {
  const existing = await readRecoveryCode();
  if (existing) return existing;
  // 256 is a multiple of 32, so every character is equally likely.
  const code = [...getRandomBytes(CODE_LENGTH)].map((byte) => CODE_ALPHABET[byte % 32]).join('');
  await saveRecoveryCode(code);
  return code;
}

/** Part of deleting all local data. */
export async function forgetRecoveryCode(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(BACKUP_CODE_STORAGE_KEY);
  } catch {
    // Nothing stored, or secure storage is unavailable.
  }
}

async function deriveKey(code: string, salt: Uint8Array): Promise<AESEncryptionKey> {
  const hex = await digestStringAsync(
    CryptoDigestAlgorithm.SHA256,
    `norwood-full-backup:v1:${bytesToHex(salt)}:${code}`
  );
  return AESEncryptionKey.import(hex, 'hex');
}

function recordContext(index: number): Uint8Array {
  return new TextEncoder().encode(`norwood-backup-record:${index}`);
}

async function writeRecord(
  handle: FileHandle,
  key: AESEncryptionKey,
  index: number,
  plain: Uint8Array
): Promise<void> {
  const sealed = await aesEncryptAsync(plain, key, { additionalData: recordContext(index) });
  const bytes = await sealed.combined();
  const length = new Uint8Array(4);
  new DataView(length.buffer).setUint32(0, bytes.length);
  await handle.writeBytes(length);
  await handle.writeBytes(bytes);
}

async function readExactly(handle: FileHandle, length: number): Promise<Uint8Array> {
  const bytes = await handle.readBytes(length);
  if (bytes.length !== length) throw new BackupError('damaged');
  return bytes;
}

async function readRecord(
  handle: FileHandle,
  key: AESEncryptionKey,
  index: number
): Promise<Uint8Array> {
  const prefix = await readExactly(handle, 4);
  const length = new DataView(prefix.buffer, prefix.byteOffset, 4).getUint32(0);
  if (length === 0 || length > MAX_RECORD_BYTES) throw new BackupError('damaged');
  const bytes = await readExactly(handle, length);
  try {
    return await aesDecryptAsync(AESSealedData.fromCombined(bytes), key, {
      additionalData: recordContext(index),
    });
  } catch {
    // The first record is the first use of the key, so a bad code fails there.
    throw new BackupError(index === 0 ? 'wrong_code' : 'damaged');
  }
}

/** An empty temporary folder; also clears what the previous run left behind. */
function freshTempDir(): Directory {
  const dir = new Directory(Paths.cache, 'full-backup');
  if (dir.exists) dir.delete();
  dir.create({ idempotent: true, intermediates: true });
  return dir;
}

/** Writes the encrypted backup, then opens the share sheet so it can be saved. */
export async function createFullBackup(
  localDate: string,
  dialogTitle: string,
  onProgress?: BackupProgress
): Promise<CreateFullBackupResult> {
  try {
    const snapshot = useAppStore.getState().exportSnapshot();
    const code = await getOrCreateRecoveryCode();
    const photos = snapshot.photos.filter((p) => isStoredPhotoPath(p.encryptedFilePath));

    const file = new File(freshTempDir(), `norwood-full-backup-${localDate}.nwbackup`);
    file.create({ overwrite: true });
    const handle = file.open(FileMode.WriteOnly);
    let missingPhotos = 0;
    try {
      const salt = getRandomBytes(SALT_BYTES);
      const key = await deriveKey(code, salt);
      const header = new Uint8Array(HEADER_BYTES);
      header.set(new TextEncoder().encode(MAGIC));
      header[MAGIC.length] = FORMAT_VERSION;
      header.set(salt, MAGIC.length + 1);
      await handle.writeBytes(header);

      const manifest = JSON.stringify({ photoIds: photos.map((p) => p.id), snapshot });
      await writeRecord(handle, key, 0, new TextEncoder().encode(manifest));

      for (const [i, photo] of photos.entries()) {
        onProgress?.(i, photos.length);
        const bytes = await readPhotoBytes(photo.encryptedFilePath);
        if (!bytes) missingPhotos += 1;
        await writeRecord(handle, key, i + 1, bytes ?? MISSING_PHOTO);
      }
    } finally {
      handle.close();
    }

    let shared = false;
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(file.uri, {
        mimeType: 'application/octet-stream',
        UTI: 'public.data',
        dialogTitle,
      });
      shared = true;
    }
    return { ok: true, shared, photos: photos.length - missingPhotos, missingPhotos };
  } catch {
    return { ok: false, reason: 'error' };
  }
}

function parseManifest(bytes: Uint8Array): {
  photoIds: string[];
  snapshot: Partial<AppDataSnapshot>;
} {
  let raw: { photoIds?: unknown; snapshot?: unknown } | null;
  try {
    raw = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new BackupError('damaged');
  }
  const parsed = parseBackupSnapshotJson(JSON.stringify(raw?.snapshot ?? null));
  if (!parsed.ok || !Array.isArray(raw?.photoIds)) throw new BackupError('damaged');
  return { photoIds: raw.photoIds.map(String), snapshot: parsed.snapshot };
}

/**
 * Replaces everything on this phone with the backup. Current data and photos
 * are only touched after the whole file has been read and checked.
 */
export async function restoreFullBackup(
  source: File,
  codeInput: string,
  onProgress?: BackupProgress
): Promise<RestoreFullBackupResult> {
  const code = normalizeRecoveryCode(codeInput);
  if (!code) return { ok: false, reason: 'invalid_code' };

  const written = new Map<string, string>();
  let handle: FileHandle | null = null;
  try {
    let file = source;
    if (source.uri.startsWith('content://')) {
      // Cloud providers on Android may not support partial reads.
      file = new File(freshTempDir(), 'restore.nwbackup');
      await source.copy(file, { overwrite: true });
    }
    handle = file.open(FileMode.ReadOnly);

    const header = await handle.readBytes(HEADER_BYTES);
    const magic = String.fromCharCode(...header.subarray(0, MAGIC.length));
    if (
      header.length !== HEADER_BYTES ||
      magic !== MAGIC ||
      header[MAGIC.length] !== FORMAT_VERSION
    ) {
      throw new BackupError('not_a_backup');
    }
    const key = await deriveKey(code, header.slice(MAGIC.length + 1));
    const { photoIds, snapshot } = parseManifest(await readRecord(handle, key, 0));

    let missingPhotos = 0;
    const batch = `restored-${Date.now()}`;
    for (const [i, photoId] of photoIds.entries()) {
      onProgress?.(i, photoIds.length);
      const bytes = await readRecord(handle, key, i + 1);
      if (bytes.length <= MISSING_PHOTO.length) {
        missingPhotos += 1;
        continue;
      }
      written.set(photoId, await writePhotoBytes(`${batch}_${i}`, bytes));
    }

    const store = useAppStore.getState();
    const before = store.exportSnapshot();
    try {
      store.restoreSnapshot({
        ...snapshot,
        photos: (snapshot.photos ?? []).map((photo) => ({
          ...photo,
          encryptedFilePath: written.get(photo.id) ?? `app-private://missing/${photo.id}`,
        })),
        // These belong to this phone or its store account, not to the backup.
        subscriptionTier: before.subscriptionTier,
        biometricLockEnabled: before.biometricLockEnabled,
        connectedHealthProvider: before.connectedHealthProvider,
      });
    } catch (error) {
      store.restoreSnapshot(before);
      throw error;
    }

    // The restore is done, so nothing below may report it as failed.
    const restored = written.size;
    deletePhotosExcept([...written.values()]);
    written.clear();
    try {
      if (!(await readRecoveryCode())) await saveRecoveryCode(code);
    } catch {
      // This phone makes its own code at the next backup.
    }
    return { ok: true, photos: restored, missingPhotos };
  } catch (error) {
    for (const uri of written.values()) deleteStoredPhoto(uri);
    return { ok: false, reason: error instanceof BackupError ? error.reason : 'error' };
  } finally {
    handle?.close();
  }
}

/** Asks for the backup file, then restores it. */
export async function pickAndRestoreFullBackup(
  codeInput: string,
  onProgress?: BackupProgress
): Promise<RestoreFullBackupResult> {
  if (!normalizeRecoveryCode(codeInput)) return { ok: false, reason: 'invalid_code' };
  let source: File;
  try {
    const picked = await File.pickFileAsync({ multipleFiles: false });
    if (picked.canceled) return { ok: false, reason: 'canceled' };
    source = picked.result;
  } catch {
    return { ok: false, reason: 'error' };
  }
  return restoreFullBackup(source, codeInput, onProgress);
}
