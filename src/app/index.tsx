import { Redirect } from 'expo-router';

import { useAppStore } from '@/data/appStore';

/** Opens onboarding on first launch, or Today once setup is completed. */
export default function Index() {
  const onboardingCompleted = useAppStore((s) => s.onboarding.completed);
  return <Redirect href={onboardingCompleted ? '/today' : '/(onboarding)'} />;
}
