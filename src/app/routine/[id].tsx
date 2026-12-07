import { useLocalSearchParams, useRouter } from 'expo-router';

import {
  MassageRoutineDetailView,
  RoutineNotFoundView,
} from '@/features/routines/MassageRoutineDetailView';
import { getMassageRoutineDetail } from '@/features/routines/massageRoutineDetail';

/** Routine detail. Massage routines only for now; other kinds arrive with their phases. */
export default function RoutineDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const routine = typeof id === 'string' ? getMassageRoutineDetail(id) : null;

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/today');
    }
  };

  if (!routine) {
    return <RoutineNotFoundView onBack={goBack} />;
  }
  return <MassageRoutineDetailView routine={routine} onBack={goBack} />;
}
