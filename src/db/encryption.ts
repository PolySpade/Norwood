/**
 * On-device SQLCipher key management and connection-time encryption verification.
 *
 * Uses `expo-secure-store` (`AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`) and
 * `expo-crypto` to persist a 256-bit (64 hex chars) database encryption key.
 */
import { getRandomBytes } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

export const DATABASE_KEY_STORAGE_KEY = 'norwood.sqlcipher.key.v1';

const HEX_KEY_PATTERN = /^[0-9a-f]{64}$/i;

export interface SqlCipherDatabase {
  execSync(sql: string): void;
  getFirstSync?<T>(sql: string): T | null;
}

export interface DatabaseEncryptionStatus {
  encrypted: boolean;
  cipherVersion: string | null;
}

let currentEncryptionStatus: DatabaseEncryptionStatus = {
  encrypted: false,
  cipherVersion: null,
};

export function setDatabaseEncryptionStatus(status: DatabaseEncryptionStatus): void {
  currentEncryptionStatus = status;
}

export function getDatabaseEncryptionStatus(): DatabaseEncryptionStatus {
  return currentEncryptionStatus;
}

/** Converts raw key bytes into lowercase hexadecimal. */
export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Validates that a key string represents 32 bytes (64 hex characters). */
export function isValidHexKey(hex: string): boolean {
  return HEX_KEY_PATTERN.test(hex);
}

/**
 * Loads the persisted 256-bit SQLCipher key from SecureStore or creates and stores
 * a fresh one. Returns `null` if native SecureStore or RNG is unavailable.
 */
export function getOrCreateDatabaseKeyHex(): string | null {
  try {
    const existing = SecureStore.getItem(DATABASE_KEY_STORAGE_KEY);
    if (existing && isValidHexKey(existing)) {
      return existing;
    }

    const generated = bytesToHex(getRandomBytes(32));
    if (!isValidHexKey(generated)) {
      return null;
    }

    SecureStore.setItem(DATABASE_KEY_STORAGE_KEY, generated, {
      keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
    });
    return generated;
  } catch {
    return null;
  }
}

/**
 * Applies the raw 256-bit hex key as the first SQLite pragma and verifies that
 * SQLCipher is active via `PRAGMA cipher_version`.
 *
 * Plain SQLite silently ignores `PRAGMA key`, so production builds (`!isDev`)
 * fail loudly when SQLCipher is absent.
 */
export function applySqlCipherKey(
  sqlite: SqlCipherDatabase,
  keyHex: string,
  isDev: boolean
): DatabaseEncryptionStatus {
  if (!isValidHexKey(keyHex)) {
    if (!isDev) {
      throw new Error('SQLCipher is required in production builds');
    }
    return { encrypted: false, cipherVersion: null };
  }

  sqlite.execSync(`PRAGMA key = "x'${keyHex}'"`);

  let cipherVersion: string | null = null;
  try {
    const row =
      sqlite.getFirstSync?.<{ cipher_version?: unknown }>('PRAGMA cipher_version') ?? null;
    if (row && typeof row.cipher_version === 'string' && row.cipher_version.trim().length > 0) {
      cipherVersion = row.cipher_version.trim();
    }
  } catch {
    cipherVersion = null;
  }

  if (!cipherVersion) {
    if (!isDev) {
      throw new Error('SQLCipher is required in production builds');
    }
    return { encrypted: false, cipherVersion: null };
  }

  return { encrypted: true, cipherVersion };
}
