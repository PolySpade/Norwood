import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import '@/i18n';
import TodayScreen from '@/app/(tabs)/today/index';
import { getContent } from '@/content';
import { listMassageRoutines } from '@/features/routines/massageRoutineDetail';
import { TodayView } from '@/features/today/TodayView';
import { EMPTY_TODAY_INPUT, summarizeToday } from '@/features/today/todaySummary';

const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, navigate: mockPush, setParams: jest.fn() }),
  useLocalSearchParams: () => ({}),
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function withSafeArea(element: ReactElement) {
  return <SafeAreaProvider initialMetrics={METRICS}>{element}</SafeAreaProvider>;
}

const POPULATED = summarizeToday({
  routinesPlanned: 4,
  routinesDone: 1,
  massageMinutesPlanned: 20,
  massageMinutesDone: 12,
  checkInsPlanned: 2,
  checkInsDone: 1,
  timeline: [
    { id: 'evening', title: 'Evening check-in', kind: 'checkin', minutesOfDay: 21 * 60, done: false },
    { id: 'massage', title: 'Daily 4', kind: 'massage', minutesOfDay: 8 * 60 + 30, done: false },
    { id: 'morning', title: 'Morning check-in', kind: 'checkin', minutesOfDay: 7 * 60, done: true },
  ],
});

beforeEach(() => {
  mockPush.mockClear();
});

describe('Today screen (real, empty data)', () => {
  it('shows zeros and honest empty states, with no timeline rows', async () => {
    await render(withSafeArea(<TodayScreen />));

    expect(screen.getByText('No routines set up yet.')).toBeTruthy();
    expect(screen.getByText('Nothing scheduled yet.')).toBeTruthy();
    expect(screen.queryByTestId(/^today-up-next-(?!card)/)).toBeNull();

    for (const label of ['Routines done: 0', 'Massage minutes: 0', 'Check-ins: 0']) {
      expect(screen.getAllByLabelText(label).length).toBeGreaterThan(0);
    }
    expect(screen.getByTestId('today-progress-bar').props.accessibilityValue).toMatchObject({
      min: 0,
      max: 100,
      now: 0,
    });
    // No percentage is claimed when nothing is planned.
    expect(screen.queryByText(/%/)).toBeNull();
  });

  it('greets by time of day without a name', async () => {
    await render(withSafeArea(<TodayScreen />));
    expect(screen.getByText(/^Good (morning|afternoon|evening)$/)).toBeTruthy();
  });

  it('opens Profile from the header avatar', async () => {
    await render(withSafeArea(<TodayScreen />));
    fireEvent.press(screen.getByLabelText('Open profile'));
    expect(mockPush).toHaveBeenCalledWith('/profile');
  });

  it('lists the massage routines from the database and opens one', async () => {
    await render(withSafeArea(<TodayScreen />));
    const routines = getContent().massage.routines;
    for (const routine of routines) {
      expect(screen.getByText(routine.name)).toBeTruthy();
      expect(screen.getByText(`${routine.minutes} min · ${routine.frequency}`)).toBeTruthy();
    }
    fireEvent.press(screen.getByTestId('today-massage-daily_4'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/routine/[id]', params: { id: 'daily_4' } });
  });
});

describe('TodayView (populated summary)', () => {
  const renderPopulated = (onOpenTimelineItem?: (id: string) => void) =>
    render(
      withSafeArea(
        <TodayView
          summary={POPULATED}
          greeting="morning"
          massageRoutines={listMassageRoutines()}
          onOpenProfile={jest.fn()}
          onOpenRoutine={jest.fn()}
          onOpenTimelineItem={onOpenTimelineItem}
        />
      )
    );

  it('shows progress, the percentage and the count', async () => {
    await renderPopulated();
    expect(screen.getByText('Good morning')).toBeTruthy();
    expect(screen.getByText('25%')).toBeTruthy();
    expect(screen.getByText('1 of 4 done')).toBeTruthy();
    expect(screen.getByTestId('today-progress-bar').props.accessibilityValue).toMatchObject({
      now: 25,
    });
    expect(screen.getByLabelText('Routines completed today: 1 of 4')).toBeTruthy();
  });

  it('gives each stat and each ring a text summary', async () => {
    await renderPopulated();
    for (const label of ['Routines done: 1 of 4', 'Massage minutes: 12 of 20', 'Check-ins: 1 of 2']) {
      expect(screen.getAllByLabelText(label).length).toBeGreaterThan(0);
    }
    expect(screen.getByText('/ 20')).toBeTruthy();
  });

  it('lists unfinished timeline items in time order, with a time', async () => {
    const onOpen = jest.fn();
    await renderPopulated(onOpen);

    expect(screen.queryByTestId('today-up-next-morning')).toBeNull();
    const massage = screen.getByTestId('today-up-next-massage');
    const evening = screen.getByTestId('today-up-next-evening');
    expect(massage.props.accessibilityLabel).toMatch(/^Daily 4, .*8:30/);
    expect(evening.props.accessibilityLabel).toMatch(/^Evening check-in, /);
    expect(screen.queryByText('Nothing scheduled yet.')).toBeNull();

    fireEvent.press(massage);
    expect(onOpen).toHaveBeenCalledWith('massage');
  });
});

describe('Today summary used by the real screen', () => {
  it('is the empty summary', () => {
    expect(summarizeToday(EMPTY_TODAY_INPUT).isEmpty).toBe(true);
  });
});
