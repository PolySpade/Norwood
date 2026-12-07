import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo } from 'react';

import { useAppStore } from '@/data/appStore';
import { toLocalDate } from '@/db/helpers';
import {
  MassageRoutineDetailView,
  RoutineNotFoundView,
} from '@/features/routines/MassageRoutineDetailView';
import { summarizeMassageTracking } from '@/features/routines/massagePlayer';
import { getMassageRoutineDetail } from '@/features/routines/massageRoutineDetail';

export default function RoutineDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const routine = typeof id === 'string' ? getMassageRoutineDetail(id) : null;
  const routineRuns = useAppStore((s) => s.routineRuns);

  const tracking = useMemo(() => {
    const completed = routineRuns
      .filter((r) => r.routineKind === 'massage' && r.status === 'completed')
      .map((r) => ({ localDate: r.localDate, durationSeconds: r.durationSeconds }));
    return summarizeMassageTracking(completed, toLocalDate(new Date()));
  }, [routineRuns]);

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
  return (
    <MassageRoutineDetailView
      routine={routine}
      tracking={tracking}
      onStart={() => router.push({ pathname: '/routine/play/[id]', params: { id: routine.id } })}
      onBack={goBack}
    />
  );
}
