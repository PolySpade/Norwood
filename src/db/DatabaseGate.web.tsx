import { useEffect, useState, type ReactNode } from 'react';

import { useAppStore } from '@/data/appStore';

type Props = {
  children: ReactNode;
  renderError: (error: Error) => ReactNode;
  onSettled?: () => void;
};

const STORAGE_KEY = 'app-preview-snapshot-v1';
const SAVE_DELAY_MS = 400;

/**
 * Web is not a shipping target and has no SQLite setup. So that the browser
 * preview survives a page reload, the store is kept in `localStorage` instead:
 * restored once before the app renders, then saved after each change.
 * Unencrypted and for development preview only.
 */
export function DatabaseGate({ children, onSettled }: Props) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const saved = globalThis.localStorage?.getItem(STORAGE_KEY);
      if (saved) useAppStore.getState().restoreSnapshot(JSON.parse(saved));
    } catch {
      // Unreadable or blocked storage: start from a clean state.
    }

    let timer: ReturnType<typeof setTimeout> | null = null;
    const save = () => {
      timer = null;
      try {
        globalThis.localStorage?.setItem(
          STORAGE_KEY,
          JSON.stringify(useAppStore.getState().exportSnapshot())
        );
      } catch {
        // Storage full or blocked: the preview simply does not persist.
      }
    };
    const unsubscribe = useAppStore.subscribe(() => {
      if (timer === null) timer = setTimeout(save, SAVE_DELAY_MS);
    });

    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time restore before first render of the app
    setReady(true);
    onSettled?.();

    return () => {
      unsubscribe();
      if (timer !== null) {
        clearTimeout(timer);
        save();
      }
    };
  }, [onSettled]);

  return ready ? children : null;
}
