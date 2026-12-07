import { useEffect, type ReactNode } from 'react';

type Props = {
  children: ReactNode;
  renderError: (error: Error) => ReactNode;
  onSettled?: () => void;
};

/**
 * Web is not a shipping target and has no SQLite setup, so the gate is a
 * pass-through there. It exists so the route tree can still be bundled for web.
 */
export function DatabaseGate({ children, onSettled }: Props) {
  useEffect(() => {
    onSettled?.();
  }, [onSettled]);

  return children;
}
