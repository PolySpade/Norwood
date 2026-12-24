/**
 * RevenueCat (`react-native-purchases`) adapter implementing `BillingAdapter`.
 *
 * Uses lazy `require(...)` inside `try/catch` so Expo Go, web, and Jest never
 * crash when native store billing libraries or API keys are absent.
 *
 * Configure via environment variables (no secrets hardcoded):
 * - `EXPO_PUBLIC_REVENUECAT_IOS_API_KEY`
 * - `EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY`
 * - `EXPO_PUBLIC_REVENUECAT_ENTITLEMENT_ID` (defaults to `'pro'`)
 */
import { Platform } from 'react-native';

import {
  setBillingAdapter,
  type BillingAdapter,
  type BillingProduct,
  type BillingPurchaseResult,
  type SubscriptionTier,
} from './entitlements';

export interface RevenueCatConfig {
  iosApiKey?: string;
  androidApiKey?: string;
  entitlementId?: string;
}

export interface RevenueCatPackageLike {
  identifier: string;
  packageType?: string;
  product: {
    identifier: string;
    title: string;
    priceString: string;
  };
}

export interface RevenueCatCustomerInfoLike {
  entitlements: {
    active: Record<string, unknown>;
  };
}

export interface RevenueCatModuleLike {
  configure(configuration: { apiKey: string }): void;
  getOfferings(): Promise<{
    current?: {
      availablePackages?: readonly RevenueCatPackageLike[];
    } | null;
  }>;
  purchasePackage(pkg: RevenueCatPackageLike): Promise<{
    customerInfo: RevenueCatCustomerInfoLike;
  }>;
  restorePurchases(): Promise<RevenueCatCustomerInfoLike>;
  getCustomerInfo(): Promise<RevenueCatCustomerInfoLike>;
}

const DEFAULT_ENTITLEMENT_ID = 'pro';

function resolveApiKey(config: RevenueCatConfig): string | null {
  if (Platform.OS === 'ios') {
    const key = config.iosApiKey?.trim();
    return key ? key : null;
  }
  if (Platform.OS === 'android') {
    const key = config.androidApiKey?.trim();
    return key ? key : null;
  }
  return null;
}

function mapPackagePeriod(packageType?: string, id = ''): BillingProduct['period'] {
  const normalized = (packageType ?? id).toUpperCase();
  if (normalized.includes('ANNUAL') || normalized.includes('YEAR')) return 'annual';
  if (normalized.includes('LIFETIME')) return 'lifetime';
  return 'monthly';
}

function mapCustomerInfoToTier(
  customerInfo: RevenueCatCustomerInfoLike | null | undefined,
  entitlementId: string
): SubscriptionTier {
  const active = customerInfo?.entitlements?.active;
  return active && Object.prototype.hasOwnProperty.call(active, entitlementId)
    ? 'paid'
    : 'free';
}

function loadRevenueCatModule(): RevenueCatModuleLike | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const raw = require('react-native-purchases') as {
      default?: Partial<RevenueCatModuleLike>;
    } & Partial<RevenueCatModuleLike>;
    const mod = raw.default ?? raw;
    if (
      typeof mod.configure === 'function' &&
      typeof mod.getOfferings === 'function' &&
      typeof mod.purchasePackage === 'function' &&
      typeof mod.restorePurchases === 'function' &&
      typeof mod.getCustomerInfo === 'function'
    ) {
      return mod as RevenueCatModuleLike;
    }
    return null;
  } catch {
    return null;
  }
}

export function createRevenueCatBillingAdapter(
  config: RevenueCatConfig,
  moduleOverride?: RevenueCatModuleLike | null
): BillingAdapter {
  const entitlementId = config.entitlementId?.trim() || DEFAULT_ENTITLEMENT_ID;
  let configured = false;
  let cachedPackages: readonly RevenueCatPackageLike[] = [];

  const getConfiguredModule = (): RevenueCatModuleLike | null => {
    const apiKey = resolveApiKey(config);
    if (!apiKey) return null;
    const mod = moduleOverride !== undefined ? moduleOverride : loadRevenueCatModule();
    if (!mod) return null;
    if (!configured) {
      mod.configure({ apiKey });
      configured = true;
    }
    return mod;
  };

  return {
    async isAvailable() {
      try {
        return getConfiguredModule() !== null;
      } catch {
        return false;
      }
    },
    async getProducts(): Promise<BillingProduct[]> {
      const mod = getConfiguredModule();
      if (!mod) return [];
      const offerings = await mod.getOfferings();
      const packages = offerings.current?.availablePackages ?? [];
      cachedPackages = packages;
      return packages.map((pkg) => ({
        id: pkg.product.identifier,
        title: pkg.product.title,
        localizedPrice: pkg.product.priceString,
        period: mapPackagePeriod(pkg.packageType, pkg.identifier),
      }));
    },
    async purchase(productId: string): Promise<BillingPurchaseResult> {
      const mod = getConfiguredModule();
      if (!mod) return { ok: false, reason: 'unavailable' };

      if (cachedPackages.length === 0) {
        const offerings = await mod.getOfferings();
        cachedPackages = offerings.current?.availablePackages ?? [];
      }

      const target = cachedPackages.find(
        (pkg) => pkg.product.identifier === productId || pkg.identifier === productId
      );
      if (!target) {
        return { ok: false, reason: 'unavailable', message: `Product not found: ${productId}` };
      }

      try {
        const { customerInfo } = await mod.purchasePackage(target);
        return {
          ok: true,
          tier: mapCustomerInfoToTier(customerInfo, entitlementId),
          productId: target.product.identifier,
        };
      } catch (err: unknown) {
        const errorObj = err as { userCancelled?: boolean; message?: string } | null;
        if (errorObj?.userCancelled) {
          return { ok: false, reason: 'cancelled' };
        }
        return {
          ok: false,
          reason: 'error',
          message: typeof errorObj?.message === 'string' ? errorObj.message : 'Purchase failed',
        };
      }
    },
    async restorePurchases(): Promise<BillingPurchaseResult> {
      const mod = getConfiguredModule();
      if (!mod) return { ok: false, reason: 'unavailable' };
      try {
        const customerInfo = await mod.restorePurchases();
        return {
          ok: true,
          tier: mapCustomerInfoToTier(customerInfo, entitlementId),
        };
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Restore failed';
        return { ok: false, reason: 'error', message };
      }
    },
    async getCurrentTier(): Promise<SubscriptionTier | null> {
      const mod = getConfiguredModule();
      if (!mod) return null;
      try {
        const customerInfo = await mod.getCustomerInfo();
        return mapCustomerInfoToTier(customerInfo, entitlementId);
      } catch {
        // Being offline must not look like an expired subscription.
        return null;
      }
    },
  };
}

/**
 * Configure and activate the RevenueCat `BillingAdapter` when platform API keys
 * are provided via `EXPO_PUBLIC_REVENUECAT_*` env vars. Returns `true` when active.
 */
export function configureRevenueCatBillingFromEnv(): boolean {
  const iosApiKey = process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY;
  const androidApiKey = process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY;
  const entitlementId = process.env.EXPO_PUBLIC_REVENUECAT_ENTITLEMENT_ID;

  const hasPlatformKey =
    (Platform.OS === 'ios' && Boolean(iosApiKey?.trim())) ||
    (Platform.OS === 'android' && Boolean(androidApiKey?.trim()));

  if (!hasPlatformKey) {
    return false;
  }

  const adapter = createRevenueCatBillingAdapter({
    iosApiKey,
    androidApiKey,
    entitlementId,
  });
  setBillingAdapter(adapter);
  return true;
}
