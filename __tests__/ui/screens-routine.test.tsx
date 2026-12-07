import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import '@/i18n';
import RoutineDetailScreen from '@/app/routine/[id]';
import { getContent } from '@/content';

const mockBack = jest.fn();
const mockReplace = jest.fn();
let mockCanGoBack = true;
let mockParams: { id?: string | string[] } = { id: 'daily_4' };

jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, replace: mockReplace, canGoBack: () => mockCanGoBack }),
  useLocalSearchParams: () => mockParams,
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function withSafeArea(element: ReactElement) {
  return <SafeAreaProvider initialMetrics={METRICS}>{element}</SafeAreaProvider>;
}

const content = getContent();
const routineById = (id: string) => {
  const routine = content.massage.routines.find((entry) => entry.id === id);
  if (!routine) throw new Error(`No routine ${id} in the database`);
  return routine;
};

/** All text currently on screen, joined. */
function visibleText(): string {
  return screen
    .getAllByText(/.*/)
    .map((node) => {
      const children = node.props.children;
      return Array.isArray(children) ? children.join('') : String(children ?? '');
    })
    .join('\n');
}

beforeEach(() => {
  mockBack.mockClear();
  mockReplace.mockClear();
  mockCanGoBack = true;
  mockParams = { id: 'daily_4' };
});

describe('Routine detail: daily_4', () => {
  const routine = routineById('daily_4');

  it('shows the name, summary and the fidelity note in plain view', async () => {
    await render(withSafeArea(<RoutineDetailScreen />));
    expect(screen.getByText(routine.name)).toBeTruthy();
    expect(screen.getByText(content.massage.honest_summary)).toBeTruthy();
    expect(screen.getByTestId('routine-fidelity').props.children).toBe(routine.fidelity);
  });

  it('shows length, frequency and the evidence grade with its meaning', async () => {
    await render(withSafeArea(<RoutineDetailScreen />));
    const intervention = content.interventions.find((entry) => entry.id === 'scalp_massage');
    if (!intervention) throw new Error('scalp_massage missing');
    const meaning = content.meta.grade_scale[intervention.grade];

    expect(screen.getByLabelText('Length: 4 min')).toBeTruthy();
    expect(screen.getByLabelText(`Frequency: ${routine.frequency}`)).toBeTruthy();
    expect(screen.getByLabelText(`Evidence grade: ${intervention.grade}`)).toBeTruthy();
    expect(
      screen.getByTestId('routine-grade').props.accessibilityLabel
    ).toBe(`Evidence grade ${intervention.grade}: ${meaning}`);
    expect(screen.getByText(meaning, { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByTestId('grade-badge', { includeHiddenElements: true })).toBeTruthy();
  });

  it('lists the steps with database labels and formatted durations', async () => {
    await render(withSafeArea(<RoutineDetailScreen />));
    expect(screen.getAllByTestId(/^routine-step-\d+$/)).toHaveLength(routine.steps.length);
    for (const label of ['Hairline and temples', 'Top and crown', 'Sides and back']) {
      expect(screen.getByText(label)).toBeTruthy();
    }
    expect(screen.getAllByText('1 min 20 sec')).toHaveLength(3);
    expect(screen.getByText('3 steps')).toBeTruthy();
  });

  it('marks the evidence row and the start button as not built yet', async () => {
    await render(withSafeArea(<RoutineDetailScreen />));

    const start = screen.getByTestId('routine-start');
    expect(start.props.accessibilityState).toMatchObject({ disabled: true });
    expect(start.props.accessibilityHint).toBe('Not built yet');

    const evidence = screen.getByTestId('routine-evidence-row');
    expect(evidence.props.accessibilityLabel).toBe('About the evidence. Not built yet.');
    expect(evidence.props.onPress).toBeUndefined();
    expect(screen.getAllByText('Not built yet').length).toBeGreaterThanOrEqual(2);
  });

  it('goes back from the hero header', async () => {
    await render(withSafeArea(<RoutineDetailScreen />));
    fireEvent.press(screen.getByLabelText('Back'));
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  it('falls back to Today when there is nothing to go back to', async () => {
    mockCanGoBack = false;
    await render(withSafeArea(<RoutineDetailScreen />));
    fireEvent.press(screen.getByLabelText('Back'));
    expect(mockReplace).toHaveBeenCalledWith('/today');
  });
});

describe.each(content.massage.routines.map((routine) => routine.id))('Routine detail: %s', (id) => {
  it('renders without force numbers, brands, flagged or internal text', async () => {
    mockParams = { id };
    await render(withSafeArea(<RoutineDetailScreen />));
    const text = visibleText();

    expect(text).toContain(routineById(id).name);
    expect(text).not.toMatch(/\brpm\b|panasonic|\blb\b|redness/i);
    for (const hidden of content.massage.do_not_massage.draft_list) {
      expect(text).not.toContain(hidden);
    }
    for (const study of content.massage.studies) {
      expect(text).not.toContain(study.what_was_done);
      if (study.study_forces) expect(text).not.toContain(study.study_forces);
    }
    expect(text).not.toContain(content.massage.pressure_guidance_for_app);
    const deviceOption = routineById(id).device_option;
    if (deviceOption) expect(text).not.toContain(deviceOption);
  });
});

describe('Routine detail: steps without a database label', () => {
  it('uses a neutral step number', async () => {
    mockParams = { id: 'ssm_starter' };
    await render(withSafeArea(<RoutineDetailScreen />));
    expect(screen.getByText('Warm-up')).toBeTruthy();
    for (const label of ['Step 2', 'Step 3', 'Step 4']) {
      expect(screen.getByText(label)).toBeTruthy();
    }
    expect(screen.getByText('1 min 30 sec')).toBeTruthy();
    expect(screen.getAllByText('3 min')).toHaveLength(2);
  });
});

describe('Routine detail: unknown id', () => {
  it.each([{ id: 'does-not-exist' }, {}, { id: ['a', 'b'] }])('shows a calm not-found state for %j', async (params) => {
    mockParams = params;
    await render(withSafeArea(<RoutineDetailScreen />));
    expect(screen.getByText('Routine not found')).toBeTruthy();
    expect(screen.queryByTestId('routine-detail')).toBeNull();
    fireEvent.press(screen.getByTestId('routine-not-found-back'));
    expect(mockBack).toHaveBeenCalledTimes(1);
  });
});
