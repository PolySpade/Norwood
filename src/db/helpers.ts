/**
 * Shared database helpers. This file must stay free of React Native / Expo
 * imports: the schema imports it, and the schema is loaded by drizzle-kit and
 * by the node test suite.
 */
import { and, eq, isNull, type SQL } from 'drizzle-orm';
import type { SQLiteColumn, SQLiteTable, SQLiteUpdateSetSource , BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';

// ---------------------------------------------------------------------------
// Ids
// ---------------------------------------------------------------------------

export type IdGenerator = () => string;

/**
 * Hermes (React Native 0.88) does not ship a `crypto` global, so
 * `globalThis.crypto.randomUUID` only exists in node (tests, drizzle-kit) and
 * on web. On device, `src/db/client.ts` registers Expo's native UUID v4
 * generator (`uuid.v4` from the `expo` package) through `setIdGenerator`.
 */
function defaultIdGenerator(): string {
  const webCrypto: { randomUUID?: () => string } | undefined = (
    globalThis as { crypto?: { randomUUID?: () => string } }
  ).crypto;
  if (typeof webCrypto?.randomUUID === 'function') {
    return webCrypto.randomUUID();
  }
  throw new Error(
    'newId(): no UUID generator available. Import "@/db/client" first or call setIdGenerator().'
  );
}

let idGenerator: IdGenerator = defaultIdGenerator;

/** Replace the UUID source (native generator on device, fixed ids in tests). */
export function setIdGenerator(generator: IdGenerator): void {
  idGenerator = generator;
}

/** Restore the default generator. Intended for tests. */
export function resetIdGenerator(): void {
  idGenerator = defaultIdGenerator;
}

/** New primary key: a lower-case UUID. */
export function newId(): string {
  return idGenerator().toLowerCase();
}

// ---------------------------------------------------------------------------
// Time
// ---------------------------------------------------------------------------

/** Current time as integer epoch milliseconds, the unit of every timestamp column. */
export function now(): number {
  return Date.now();
}

/**
 * Calendar date in the device's local time zone as `YYYY-MM-DD`, the format of
 * every `local_date` column. Takes an explicit Date so callers and tests
 * control the clock.
 */
export function toLocalDate(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

const LOCAL_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** True when the value is a real calendar date in `YYYY-MM-DD` form. */
export function isLocalDate(value: string): boolean {
  if (!LOCAL_DATE_PATTERN.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number) as [number, number, number];
  const probe = new Date(year, month - 1, day);
  return (
    probe.getFullYear() === year && probe.getMonth() === month - 1 && probe.getDate() === day
  );
}

// ---------------------------------------------------------------------------
// Soft delete
// ---------------------------------------------------------------------------

/** Any table built with the shared base columns. */
export type SoftDeletableTable = SQLiteTable & {
  id: SQLiteColumn;
  updatedAt: SQLiteColumn;
  deletedAt: SQLiteColumn;
};

/** Filter for live rows: `where(notDeleted(habit))`. */
export function notDeleted(table: { deletedAt: SQLiteColumn }): SQL {
  return isNull(table.deletedAt);
}

/** Column values that mark a row as deleted. */
export function softDeleteValues(at: number = now()): { deletedAt: number; updatedAt: number } {
  return { deletedAt: at, updatedAt: at };
}

/** Works with the expo-sqlite driver and the better-sqlite3 driver used in tests. */
type SyncUpdater = Pick<BaseSQLiteDatabase<'sync', unknown, Record<string, unknown>>, 'update'>;

/**
 * Soft-delete one row by id. Rows that are already deleted keep their original
 * `deleted_at`. Child rows are not touched; callers decide whether they follow.
 */
export function softDelete<TTable extends SoftDeletableTable>(
  db: SyncUpdater,
  table: TTable,
  id: string,
  at: number = now()
): void {
  db.update(table)
    .set(softDeleteValues(at) as SQLiteUpdateSetSource<TTable>)
    .where(and(eq(table.id, id), isNull(table.deletedAt)))
    .run();
}
