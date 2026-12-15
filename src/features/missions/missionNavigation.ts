import type { useRouter } from 'expo-router';

import { listMassageRoutines } from '@/features/routines/massageRoutineDetail';

import type { Mission } from './missionsLogic';

type Router = Pick<ReturnType<typeof useRouter>, 'push' | 'navigate'>;

/** Takes the user to where a mission can be done. */
export function openMission(router: Router, mission: Mission) {
  switch (mission.action) {
    case 'today':
      router.navigate('/today');
      return;
    case 'add_habit':
      router.navigate({ pathname: '/today', params: { addHabit: '1' } });
      return;
    case 'massage': {
      const first = listMassageRoutines()[0];
      if (first) {
        router.push({ pathname: '/routine/[id]', params: { id: first.id } });
      } else {
        router.navigate('/today');
      }
      return;
    }
    case 'calm':
      router.navigate('/calm');
      return;
    case 'photos':
      router.push('/photos');
      return;
    case 'assessment':
      router.push('/assessment');
      return;
    case 'treatment_setup':
      router.push('/treatments/add');
      return;
  }
}
