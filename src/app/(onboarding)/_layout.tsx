import { Stack } from 'expo-router';

/**
 * Onboarding route group. Stub only: screens (age gate, notice, consent,
 * goals, hair profile, safety screener) arrive in phase 2 and nothing
 * navigates here yet.
 */
export default function OnboardingLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
