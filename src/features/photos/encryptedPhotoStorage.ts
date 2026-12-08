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

export const expoEncryptedPhotoStorageAdapter: PhotoStorageAdapter = {
  async saveEncryptedPhoto(sessionId: string, viewId: string, sourceUri: string): Promise<string> {
    if (sourceUri.startsWith('camera://')) {
      return localPhotoStorageAdapter.saveEncryptedPhoto(sessionId, viewId, sourceUri);
    }

    try {
      const sourceFile = new File(sourceUri);
      const plainBytes = await sourceFile.bytes();
      const key = await getOrCreatePhotoKey();
      const sealed = await aesEncryptAsync(plainBytes, key);
      const combinedBytes = await sealed.combined();

      const dir = new Directory(Paths.document, PRIVATE_PHOTOS_DIR);
      dir.create({ idempotent: true, intermediates: true });

      const fileName = `${sanitizeSegment(sessionId)}_${sanitizeSegment(viewId)}.enc`;
      const destFile = new File(dir, fileName);
      destFile.create({ overwrite: true });
      await destFile.write(combinedBytes);

      try {
        if (sourceFile.exists) {
          sourceFile.delete();
        }
      } catch {
        // Best-effort cleanup of unencrypted temporary capture file.
      }

      return destFile.uri;
    } catch {
      return localPhotoStorageAdapter.saveEncryptedPhoto(sessionId, viewId, sourceUri);
    }
  },

  async readDecryptedPhotoDataUri(encryptedFilePath: string): Promise<string | null> {
    if (!encryptedFilePath || encryptedFilePath.startsWith('app-private://')) {
      return null;
    }

    try {
      const file = new File(encryptedFilePath);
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
