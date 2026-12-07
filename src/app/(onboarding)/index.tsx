import { useRouter } from 'expo-router';

import { OnboardingFlow } from '@/features/onboarding/OnboardingFlow';

export default function OnboardingScreen() {
  const router = useRouter();
  return (
    <OnboardingFlow
      onComplete={(selectedTreatments) => {
        if (selectedTreatments.length > 0) {
          router.replace('/treatments/add');
        } else {
          router.replace('/(tabs)/today');
        }
      }}
    />
  );
}
