/**
 * Tests for native HealthKit / Health Connect bridges (`nativeHealthBridges.ts`)
 * and RevenueCat IAP adapter (`revenueCatBilling.ts`).
 */
import { Platform } from 'react-native';

import {
  getBillingAdapter,
  noopBillingAdapter,
  setBillingAdapter,
} from '@/features/entitlements/entitlements';
import {
  configureRevenueCatBillingFromEnv,
  createRevenueCatBillingAdapter,
  type RevenueCatModuleLike,
} from '@/features/entitlements/revenueCatBilling';
import {
  aggregateHealthConnectRecords,
  aggregateHealthKitSamples,
  createHealthConnectBridge,
  createHealthKitBridge,
  type HealthConnectModuleLike,
  type HealthKitModuleLike,
} from '@/features/health/nativeHealthBridges';

const ORIGINAL_PLATFORM_OS = Platform.OS;

function setPlatformOS(os: 'ios' | 'android' | 'web') {
  Object.defineProperty(Platform, 'OS', {
    configurable: true,
    get: () => os,
  });
}

afterEach(() => {
  setPlatformOS(ORIGINAL_PLATFORM_OS as 'ios' | 'android' | 'web');
  setBillingAdapter(noopBillingAdapter);
  delete process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY;
  delete process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY;
});

describe('aggregateHealthKitSamples', () => {
  it('aggregates sleep stages, average RHR, SDNN HRV, and total steps by local date', () => {
    const summaries = aggregateHealthKitSamples({
      sleepSamples: [
        // inBed (0) is ignored
        { value: 0, startDate: '2026-12-10T00:00:00', endDate: '2026-12-10T08:00:00' },
        // Deep (4): 90 min
        { value: 4, startDate: '2026-12-10T00:30:00', endDate: '2026-12-10T02:00:00' },
        // REM (5): 100 min
        { value: 5, startDate: '2026-12-10T02:00:00', endDate: '2026-12-10T03:40:00' },
        // Core/light (3): 240 min
        { value: 3, startDate: '2026-12-10T03:40:00', endDate: '2026-12-10T07:40:00' },
        // Awake (2): 20 min
        { value: 2, startDate: '2026-12-10T07:40:00', endDate: '2026-12-10T08:00:00' },
      ],
      restingHeartRateSamples: [
        { quantity: 58, startDate: '2026-12-10T08:00:00' },
        { quantity: 62, startDate: '2026-12-10T12:00:00' },
      ],
      hrvSamples: [
        { quantity: 42.2, startDate: '2026-12-10T06:00:00' },
        { quantity: 48.4, startDate: '2026-12-10T07:00:00' },
      ],
      stepSamples: [
        { quantity: 3200, startDate: '2026-12-10T10:00:00' },
        { quantity: 4100, startDate: '2026-12-10T18:00:00' },
      ],
    });

    expect(summaries).toEqual([
      {
        provider: 'apple_healthkit',
        localDate: '2026-12-10',
        sleepMinutes: 430,
        sleepDeepMinutes: 90,
        sleepRemMinutes: 100,
        sleepLightMinutes: 240,
        sleepAwakeMinutes: 20,
        restingHeartRate: 60,
        hrvValue: 45.3,
        hrvMetric: 'sdnn',
        steps: 7300,
      },
    ]);
  });
});

describe('aggregateHealthConnectRecords', () => {
  it('aggregates sleep stages, average RHR, RMSSD HRV, and total steps by local date', () => {
    const summaries = aggregateHealthConnectRecords({
      sleepRecords: [
        {
          startTime: '2026-12-11T00:00:00',
          endTime: '2026-12-11T07:00:00',
          stages: [
            { startTime: '2026-12-11T00:00:00', endTime: '2026-12-11T01:30:00', stage: 5 }, // DEEP
            { startTime: '2026-12-11T01:30:00', endTime: '2026-12-11T03:00:00', stage: 6 }, // REM
            { startTime: '2026-12-11T03:00:00', endTime: '2026-12-11T06:40:00', stage: 4 }, // LIGHT
            { startTime: '2026-12-11T06:40:00', endTime: '2026-12-11T07:00:00', stage: 1 }, // AWAKE
          ],
        },
      ],
      rhrRecords: [
        { time: '2026-12-11T08:00:00', beatsPerMinute: 64 },
        { time: '2026-12-11T16:00:00', beatsPerMinute: 60 },
      ],
      hrvRecords: [
        { time: '2026-12-11T05:00:00', heartRateVariabilityMillis: 34 },
        { time: '2026-12-11T06:00:00', heartRateVariabilityMillis: 38 },
      ],
      stepRecords: [
        {
          startTime: '2026-12-11T09:00:00',
          endTime: '2026-12-11T12:00:00',
          count: 5000,
        },
        {
          startTime: '2026-12-11T14:00:00',
          endTime: '2026-12-11T18:00:00',
          count: 2500,
        },
      ],
    });

    expect(summaries).toEqual([
      {
        provider: 'health_connect',
        localDate: '2026-12-11',
        sleepMinutes: 400,
        sleepDeepMinutes: 90,
        sleepRemMinutes: 90,
        sleepLightMinutes: 220,
        sleepAwakeMinutes: 20,
        restingHeartRate: 62,
        hrvValue: 36,
        hrvMetric: 'rmssd',
        steps: 7500,
      },
    ]);
  });
});

describe('native HealthKit & Health Connect bridges', () => {
  it('handles platform gating and missing native module gracefully', async () => {
    setPlatformOS('android');
    const hkOnAndroid = createHealthKitBridge(null);
    expect(await hkOnAndroid.isAvailable()).toBe(false);
    expect(await hkOnAndroid.requestReadPermissions()).toEqual({
      ok: false,
      reason: 'unavailable',
    });

    setPlatformOS('ios');
    const hkMissing = createHealthKitBridge(null);
    expect(await hkMissing.isAvailable()).toBe(false);
    expect(await hkMissing.requestReadPermissions()).toEqual({
      ok: false,
      reason: 'requires_dev_build',
    });

    const hcOnIos = createHealthConnectBridge(null);
    expect(await hcOnIos.requestReadPermissions()).toEqual({
      ok: false,
      reason: 'unavailable',
    });

    setPlatformOS('android');
    const hcMissing = createHealthConnectBridge(null);
    expect(await hcMissing.requestReadPermissions()).toEqual({
      ok: false,
      reason: 'requires_dev_build',
    });
  });

  it('requests permissions and fetches SDNN summaries via injected HealthKit module', async () => {
    setPlatformOS('ios');
    const mockHk: HealthKitModuleLike = {
      isHealthDataAvailableAsync: jest.fn(async () => true),
      requestAuthorization: jest.fn(async () => true),
      queryCategorySamples: jest.fn(async () => [
        { value: 4, startDate: '2026-12-12T01:00:00', endDate: '2026-12-12T02:00:00' },
      ]),
      queryQuantitySamples: jest.fn(async (id: string) => {
        if (id.includes('RestingHeartRate')) return [{ quantity: 59, startDate: '2026-12-12T08:00:00' }];
        if (id.includes('SDNN')) return [{ quantity: 51, startDate: '2026-12-12T06:00:00' }];
        return [{ quantity: 8200, startDate: '2026-12-12T17:00:00' }];
      }),
    };

    const bridge = createHealthKitBridge(mockHk);
    expect(await bridge.isAvailable()).toBe(true);
    expect(await bridge.requestReadPermissions()).toEqual({ ok: true });
    const rows = await bridge.fetchDailySummaries('2026-12-12', '2026-12-12');
    expect(rows[0]).toMatchObject({
      provider: 'apple_healthkit',
      hrvMetric: 'sdnn',
      hrvValue: 51,
      restingHeartRate: 59,
      steps: 8200,
    });
  });

  it('maps denied permissions and fetches RMSSD summaries via injected Health Connect module', async () => {
    setPlatformOS('android');
    const mockHcDenied: HealthConnectModuleLike = {
      getSdkStatus: jest.fn(async () => 3),
      initialize: jest.fn(async () => true),
      requestPermission: jest.fn(async () => []),
      readRecords: jest.fn(async () => ({ records: [] })),
    };
    const deniedBridge = createHealthConnectBridge(mockHcDenied);
    expect(await deniedBridge.requestReadPermissions()).toEqual({ ok: false, reason: 'denied' });

    const mockHcOk: HealthConnectModuleLike = {
      getSdkStatus: jest.fn(async () => 3),
      initialize: jest.fn(async () => true),
      requestPermission: jest.fn(async () => [{ accessType: 'read', recordType: 'Steps' }]),
      readRecords: jest.fn(async (type: string) => {
        if (type === 'HeartRateVariabilityRmssd') {
          return {
            records: [{ time: '2026-12-13T07:00:00', heartRateVariabilityMillis: 41 }],
          };
        }
        if (type === 'Steps') {
          return {
            records: [
              { startTime: '2026-12-13T09:00:00', endTime: '2026-12-13T18:00:00', count: 9100 },
            ],
          };
        }
        return { records: [] };
      }),
    };
    const okBridge = createHealthConnectBridge(mockHcOk);
    expect(await okBridge.requestReadPermissions()).toEqual({ ok: true });
    const rows = await okBridge.fetchDailySummaries('2026-12-13', '2026-12-13');
    expect(rows[0]).toMatchObject({
      provider: 'health_connect',
      hrvMetric: 'rmssd',
      hrvValue: 41,
      steps: 9100,
    });
  });
});

describe('RevenueCat BillingAdapter', () => {
  it('stays disabled when env API keys are not configured', () => {
    setPlatformOS('ios');
    expect(configureRevenueCatBillingFromEnv()).toBe(false);
    expect(getBillingAdapter()).toBe(noopBillingAdapter);
  });

  it('loads products, handles purchase/cancel/error, restores, and reads current tier', async () => {
    setPlatformOS('ios');
    let purchaseMode: 'ok' | 'cancel' | 'error' = 'ok';
    const mockRc: RevenueCatModuleLike = {
      configure: jest.fn(),
      getOfferings: jest.fn(async () => ({
        current: {
          availablePackages: [
            {
              identifier: '$rc_monthly',
              packageType: 'MONTHLY',
              product: { identifier: 'norwood_pro_monthly', title: 'Monthly', priceString: '$4.99' },
            },
            {
              identifier: '$rc_annual',
              packageType: 'ANNUAL',
              product: { identifier: 'norwood_pro_annual', title: 'Annual', priceString: '$39.99' },
            },
          ],
        },
      })),
      purchasePackage: jest.fn(async () => {
        if (purchaseMode === 'cancel') {
          throw { userCancelled: true };
        }
        if (purchaseMode === 'error') {
          throw { userCancelled: false, message: 'Network error' };
        }
        return { customerInfo: { entitlements: { active: { pro: {} } } } };
      }),
      restorePurchases: jest.fn(async () => ({
        entitlements: { active: { pro: {} } },
      })),
      getCustomerInfo: jest.fn(async () => ({
        entitlements: { active: {} },
      })),
    };

    const adapter = createRevenueCatBillingAdapter(
      { iosApiKey: 'appl_test_key', entitlementId: 'pro' },
      mockRc
    );
    expect(await adapter.isAvailable()).toBe(true);
    expect(mockRc.configure).toHaveBeenCalledWith({ apiKey: 'appl_test_key' });

    const products = await adapter.getProducts();
    expect(products).toEqual([
      { id: 'norwood_pro_monthly', title: 'Monthly', localizedPrice: '$4.99', period: 'monthly' },
      { id: 'norwood_pro_annual', title: 'Annual', localizedPrice: '$39.99', period: 'annual' },
    ]);

    expect(await adapter.purchase('norwood_pro_annual')).toEqual({
      ok: true,
      tier: 'paid',
      productId: 'norwood_pro_annual',
    });

    purchaseMode = 'cancel';
    expect(await adapter.purchase('norwood_pro_monthly')).toEqual({
      ok: false,
      reason: 'cancelled',
    });

    purchaseMode = 'error';
    expect(await adapter.purchase('norwood_pro_monthly')).toEqual({
      ok: false,
      reason: 'error',
      message: 'Network error',
    });

    expect(await adapter.restorePurchases()).toEqual({ ok: true, tier: 'paid' });
    expect(await adapter.getCurrentTier()).toBe('free');
    // Offline is "no answer", not "free".
    jest.mocked(mockRc.getCustomerInfo).mockRejectedValueOnce(new Error('offline'));
    expect(await adapter.getCurrentTier()).toBeNull();
  });
});
