import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import { useEffect, useSyncExternalStore } from 'react';

/**
 * Whether Plus Jakarta Sans is registered. `Text` reads this: when false it
 * uses the system font with `fontWeight`, which is also what tests see.
 */
let brandFontReady = false;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function setBrandFontReady(value: boolean): void {
  if (brandFontReady !== value) {
    brandFontReady = value;
    listeners.forEach((listener) => listener());
  }
}

export function useBrandFontReady(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => brandFontReady,
    () => false,
  );
}

/**
 * Loads the brand font. Call once in the root layout. `settled` turns true
 * when loading has finished either way; on failure the app keeps the system
 * font rather than blocking.
 */
export function useLoadBrandFont(): { settled: boolean } {
  const [loaded, error] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
  });

  useEffect(() => {
    setBrandFontReady(loaded);
  }, [loaded]);

  return { settled: loaded || error !== null };
}
