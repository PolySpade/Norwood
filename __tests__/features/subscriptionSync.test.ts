import { AppState, type AppStateStatus } from 'react-native';
import { render, waitFor } from '@testing-library/react-native';
import { createElement } from 'react';

import { initialAppSnapshot, useAppStore } from '@/data/appStore';
import {
  noopBillingAdapter,
  setBillingAdapter,
  type SubscriptionTier,
} from '@/features/entitlements/entitlements';
import { SubscriptionSync, syncSubscriptionTier } from '@/features/entitlements/subscriptionSync';

const plan = () => useAppStore.getState().subscriptionTier;

function storeAnswers(getCurrentTier: () => Promise<SubscriptionTier | null>) {
  setBillingAdapter({ ...noopBillingAdapter, isAvailable: async () => true, getCurrentTier });
}

beforeEach(() => {
  useAppStore.setState({ ...initialAppSnapshot(), subscriptionTier: 'paid' });
});
afterEach(() => setBillingAdapter(noopBillingAdapter));

describe('subscription sync', () => {
  it('turns Paid off when the subscription has ended, and on when it is active', async () => {
    storeAnswers(async () => 'free');
    await syncSubscriptionTier();
    expect(plan()).toBe('free');
    storeAnswers(async () => 'paid');
    await syncSubscriptionTier();
    expect(plan()).toBe('paid');
  });

  it('keeps Paid when the store gives no answer or billing is not set up', async () => {
    storeAnswers(async () => null);
    await syncSubscriptionTier();
    storeAnswers(async () => {
      throw new Error('offline');
    });
    await syncSubscriptionTier();
    setBillingAdapter(noopBillingAdapter);
    await syncSubscriptionTier();
    expect(plan()).toBe('paid');
  });

  it('does not undo a purchase that finishes during the check', async () => {
    useAppStore.setState({ subscriptionTier: 'free' });
    storeAnswers(async () => {
      useAppStore.getState().setSubscriptionTier('paid');
      return 'free';
    });
    await syncSubscriptionTier();
    expect(plan()).toBe('paid');
  });

  it('checks at launch and when the app returns to the foreground', async () => {
    let onChange: (state: AppStateStatus) => void = () => {};
    const spy = jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, handler) => {
      onChange = handler as typeof onChange;
      return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>;
    });
    const answer = jest.fn(async (): Promise<SubscriptionTier> => 'paid');
    storeAnswers(answer);
    await render(createElement(SubscriptionSync));
    await waitFor(() => expect(answer).toHaveBeenCalledTimes(1));
    onChange('active');
    await waitFor(() => expect(answer).toHaveBeenCalledTimes(2));
    spy.mockRestore();
  });
});
