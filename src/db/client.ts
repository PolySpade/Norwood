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
import { setIdGenerator } from './helpers';
import * as schema from './schema';

export const DATABASE_NAME = 'app.db';

export type AppDatabase = ExpoSQLiteDatabase<typeof schema> & { $client: SQLiteDatabase };

// Hermes has no `crypto.randomUUID`; ids come from Expo's native UUID v4.
setIdGenerator(() => uuid.v4());

function openDatabase(): SQLiteDatabase {
  // enableChangeListener is required by Drizzle's useLiveQuery.
  const sqlite = openDatabaseSync(DATABASE_NAME, { enableChangeListener: true });

  // --- SQLCIPHER SEAM (later phase; NOT enabled now) -------------------------
  // To encrypt the database at rest:
  //   1. app.json: ["expo-sqlite", { "useSQLCipher": true }], then prebuild and
  //      rebuild the dev client (not available in Expo Go).
  //   2. Here, as the FIRST statement after opening and before any other SQL:
  //        sqlite.execSync(`PRAGMA key = '${key}'`);
  //      with a key generated once and kept in the platform keystore.
  //   3. Verify with `PRAGMA cipher_version` (returns a row only under
  //      SQLCipher). Without SQLCipher `PRAGMA key` is silently ignored and the
  //      file stays plaintext, so fail loudly if that row is missing.
  //   4. Existing plaintext databases need a one-time `sqlcipher_export`.
  // ---------------------------------------------------------------------------

  sqlite.execSync('PRAGMA journal_mode = WAL');
  // Per connection, off by default in SQLite, and a no-op inside a transaction,
  // so it is set here, straight after opening.
  sqlite.execSync('PRAGMA foreign_keys = ON');
  return sqlite;
}

export const db: AppDatabase = drizzle(openDatabase(), { schema });

export type DatabaseMigrationState = { success: boolean; error?: Error };

/**
 * Applies pending migrations from `drizzle/` once, on mount. Call it in the
 * root layout and render nothing that reads the database until `success`.
 */
export function useDatabaseMigrations(): DatabaseMigrationState {
  return useMigrations(db, migrations);
}
