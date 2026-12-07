import { useEffect, type ReactNode } from 'react';

import { connectStoreToSqlite } from '@/data/sqliteRepository';
import { db, useDatabaseMigrations } from './client';

type Props = {
  children: ReactNode;
  /** Rendered if migrations fail. The app must not read the database then. */
  renderError: (error: Error) => ReactNode;
  /** Called once migrations have finished, successfully or not. */
  onSettled?: () => void;
};

/**
 * Opens the on-device SQLite database, applies pending Drizzle migrations,
 * connects `useAppStore` to SQLite with write-through persistence, and only
 * then renders the app. Native only; see DatabaseGate.web.tsx.
 */
export function DatabaseGate({ children, renderError, onSettled }: Props) {
  const { success, error } = useDatabaseMigrations();
  const settled = success || error !== undefined;

  useEffect(() => {
    if (!success) return;
    return connectStoreToSqlite(db);
  }, [success]);

  useEffect(() => {
    if (settled) {
      onSettled?.();
    }
  }, [settled, onSettled]);

  if (error) {
    return renderError(error);
  }
  return success ? children : null;
}
