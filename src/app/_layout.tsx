// Initialises i18next before any screen renders.
import { applyLanguagePreference } from '@/i18n';

import { Stack, ThemeProvider, useRouter, useSegments, type Href } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform } from 'react-native';

import { useAppStore } from '@/data/appStore';
import { DatabaseGate } from '@/db/DatabaseGate';
import { configureRevenueCatBillingFromEnv } from '@/features/entitlements/revenueCatBilling';
import { SubscriptionSync } from '@/features/entitlements/subscriptionSync';
import { expoNotificationAdapter } from '@/features/habits/expoNotifications';
import { ReminderActionsHost } from '@/features/habits/ReminderActionsHost';
import { setNotificationAdapter } from '@/features/habits/reminders';
import { registerAvailableNativeHealthBridges } from '@/features/health/nativeHealthBridges';
import { expoEncryptedPhotoStorageAdapter } from '@/features/photos/encryptedPhotoStorage';
import { setPhotoStorageAdapter } from '@/features/photos/photoLogic';
import { AppLockGate } from '@/features/privacy/AppLockGate';
import { CautionCard, Screen } from '@/ui/components';
import { HeaderBackFallback } from '@/ui/navigation/backNavigation';
import { toNavigationTheme, useLoadBrandFont, useTheme } from '@/ui/theme';

// Register native hardware adapters once at app startup.
setNotificationAdapter(expoNotificationAdapter);
setPhotoStorageAdapter(expoEncryptedPhotoStorageAdapter);
registerAvailableNativeHealthBridges();
configureRevenueCatBillingFromEnv();

// Keep the native splash up until the database and the fonts have settled.
SplashScreen.preventAutoHideAsync();

/**
 * Stack screens that show the header, each with the screen its back button
 * leads to when there is no history to go back through.
 */
const HEADER_SCREENS: { name: string; parent: Href }[] = [
  { name: 'profile', parent: '/today' },
  { name: 'missions', parent: '/today' },
  { name: 'assessment/index', parent: '/progress' },
  { name: 'care/index', parent: '/today' },
  { name: 'care/[id]', parent: '/care' },
  { name: 'care/custom', parent: '/care' },
  { name: 'treatments/index', parent: '/today' },
  { name: 'treatments/add', parent: '/treatments' },
  { name: 'treatments/[id]', parent: '/treatments' },
  { name: 'treatments/side-effects', parent: '/treatments' },
  { name: 'photos/index', parent: '/progress' },
  { name: 'routine/play/[id]', parent: '/today' },
];

/**
 * Sends anyone who has not finished onboarding back to it. Without this, a
 * direct link or a page reload on web opens a screen with the age check, the
 * notice and the consents skipped. Rendered inside `DatabaseGate`, so the
 * saved onboarding state has loaded before it runs.
 */
function OnboardingGuard() {
  const router = useRouter();
  const segments = useSegments();
  const onboardingCompleted = useAppStore((s) => s.onboarding.completed);
  const firstSegment: string | undefined = segments[0];
  // No segments is the index route, which redirects on its own.
  const outsideOnboarding = firstSegment !== undefined && firstSegment !== '(onboarding)';

  useEffect(() => {
    if (!onboardingCompleted && outsideOnboarding) {
      router.replace('/(onboarding)');
    }
  }, [onboardingCompleted, outsideOnboarding, router]);

  return null;
}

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
  const language = useAppStore((s) => s.language);
  // A font that fails to load still settles; the app then uses the system font.
  const { settled: fontsSettled } = useLoadBrandFont();
  const [databaseSettled, setDatabaseSettled] = useState(false);
  const onDatabaseSettled = useCallback(() => setDatabaseSettled(true), []);

  useEffect(() => {
    if (fontsSettled && databaseSettled) {
      SplashScreen.hide();
    }
  }, [fontsSettled, databaseSettled]);

  useEffect(() => {
    applyLanguagePreference(language);
  }, [language]);

  return (
    <ThemeProvider value={toNavigationTheme(theme)}>
      <DatabaseGate onSettled={onDatabaseSettled} renderError={() => <DatabaseErrorScreen />}>
        <SubscriptionSync />
        <AppLockGate>
          <OnboardingGuard />
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="(onboarding)" />
            {HEADER_SCREENS.map(({ name, parent }) => (
              <Stack.Screen
                key={name}
                name={name}
                options={({ navigation }) => ({
                  headerShown: true,
                  // The screen draws its own title.
                  title: '',
                  headerBackTitle: t('common.back'),
                  headerBackButtonDisplayMode: 'minimal',
                  headerShadowVisible: false,
                  headerStyle: { backgroundColor: theme.colors.bgBase },
                  headerTintColor: theme.colors.textPrimary,
                  // The navigator draws no back button on web, nor on a screen
                  // with nothing beneath it (page reload, deep link), so draw
                  // one that falls back to the parent screen.
                  ...(Platform.OS !== 'web' && navigation.canGoBack()
                    ? null
                    : { headerLeft: () => <HeaderBackFallback fallback={parent} /> }),
                })}
              />
            ))}
          </Stack>
        </AppLockGate>
        <ReminderActionsHost />
      </DatabaseGate>
      <StatusBar style={theme.scheme === 'dark' ? 'light' : 'dark'} />
    </ThemeProvider>
  );
}
