/**
 * Wearable & health data provider abstraction (master prompt section 8).
 *
 * IMPORTANT: The legacy Fitbit Web API was turned off on 2 November 2026 (HTTP 410).
 * Never add Fitbit Web API endpoints or OAuth flows here.
 *
 * Three implementations in priority order:
 * 1. Apple HealthKit (iOS, on-device, SDNN HRV)
 * 2. Health Connect (Android, on-device, RMSSD HRV)
 * 3. Google Health API (cloud, `health.googleapis.com/v4`, handles "account not linked")
 *
 * Read-only, minimum permissions explained before prompting, daily summaries only,
 * disconnect & delete imported data at any time.
 */
import { Platform } from 'react-native';

import type { HealthProvider, HrvMetricKind } from '@/db/schema';
import { addDays } from '@/features/habits/streaks';

export interface DailyHealthSummaryInput {
  provider: HealthProvider;
  localDate: string;
  sleepMinutes: number | null;
  sleepDeepMinutes: number | null;
  sleepRemMinutes: number | null;
  sleepLightMinutes: number | null;
  sleepAwakeMinutes: number | null;
  restingHeartRate: number | null;
  hrvValue: number | null;
  hrvMetric: HrvMetricKind | null;
  steps: number | null;
}

export type HealthConnectionStatus =
  | { ok: true }
  | { ok: false; reason: 'unavailable' | 'denied' | 'account_not_linked' | 'requires_dev_build' };

export interface HealthDataProvider {
  readonly id: HealthProvider;
  readonly hrvMetric: HrvMetricKind | null;
  readonly isCloud: boolean;
  isAvailable(): Promise<boolean>;
  requestReadPermissions(): Promise<HealthConnectionStatus>;
  fetchDailySummaries(startDate: string, endDate: string): Promise<DailyHealthSummaryInput[]>;
  disconnect(): Promise<void>;
}

export type NativeHealthProviderId = 'apple_healthkit' | 'health_connect';

export interface NativeHealthBridge {
  isAvailable(): Promise<boolean>;
  requestReadPermissions(): Promise<HealthConnectionStatus>;
  fetchDailySummaries(startDate: string, endDate: string): Promise<DailyHealthSummaryInput[]>;
  disconnect(): Promise<void>;
}

const nativeHealthBridges = new Map<NativeHealthProviderId, NativeHealthBridge>();

export function registerNativeHealthBridge(
  providerId: NativeHealthProviderId,
  bridge: NativeHealthBridge
): void {
  nativeHealthBridges.set(providerId, bridge);
}

export function clearNativeHealthBridges(): void {
  nativeHealthBridges.clear();
}

/**
 * 1. Apple HealthKit (iOS on-device). Requires a development build (not Expo Go).
 * Degrades gracefully when native HealthKit bindings are not present.
 */
export const appleHealthKitProvider: HealthDataProvider = {
  id: 'apple_healthkit',
  hrvMetric: 'sdnn',
  isCloud: false,
  async isAvailable() {
    const bridge = nativeHealthBridges.get('apple_healthkit');
    if (bridge) return bridge.isAvailable();
    return Platform.OS === 'ios';
  },
  async requestReadPermissions() {
    const bridge = nativeHealthBridges.get('apple_healthkit');
    if (bridge) return bridge.requestReadPermissions();
    if (Platform.OS !== 'ios') return { ok: false, reason: 'unavailable' };
    // Native HealthKit bridge plugs in on iOS development builds.
    return { ok: false, reason: 'requires_dev_build' };
  },
  async fetchDailySummaries(startDate: string, endDate: string) {
    const bridge = nativeHealthBridges.get('apple_healthkit');
    if (bridge) return bridge.fetchDailySummaries(startDate, endDate);
    return [];
  },
  async disconnect() {
    const bridge = nativeHealthBridges.get('apple_healthkit');
    if (bridge) return bridge.disconnect();
  },
};

/**
 * 2. Health Connect (Android on-device). Requires Play Console health declaration.
 */
export const healthConnectProvider: HealthDataProvider = {
  id: 'health_connect',
  hrvMetric: 'rmssd',
  isCloud: false,
  async isAvailable() {
    const bridge = nativeHealthBridges.get('health_connect');
    if (bridge) return bridge.isAvailable();
    return Platform.OS === 'android';
  },
  async requestReadPermissions() {
    const bridge = nativeHealthBridges.get('health_connect');
    if (bridge) return bridge.requestReadPermissions();
    if (Platform.OS !== 'android') return { ok: false, reason: 'unavailable' };
    // Native Health Connect bridge plugs in on Android development builds.
    return { ok: false, reason: 'requires_dev_build' };
  },
  async fetchDailySummaries(startDate: string, endDate: string) {
    const bridge = nativeHealthBridges.get('health_connect');
    if (bridge) return bridge.fetchDailySummaries(startDate, endDate);
    return [];
  },
  async disconnect() {
    const bridge = nativeHealthBridges.get('health_connect');
    if (bridge) return bridge.disconnect();
  },
};

/**
 * 3. Google Health API (cloud, `https://health.googleapis.com/v4`).
 * Successor to the defunct Fitbit Web API. Handles "account not linked" cleanly
 * when the user has not set up the Google Health app yet.
 */
export const GOOGLE_HEALTH_API_BASE = 'https://health.googleapis.com/v4';

export const googleHealthProvider: HealthDataProvider = {
  id: 'google_health',
  hrvMetric: 'rmssd',
  isCloud: true,
  async isAvailable() {
    // Cloud provider stays opt-in / post-launch after Google Restricted Scope review.
    return false;
  },
  async requestReadPermissions() {
    return { ok: false, reason: 'account_not_linked' };
  },
  async fetchDailySummaries() {
    return [];
  },
  async disconnect() {},
};

export const HEALTH_DATA_PROVIDERS: readonly HealthDataProvider[] = [
  appleHealthKitProvider,
  healthConnectProvider,
  googleHealthProvider,
];

export function getHealthProvider(id: HealthProvider): HealthDataProvider {
  const found = HEALTH_DATA_PROVIDERS.find((p) => p.id === id);
  if (!found) throw new Error(`Unknown health provider: ${id}`);
  return found;
}

/**
 * Generates deterministic daily sample summaries for developer preview / testing,
 * strictly keeping HRV metrics separated (`sdnn` for Apple HealthKit, `rmssd`
 * for Health Connect and Google Health).
 */
export function buildSampleHealthSummaries(
  provider: HealthProvider,
  today: string,
  days = 7
): DailyHealthSummaryInput[] {
  const count = Math.max(0, Math.floor(days));
  if (count === 0) return [];

  const hrvMetric: HrvMetricKind = provider === 'apple_healthkit' ? 'sdnn' : 'rmssd';
  const summaries: DailyHealthSummaryInput[] = [];

  for (let i = 0; i < count; i += 1) {
    const localDate = addDays(today, -(count - 1 - i));
    const sleepMinutes = 415 + ((i * 17) % 50);
    const sleepDeepMinutes = 75 + ((i * 7) % 25);
    const sleepRemMinutes = 90 + ((i * 11) % 30);
    const sleepLightMinutes = sleepMinutes - sleepDeepMinutes - sleepRemMinutes;
    const sleepAwakeMinutes = 12 + ((i * 5) % 14);
    const restingHeartRate = 58 + ((i * 3) % 8);
    const hrvValue = (hrvMetric === 'sdnn' ? 44 : 36) + ((i * 5) % 15);
    const steps = 6400 + ((i * 650) % 3200);

    summaries.push({
      provider,
      localDate,
      sleepMinutes,
      sleepDeepMinutes,
      sleepRemMinutes,
      sleepLightMinutes,
      sleepAwakeMinutes,
      restingHeartRate,
      hrvValue,
      hrvMetric,
      steps,
    });
  }

  return summaries;
}
