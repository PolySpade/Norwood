import { useRouter } from 'expo-router';

import { OnboardingFlow } from '@/features/onboarding/OnboardingFlow';

export default function OnboardingScreen() {
  const router = useRouter();
  return (
    <OnboardingFlow
      onComplete={(selectedTreatments) => {
        // Today always sits beneath treatment setup, so its back button has
        // somewhere to go.
        router.replace('/(tabs)/today');
        if (selectedTreatments.length > 0) {
          router.push('/treatments/add');
        }
      }}
    />
  );
}
