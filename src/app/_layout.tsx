// Initialises i18next before any screen renders.
import '@/i18n';

import { Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { DatabaseGate } from '@/db/DatabaseGate';
import { CautionCard, Screen } from '@/ui/components';
import { toNavigationTheme, useLoadBrandFont, useTheme } from '@/ui/theme';

// Keep the native splash up until the database and the fonts have settled.
SplashScreen.preventAutoHideAsync();

function DatabaseErrorScreen() {
  const { t } = useTranslation();
  return (
    <Screen>
      <CautionCard title={t('errors.database.title')} body={t('errors.database.body')} />
    </Screen>
  );
}

export default function RootLayout() {
  const theme = useTheme();
  const { t } = useTranslation();
  // A font that fails to load still settles; the app then uses the system font.
  const { settled: fontsSettled } = useLoadBrandFont();
  const [databaseSettled, setDatabaseSettled] = useState(false);
  const onDatabaseSettled = useCallback(() => setDatabaseSettled(true), []);

  useEffect(() => {
    if (fontsSettled && databaseSettled) {
      SplashScreen.hide();
    }
  }, [fontsSettled, databaseSettled]);

  return (
    <ThemeProvider value={toNavigationTheme(theme)}>
      <DatabaseGate onSettled={onDatabaseSettled} renderError={() => <DatabaseErrorScreen />}>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="(onboarding)" />
          <Stack.Screen
            name="profile"
            options={{
              headerShown: true,
              // The screen draws its own title.
              title: '',
              headerBackTitle: t('common.back'),
              headerBackButtonDisplayMode: 'minimal',
              headerShadowVisible: false,
              headerStyle: { backgroundColor: theme.colors.bgBase },
              headerTintColor: theme.colors.textPrimary,
            }}
          />
          <Stack.Screen
            name="care/index"
            options={{
              headerShown: true,
              title: '',
              headerBackTitle: t('common.back'),
              headerBackButtonDisplayMode: 'minimal',
              headerShadowVisible: false,
              headerStyle: { backgroundColor: theme.colors.bgBase },
              headerTintColor: theme.colors.textPrimary,
            }}
          />
          <Stack.Screen
            name="care/[id]"
            options={{
              headerShown: true,
              title: '',
              headerBackTitle: t('common.back'),
              headerBackButtonDisplayMode: 'minimal',
              headerShadowVisible: false,
              headerStyle: { backgroundColor: theme.colors.bgBase },
              headerTintColor: theme.colors.textPrimary,
            }}
          />
          <Stack.Screen
            name="care/custom"
            options={{
              headerShown: true,
              title: '',
              headerBackTitle: t('common.back'),
              headerBackButtonDisplayMode: 'minimal',
              headerShadowVisible: false,
              headerStyle: { backgroundColor: theme.colors.bgBase },
              headerTintColor: theme.colors.textPrimary,
            }}
          />
          <Stack.Screen
            name="treatments/index"
            options={{
              headerShown: true,
              title: '',
              headerBackTitle: t('common.back'),
              headerBackButtonDisplayMode: 'minimal',
              headerShadowVisible: false,
              headerStyle: { backgroundColor: theme.colors.bgBase },
              headerTintColor: theme.colors.textPrimary,
            }}
          />
          <Stack.Screen
            name="treatments/add"
            options={{
              headerShown: true,
              title: '',
              headerBackTitle: t('common.back'),
              headerBackButtonDisplayMode: 'minimal',
              headerShadowVisible: false,
              headerStyle: { backgroundColor: theme.colors.bgBase },
              headerTintColor: theme.colors.textPrimary,
            }}
          />
          <Stack.Screen
            name="treatments/[id]"
            options={{
              headerShown: true,
              title: '',
              headerBackTitle: t('common.back'),
              headerBackButtonDisplayMode: 'minimal',
              headerShadowVisible: false,
              headerStyle: { backgroundColor: theme.colors.bgBase },
              headerTintColor: theme.colors.textPrimary,
            }}
          />
          <Stack.Screen
            name="treatments/side-effects"
            options={{
              headerShown: true,
              title: '',
              headerBackTitle: t('common.back'),
              headerBackButtonDisplayMode: 'minimal',
              headerShadowVisible: false,
              headerStyle: { backgroundColor: theme.colors.bgBase },
              headerTintColor: theme.colors.textPrimary,
            }}
          />
          <Stack.Screen
            name="photos/index"
            options={{
              headerShown: true,
              title: '',
              headerBackTitle: t('common.back'),
              headerBackButtonDisplayMode: 'minimal',
              headerShadowVisible: false,
              headerStyle: { backgroundColor: theme.colors.bgBase },
              headerTintColor: theme.colors.textPrimary,
            }}
          />
          <Stack.Screen
            name="routine/play/[id]"
            options={{
              headerShown: true,
              title: '',
              headerBackTitle: t('common.back'),
              headerBackButtonDisplayMode: 'minimal',
              headerShadowVisible: false,
              headerStyle: { backgroundColor: theme.colors.bgBase },
              headerTintColor: theme.colors.textPrimary,
            }}
          />
        </Stack>
      </DatabaseGate>
      <StatusBar style={theme.scheme === 'dark' ? 'light' : 'dark'} />
    </ThemeProvider>
  );
}
