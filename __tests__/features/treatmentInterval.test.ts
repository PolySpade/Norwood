import { fireEvent, render, screen } from '@testing-library/react-native';
import { createElement, type ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import '@/i18n';
import TreatmentDetailScreen from '@/app/treatments/[id]';
import AddTreatmentScreen from '@/app/treatments/add';
import { initialAppSnapshot, useAppStore } from '@/data/appStore';
import { formatDay } from '@/ui/format';
import { toLocalDate } from '@/db/helpers';
import { addDays } from '@/features/habits/streaks';

let mockId = '';
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), dismissTo: jest.fn(), back: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => ({ id: mockId }),
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};
const show = (element: ReactElement) =>
  render(createElement(SafeAreaProvider, { initialMetrics: METRICS }, element));

beforeEach(() => useAppStore.setState(initialAppSnapshot()));

it('saves the chosen interval, refuses out-of-range numbers and shows the next date', async () => {
  const add = await show(createElement(AddTreatmentScreen));
  await fireEvent.press(screen.getByTestId('preset-pick-generic_every_n_days'));

  for (const bad of ['', '1', '181']) {
    await fireEvent.changeText(screen.getByTestId('interval-days-input'), bad);
    await fireEvent.press(screen.getByTestId('treatment-save-button'));
    expect(useAppStore.getState().treatments).toHaveLength(0);
  }
  await fireEvent.press(screen.getByTestId('interval-days-14'));
  expect(screen.getByTestId('interval-days-input').props.value).toBe('14');
  await fireEvent.changeText(screen.getByTestId('interval-days-input'), '10');
  await fireEvent.press(screen.getByTestId('treatment-save-button'));

  const treatment = useAppStore.getState().treatments[0]!;
  expect(treatment.schedule).toMatchObject({ kind: 'every_n_days', intervalDays: 10 });
  await add.unmount();

  mockId = treatment.id;
  useAppStore.getState().logTreatmentTaken(treatment.id);
  await show(createElement(TreatmentDetailScreen));
  expect(screen.getByTestId('treatment-interval-summary').props.children).toBe(
    `Every 10 days. Next due: ${formatDay(addDays(toLocalDate(new Date()), 10), 'en')}.`
  );
});
