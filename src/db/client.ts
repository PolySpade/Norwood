/**
 * Opens the on-device database and exposes the Drizzle client.
 *
 * Device only: this file imports expo-sqlite. Node code (tests, scripts) builds
 * its own client from `./schema` with `drizzle-orm/better-sqlite3`.
 */
import { drizzle, type ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';
import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator';
import { uuid } from 'expo';
import { openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite';

import migrations from '../../drizzle/migrations';
import {
  applySqlCipherKey,
  getOrCreateDatabaseKeyHex,
  setDatabaseEncryptionStatus,
  type DatabaseEncryptionStatus,
} from './encryption';
import { setIdGenerator } from './helpers';
import * as schema from './schema';

export const DATABASE_NAME = 'app.db';

export type AppDatabase = ExpoSQLiteDatabase<typeof schema> & { $client: SQLiteDatabase };

// Hermes has no `crypto.randomUUID`; ids come from Expo's native UUID v4.
setIdGenerator(() => uuid.v4());

let initialEncryptionStatus: DatabaseEncryptionStatus = {
  encrypted: false,
  cipherVersion: null,
};

function openDatabase(): SQLiteDatabase {
  // enableChangeListener is required by Drizzle's useLiveQuery.
  const sqlite = openDatabaseSync(DATABASE_NAME, { enableChangeListener: true });

  // Apply SQLCipher key as the FIRST statement before any other SQL.
  const keyHex = getOrCreateDatabaseKeyHex();
  if (!keyHex) {
    if (!__DEV__) {
      throw new Error('SQLCipher is required in production builds');
    }
    initialEncryptionStatus = { encrypted: false, cipherVersion: null };
  } else {
    initialEncryptionStatus = applySqlCipherKey(sqlite, keyHex, __DEV__);
  }
  setDatabaseEncryptionStatus(initialEncryptionStatus);

  sqlite.execSync('PRAGMA journal_mode = WAL');
  // Per connection, off by default in SQLite, and a no-op inside a transaction,
  // so it is set here, straight after opening.
  sqlite.execSync('PRAGMA foreign_keys = ON');
  return sqlite;
}

export const db: AppDatabase = drizzle(openDatabase(), { schema });

export const databaseEncryptionStatus: DatabaseEncryptionStatus = initialEncryptionStatus;

export function getDatabaseEncryptionStatus(): DatabaseEncryptionStatus {
  return databaseEncryptionStatus;
}

export type DatabaseMigrationState = { success: boolean; error?: Error };

/**
 * Applies pending migrations from `drizzle/` once, on mount. Call it in the
 * root layout and render nothing that reads the database until `success`.
 */
export function useDatabaseMigrations(): DatabaseMigrationState {
  return useMigrations(db, migrations);
}
