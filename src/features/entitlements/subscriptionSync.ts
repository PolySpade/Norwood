/**
 * Keeps the saved plan in step with the store account, in both directions:
 * a renewal turns Paid on and an expired subscription turns it off.
 */
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { useAppStore } from '@/data/appStore';

import { getBillingAdapter } from './entitlements';

/** Changes nothing when billing is not set up or the store gives no answer. */
export async function syncSubscriptionTier(): Promise<void> {
  try {
    const adapter = getBillingAdapter();
    if (!(await adapter.isAvailable())) return;
    const before = useAppStore.getState().subscriptionTier;
    const tier = await adapter.getCurrentTier();
    if (tier === null) return;
    const { subscriptionTier, setSubscriptionTier } = useAppStore.getState();
    // A purchase that finished during this check has the newer answer.
    if (subscriptionTier !== before || subscriptionTier === tier) return;
    setSubscriptionTier(tier);
  } catch {
    // Keep the saved plan when the store cannot be reached.
  }
}

/** Checks at launch and each time the app returns to the foreground. */
export function SubscriptionSync() {
  useEffect(() => {
    void syncSubscriptionTier();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void syncSubscriptionTier();
    });
    return () => subscription.remove();
  }, []);
  return null;
}
