import { render, waitFor } from '@testing-library/react-native';
import { createElement, useEffect } from 'react';

import { initialAppSnapshot, useAppStore } from '@/data/appStore';
import { DatabaseGate } from '@/db/DatabaseGate';

jest.mock('@/db/client', () => ({
  db: {},
  useDatabaseMigrations: () => ({ success: true, error: undefined }),
}));
jest.mock('@/data/sqliteRepository', () => ({
  connectStoreToSqlite: () => {
    const { useAppStore: mockStore } = jest.requireActual('@/data/appStore');
    const { onboarding } = mockStore.getState();
    mockStore.setState({ onboarding: { ...onboarding, completed: true } });
    return () => {};
  },
}));

it('loads saved data before any screen effect runs', async () => {
  useAppStore.setState(initialAppSnapshot());
  const seen: boolean[] = [];
  function Child() {
    useEffect(() => {
      seen.push(useAppStore.getState().onboarding.completed);
    }, []);
    return null;
  }
  const onSettled = jest.fn();
  await render(
    createElement(DatabaseGate, { renderError: () => null, onSettled, children: createElement(Child) })
  );
  await waitFor(() => expect(onSettled).toHaveBeenCalled());
  // A returning user must never look like a new one, or they are sent to onboarding.
  expect(seen).toEqual([true]);
});
