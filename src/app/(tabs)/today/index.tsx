import { useRouter } from 'expo-router';

import { listMassageRoutines } from '@/features/routines/massageRoutineDetail';
import { TodayView } from '@/features/today/TodayView';
import { EMPTY_TODAY_INPUT, greetingPeriod, summarizeToday } from '@/features/today/todaySummary';

// Habits, routine runs and check-ins arrive in phases 3-7. Until they exist
// the screen shows real zeros and empty states, never sample data.
const SUMMARY = summarizeToday(EMPTY_TODAY_INPUT);

export default function TodayScreen() {
  const router = useRouter();

  return (
    <TodayView
      summary={SUMMARY}
      greeting={greetingPeriod(new Date())}
      massageRoutines={listMassageRoutines()}
      onOpenProfile={() => router.push('/profile')}
      onOpenRoutine={(id) => router.push({ pathname: '/routine/[id]', params: { id } })}
    />
  );
}
