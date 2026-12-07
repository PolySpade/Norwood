/**
 * Subscription entitlements boundary (master prompt section 10 & phase 12).
 *
 * Free tier: habits, massage, care routines, treatment reminders, check-ins,
 * breathing, all of Learn, and recent photo sessions.
 * Paid tier: unlimited photo history, wearable insights, doctor export,
 * and opt-in cloud backup.
 */

export type SubscriptionTier = 'free' | 'paid';

export type PaidFeature =
  | 'unlimited_photo_history'
  | 'wearable_insights'
  | 'doctor_export'
  | 'cloud_backup';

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
