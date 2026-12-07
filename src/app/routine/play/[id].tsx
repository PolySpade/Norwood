import { useLocalSearchParams, useRouter } from 'expo-router';

import { MassagePlayerView } from '@/features/routines/MassagePlayerView';

export default function MassagePlayerScreen() {
  const { id } = useLocalSearchParams<{ id?: string | string[] }>();
  const router = useRouter();
  const routineId = typeof id === 'string' ? id : '';

  return (
    <MassagePlayerView
      routineId={routineId}
      onExit={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/today'))}
    />
  );
}
