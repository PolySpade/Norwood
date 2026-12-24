import { useEffect, useState, type ReactNode } from 'react';

import { connectStoreToSqlite } from '@/data/sqliteRepository';
import { db, useDatabaseMigrations } from './client';

type Props = {
  children: ReactNode;
  /** Rendered if migrations fail. The app must not read the database then. */
  renderError: (error: Error) => ReactNode;
  /** Called once the saved data is loaded, or loading it has failed. */
  onSettled?: () => void;
};

/**
 * Opens the on-device SQLite database, applies pending Drizzle migrations,
 * connects `useAppStore` to SQLite with write-through persistence, and only
 * then renders the app. Native only; see DatabaseGate.web.tsx.
 */
export function DatabaseGate({ children, renderError, onSettled }: Props) {
  const { success, error } = useDatabaseMigrations();
  const [connected, setConnected] = useState(false);
  const settled = connected || error !== undefined;

  useEffect(() => {
    if (!success) return;
    const disconnect = connectStoreToSqlite(db);
    // Children wait for this: their effects run before this one, so rendering
    // them on `success` would let them act on an empty store.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time load before first render of the app
    setConnected(true);
    return disconnect;
  }, [success]);

  useEffect(() => {
    if (settled) {
      onSettled?.();
    }
  }, [settled, onSettled]);

  if (error) {
    return renderError(error);
  }
  return connected ? children : null;
}
