import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { BottomTabBarProps as RouterTabBarProps } from 'expo-router/js-tabs';
import { BookOpen, CalendarCheck } from '@/ui/icons';
import type { ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import '@/i18n';
import { AddSheet } from '@/ui/navigation/AddSheet';
import { BottomTabBar, type TabBarItem } from '@/ui/navigation/BottomTabBar';
import { RouterTabBar } from '@/ui/navigation/RouterTabBar';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function withSafeArea(element: ReactElement) {
  return <SafeAreaProvider initialMetrics={METRICS}>{element}</SafeAreaProvider>;
}

const ROW_IDS = ['routine', 'checkin', 'photos', 'treatment'].map((id) => `add-sheet-row-${id}`);

describe('BottomTabBar', () => {
  const makeItems = (): TabBarItem[] => [
    { key: 'today', label: 'Today', icon: CalendarCheck, selected: true, onPress: jest.fn() },
    { key: 'learn', label: 'Learn', icon: BookOpen, selected: false, onPress: jest.fn() },
  ];

  it('renders a tab list with labels and the selected state', async () => {
    await render(
      <BottomTabBar items={makeItems()} onAddPress={jest.fn()} addLabel="Add" listLabel="Main sections" />
    );

    // The list itself is not one accessible element (that would swallow the tabs),
    // so it is checked by its role prop, not by a role query.
    expect(screen.getByTestId('bottom-tab-bar').props.accessibilityRole).toBe('tablist');
    expect(screen.getByText('Today')).toBeTruthy();
    expect(screen.getByText('Learn')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Today' }).props.accessibilityState).toEqual({
      selected: true,
    });
    expect(screen.getByRole('tab', { name: 'Learn' }).props.accessibilityState).toEqual({
      selected: false,
    });
  });

  it('marks the selected tab with an indicator, not colour alone', async () => {
    await render(
      <BottomTabBar items={makeItems()} onAddPress={jest.fn()} addLabel="Add" listLabel="Main sections" />
    );
    expect(screen.getByTestId('tab-today-indicator')).toBeTruthy();
    expect(screen.queryByTestId('tab-learn-indicator')).toBeNull();
  });

  it('puts the add button between the tabs and calls its handler', async () => {
    const onAddPress = jest.fn();
    const items = makeItems();
    await render(
      <BottomTabBar items={items} onAddPress={onAddPress} addLabel="Add" listLabel="Main sections" />
    );

    const order = screen
      .getAllByTestId(/^tab-(today|learn|add)$/)
      .map((node) => node.props.testID);
    expect(order).toEqual(['tab-today', 'tab-add', 'tab-learn']);

    await fireEvent.press(screen.getByRole('button', { name: 'Add' }));
    expect(onAddPress).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByRole('tab', { name: 'Learn' }));
    expect(items[1].onPress).toHaveBeenCalledTimes(1);
  });
});

describe('AddSheet', () => {
  it('shows nothing while closed', async () => {
    await render(withSafeArea(<AddSheet visible={false} onClose={jest.fn()} />));
    expect(screen.queryByTestId('add-sheet')).toBeNull();
  });

  it('lists the four actions and invokes onSelectAction when pressed', async () => {
    const onClose = jest.fn();
    const onSelectAction = jest.fn();
    await render(
      withSafeArea(<AddSheet visible onClose={onClose} onSelectAction={onSelectAction} />)
    );

    for (const title of ['Start a routine', 'Log a check-in', 'Take photos', 'Add a treatment']) {
      expect(screen.getByText(title)).toBeTruthy();
    }
    for (const id of ROW_IDS) {
      const row = screen.getByTestId(id);
      expect(row.props.accessibilityRole).toBe('button');
    }
    await fireEvent.press(screen.getByTestId('add-sheet-row-photos'));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onSelectAction).toHaveBeenCalledWith('photos');
  });

  it('traps screen-reader focus inside the sheet', async () => {
    await render(withSafeArea(<AddSheet visible onClose={jest.fn()} />));
    expect(screen.getByTestId('add-sheet').props.accessibilityViewIsModal).toBe(true);
  });

  it.each(['add-sheet-close', 'add-sheet-scrim'])('closes from %s', async (testID) => {
    const onClose = jest.fn();
    await render(withSafeArea(<AddSheet visible onClose={onClose} />));
    // The scrim fades in from transparent, which the query treats as hidden.
    await fireEvent.press(screen.getByTestId(testID, { includeHiddenElements: true }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });
});

describe('RouterTabBar', () => {
  function makeProps(index: number) {
    const names = ['today', 'progress', 'calm', 'learn'];
    const titles = ['Today', 'Progress', 'Calm', 'Learn'];
    const routes = names.map((name) => ({ key: `${name}-key`, name }));
    const descriptors = Object.fromEntries(
      routes.map((route, i) => [route.key, { options: { title: titles[i] } }])
    );
    const emit = jest.fn(() => ({ defaultPrevented: false }));
    const navigateToTab = jest.fn();
    const props = {
      state: { index, routes },
      descriptors,
      emitter: { emit },
      navigateToTab,
      insets: METRICS.insets,
    } as unknown as RouterTabBarProps;
    return { props, emit, navigateToTab };
  }

  it('shows the four tabs in order around the add button', async () => {
    const { props } = makeProps(0);
    await render(withSafeArea(<RouterTabBar {...props} />));

    const order = screen
      .getAllByTestId(/^tab-(today|progress|calm|learn|add)$/)
      .map((node) => node.props.testID);
    expect(order).toEqual(['tab-today', 'tab-progress', 'tab-add', 'tab-calm', 'tab-learn']);
    expect(screen.getByRole('tab', { name: 'Today' }).props.accessibilityState).toEqual({
      selected: true,
    });
  });

  it('navigates to an unselected tab and not to the selected one', async () => {
    const { props, emit, navigateToTab } = makeProps(0);
    await render(withSafeArea(<RouterTabBar {...props} />));

    await fireEvent.press(screen.getByRole('tab', { name: 'Calm' }));
    expect(emit).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'tabPress', target: 'calm-key' })
    );
    expect(navigateToTab).toHaveBeenCalledWith('calm-key');

    await fireEvent.press(screen.getByRole('tab', { name: 'Today' }));
    expect(navigateToTab).toHaveBeenCalledTimes(1);
  });

  it('opens the add sheet from the add button and closes it again', async () => {
    const { props } = makeProps(0);
    await render(withSafeArea(<RouterTabBar {...props} />));

    expect(screen.queryByTestId('add-sheet')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByTestId('add-sheet')).toBeTruthy();
    expect(screen.getByText('Start a routine')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('add-sheet-close'));
    await waitFor(() => expect(screen.queryByTestId('add-sheet')).toBeNull());
  });
});
