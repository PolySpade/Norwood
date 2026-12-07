import { useEffect, type ReactNode } from 'react';

import { useDatabaseMigrations } from './client';

type Props = {
  children: ReactNode;
  /** Rendered if migrations fail. The app must not read the database then. */
  renderError: (error: Error) => ReactNode;
  /** Called once migrations have finished, successfully or not. */
  onSettled?: () => void;
};

/**
 * Opens the on-device database, applies pending migrations and only then
 * renders the app. Native only; see DatabaseGate.web.tsx.
 */
export function DatabaseGate({ children, renderError, onSettled }: Props) {
  const { success, error } = useDatabaseMigrations();
  const settled = success || error !== undefined;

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
