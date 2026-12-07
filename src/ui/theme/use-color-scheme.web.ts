import { useSyncExternalStore } from 'react';
import { useColorScheme as useSystemColorScheme } from 'react-native';

import type { ColorScheme } from './tokens';

const subscribe = () => () => {};

/**
 * Web pages are statically rendered without knowing the visitor's scheme, so
 * the first client render must match the server (light) and only then switch.
 */
export function useColorScheme(): ColorScheme {
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  );
  const scheme = useSystemColorScheme();
  return hydrated && scheme === 'dark' ? 'dark' : 'light';
}
