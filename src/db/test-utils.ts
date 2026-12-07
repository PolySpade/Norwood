/**
 * Node-only test support. Never import this from app code: it loads
 * better-sqlite3, which does not exist on device.
 *
 * Builds an in-memory database from the SAME schema and the SAME generated
 * migration files (`drizzle/*.sql`) the app ships.
 */
import path from 'node:path';

import Database from 'better-sqlite3';
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';

import * as schema from './schema';

export const MIGRATIONS_FOLDER = path.resolve(__dirname, '../../drizzle');

export type TestDatabase = BetterSQLite3Database<typeof schema> & { $client: Database.Database };

export function createTestDatabase(): TestDatabase {
  const sqlite = new Database(':memory:');
  // Same pragma the device client sets in src/db/client.ts.
  sqlite.pragma('foreign_keys = ON');
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  return db;
}
