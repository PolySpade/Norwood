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

/**
 * 1. Apple HealthKit (iOS on-device). Requires a development build (not Expo Go).
 * Degrades gracefully when native HealthKit bindings are not present.
 */
export const appleHealthKitProvider: HealthDataProvider = {
  id: 'apple_healthkit',
  hrvMetric: 'sdnn',
  isCloud: false,
  async isAvailable() {
    return Platform.OS === 'ios';
  },
  async requestReadPermissions() {
    if (Platform.OS !== 'ios') return { ok: false, reason: 'unavailable' };
    // Native HealthKit bridge plugs in on iOS development builds.
    return { ok: false, reason: 'requires_dev_build' };
  },
  async fetchDailySummaries() {
    return [];
  },
  async disconnect() {},
};

/**
 * 2. Health Connect (Android on-device). Requires Play Console health declaration.
 */
export const healthConnectProvider: HealthDataProvider = {
  id: 'health_connect',
  hrvMetric: 'rmssd',
  isCloud: false,
  async isAvailable() {
    return Platform.OS === 'android';
  },
  async requestReadPermissions() {
    if (Platform.OS !== 'android') return { ok: false, reason: 'unavailable' };
    // Native Health Connect bridge plugs in on Android development builds.
    return { ok: false, reason: 'requires_dev_build' };
  },
  async fetchDailySummaries() {
    return [];
  },
  async disconnect() {},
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
