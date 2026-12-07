import { useColorScheme as useSystemColorScheme } from 'react-native';

import type { ColorScheme } from './tokens';

/** The system colour scheme, defaulting to light when the system has no preference. */
export function useColorScheme(): ColorScheme {
  return useSystemColorScheme() === 'dark' ? 'dark' : 'light';
}
