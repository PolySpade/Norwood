/**
 * Subscription entitlements boundary (master prompt section 10 & phase 12).
 *
 * Free tier: habits, massage, care routines, treatment reminders, check-ins,
 * breathing, all of Learn, and recent photo sessions.
 * Paid tier: unlimited photo history, wearable insights, and doctor export.
 */

export type SubscriptionTier = 'free' | 'paid';

export type PaidFeature =
  | 'unlimited_photo_history'
  | 'wearable_insights'
  | 'doctor_export';

export type FreeFeature =
  | 'habits'
  | 'massage'
  | 'care_routines'
  | 'treatment_reminders'
  | 'checkins'
  | 'breathing'
  | 'learn';

export interface Entitlements {
  tier: SubscriptionTier;
  canUse(feature: PaidFeature | FreeFeature): boolean;
  maxPhotoSessions(): number;
}

export const FREE_PHOTO_SESSION_LIMIT = 2;

const FREE_FEATURES = new Set<string>([
  'habits',
  'massage',
  'care_routines',
  'treatment_reminders',
  'checkins',
  'breathing',
  'learn',
]);

export function createEntitlements(tier: SubscriptionTier): Entitlements {
  return {
    tier,
    canUse(feature) {
      if (FREE_FEATURES.has(feature)) return true;
      return tier === 'paid';
    },
    maxPhotoSessions() {
      return tier === 'paid' ? Number.POSITIVE_INFINITY : FREE_PHOTO_SESSION_LIMIT;
    },
  };
}

export interface BillingProduct {
  id: string;
  title: string;
  localizedPrice: string;
  period: 'monthly' | 'annual' | 'lifetime';
}

export type BillingPurchaseResult =
  | { ok: true; tier: SubscriptionTier; productId?: string }
  | {
      ok: false;
      reason: 'unavailable' | 'cancelled' | 'pending' | 'error';
      message?: string;
    };

export interface BillingAdapter {
  isAvailable(): Promise<boolean>;
  getProducts(): Promise<BillingProduct[]>;
  purchase(productId: string): Promise<BillingPurchaseResult>;
  restorePurchases(): Promise<BillingPurchaseResult>;
  /** The store's current answer, or null when it could not give one. */
  getCurrentTier(): Promise<SubscriptionTier | null>;
}

/** Safe default adapter when store IAP native modules are not linked. */
export const noopBillingAdapter: BillingAdapter = {
  async isAvailable() {
    return false;
  },
  async getProducts() {
    return [];
  },
  async purchase() {
    return { ok: false, reason: 'unavailable' };
  },
  async restorePurchases() {
    return { ok: false, reason: 'unavailable' };
  },
  async getCurrentTier() {
    return 'free';
  },
};

let activeBillingAdapter: BillingAdapter = noopBillingAdapter;

export function getBillingAdapter(): BillingAdapter {
  return activeBillingAdapter;
}

export function setBillingAdapter(adapter: BillingAdapter): void {
  activeBillingAdapter = adapter;
}
