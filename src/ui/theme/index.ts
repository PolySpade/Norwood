import { DarkTheme, DefaultTheme } from 'expo-router';

import { themes, type Theme } from './tokens';
import { useColorScheme } from './use-color-scheme';

export * from './tokens';
export { useColorScheme };
export { useBrandFontReady, useLoadBrandFont } from './fonts';

/** The active theme, following the system light/dark setting. */
export function useTheme(): Theme {
  return themes[useColorScheme()];
}

/** Maps our tokens onto the navigation theme so headers and tab bars match. */
export function toNavigationTheme(theme: Theme): typeof DefaultTheme {
  const base = theme.scheme === 'dark' ? DarkTheme : DefaultTheme;
  return {
    ...base,
    colors: {
      ...base.colors,
      primary: theme.colors.accentText,
      background: theme.colors.bgBase,
      card: theme.colors.bgBase,
      text: theme.colors.textPrimary,
      border: theme.colors.divider,
      // `notification` (badge colour) deliberately uses the accent, not an alarm red.
      notification: theme.colors.accentText,
    },
  };
}
