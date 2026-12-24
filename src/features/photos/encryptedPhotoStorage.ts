/**
 * On-device AES-256-GCM encrypted photo storage using Expo SDK 58 APIs
 * (`expo-file-system` class API, `expo-crypto` AES-GCM, and `expo-secure-store`).
 */
import {
  AESEncryptionKey,
  AESSealedData,
  aesDecryptAsync,
  aesEncryptAsync,
} from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';

import { localPhotoStorageAdapter, type PhotoStorageAdapter } from './photoLogic';

export const PHOTO_KEY_STORAGE_KEY = 'norwood.photo.aes256.key.v1';
export const PRIVATE_PHOTOS_DIR = 'private_photos';

const HEX_KEY_PATTERN = /^[0-9a-f]{64}$/i;

async function getExistingPhotoKey(): Promise<AESEncryptionKey | null> {
  const hex = await SecureStore.getItemAsync(PHOTO_KEY_STORAGE_KEY);
  if (!hex || !HEX_KEY_PATTERN.test(hex)) {
    return null;
  }
  return AESEncryptionKey.import(hex, 'hex');
}

async function getOrCreatePhotoKey(): Promise<AESEncryptionKey> {
  const existing = await getExistingPhotoKey();
  if (existing) {
    return existing;
  }

  const generated = await AESEncryptionKey.generate();
  const hex = await generated.encoded('hex');
  await SecureStore.setItemAsync(PHOTO_KEY_STORAGE_KEY, hex, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
  return generated;
}

function sanitizeSegment(segment: string): string {
  return segment.replace(/[^a-zA-Z0-9_-]/g, '_');
}

/** Placeholder paths stand for a view marked as captured without an image. */
export function isStoredPhotoPath(path: string): boolean {
  return path !== '' && !path.startsWith('app-private://');
}

/**
 * Finds a stored photo by file name. The saved path cannot be trusted as a
 * whole: iOS can move the app's folder when the app is updated.
 */
function storedPhotoFile(path: string): File {
  const name = path.split('/').pop() ?? '';
  return new File(new Directory(Paths.document, PRIVATE_PHOTOS_DIR), name);
}

/** Encrypts and stores photo bytes, returning the file's path. */
export async function writePhotoBytes(name: string, plainBytes: Uint8Array): Promise<string> {
  const key = await getOrCreatePhotoKey();
  const sealed = await aesEncryptAsync(plainBytes, key);
  const combinedBytes = await sealed.combined();

  const dir = new Directory(Paths.document, PRIVATE_PHOTOS_DIR);
  dir.create({ idempotent: true, intermediates: true });

  const destFile = new File(dir, `${sanitizeSegment(name)}.enc`);
  destFile.create({ overwrite: true });
  await destFile.write(combinedBytes);
  return destFile.uri;
}

/** Decrypted photo bytes, or null when the file or its key is missing. */
export async function readPhotoBytes(path: string): Promise<Uint8Array | null> {
  try {
    const file = storedPhotoFile(path);
    const key = file.exists ? await getExistingPhotoKey() : null;
    if (!key) return null;
    return await aesDecryptAsync(AESSealedData.fromCombined(await file.bytes()), key);
  } catch {
    return null;
  }
}

export function deleteStoredPhoto(path: string): void {
  try {
    const file = storedPhotoFile(path);
    if (file.exists) file.delete();
  } catch {
    // Ignore when filesystem is unavailable or file is already removed.
  }
}

/** Deletes every stored photo that is not in `keepPaths`. */
export function deletePhotosExcept(keepPaths: readonly string[]): void {
  try {
    const keep = new Set(keepPaths.map((path) => path.split('/').pop()));
    const dir = new Directory(Paths.document, PRIVATE_PHOTOS_DIR);
    if (!dir.exists) return;
    for (const entry of dir.list()) {
      if (entry instanceof File && !keep.has(entry.uri.split('/').pop())) entry.delete();
    }
  } catch {
    // Leftover files stay encrypted and are removed by "delete all".
  }
}

export const expoEncryptedPhotoStorageAdapter: PhotoStorageAdapter = {
  async saveEncryptedPhoto(sessionId: string, viewId: string, sourceUri: string): Promise<string> {
    if (sourceUri.startsWith('camera://')) {
      return localPhotoStorageAdapter.saveEncryptedPhoto(sessionId, viewId, sourceUri);
    }

    try {
      const sourceFile = new File(sourceUri);
      const plainBytes = await sourceFile.bytes();
      const storedUri = await writePhotoBytes(`${sessionId}_${viewId}`, plainBytes);

      try {
        if (sourceFile.exists) {
          sourceFile.delete();
        }
      } catch {
        // Best-effort cleanup of unencrypted temporary capture file.
      }

      return storedUri;
    } catch {
      return localPhotoStorageAdapter.saveEncryptedPhoto(sessionId, viewId, sourceUri);
    }
  },

  async readDecryptedPhotoDataUri(encryptedFilePath: string): Promise<string | null> {
    if (!isStoredPhotoPath(encryptedFilePath)) {
      return null;
    }

    try {
      const file = storedPhotoFile(encryptedFilePath);
      if (!file.exists) {
        return null;
      }

      const encryptedBytes = await file.bytes();
      const key = await getExistingPhotoKey();
      if (!key) {
        return null;
      }

      const sealed = AESSealedData.fromCombined(encryptedBytes);
      const plainBase64 = await aesDecryptAsync(sealed, key, { output: 'base64' });
      if (!plainBase64) {
        return null;
      }

      return `data:image/jpeg;base64,${plainBase64}`;
    } catch {
      return null;
    }
  },

  async deletePhotoFile(encryptedFilePath: string): Promise<void> {
    if (isStoredPhotoPath(encryptedFilePath)) deleteStoredPhoto(encryptedFilePath);
  },

  async deleteAllPhotos(): Promise<void> {
    try {
      const dir = new Directory(Paths.document, PRIVATE_PHOTOS_DIR);
      if (dir.exists) {
        dir.delete();
      }
    } catch {
      // Ignore when filesystem is unavailable (e.g., web or test environment).
    }
  },
};
