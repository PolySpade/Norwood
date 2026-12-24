/**
 * Native HealthKit (iOS) & Health Connect (Android) bridges implementing
 * `NativeHealthBridge` from `./providers`.
 *
 * Uses lazy `require(...)` inside `try/catch` so Expo Go, web, and Jest never
 * fail when native binaries are absent. Every bridge enforces:
 * - Read-only daily summaries only (no raw time series stored)
 * - Strict HRV separation: `sdnn` (Apple HealthKit) vs `rmssd` (Health Connect)
 * - Graceful degradation (`requires_dev_build`, `unavailable`, `denied`)
 */
import { Platform } from 'react-native';

import { toLocalDate } from '@/db/helpers';
import {
  registerNativeHealthBridge,
  type DailyHealthSummaryInput,
  type HealthConnectionStatus,
  type NativeHealthBridge,
} from './providers';

// ------------------------------------------------------------------ Shared

interface DayAccumulator {
  sleepDeepMinutes: number;
  sleepRemMinutes: number;
  sleepLightMinutes: number;
  sleepUnspecifiedMinutes: number;
  sleepAwakeMinutes: number;
  hasSleep: boolean;
  rhrSum: number;
  rhrCount: number;
  hrvSum: number;
  hrvCount: number;
  stepsSum: number;
  hasSteps: boolean;
}

function getOrCreateDay(map: Map<string, DayAccumulator>, date: string): DayAccumulator {
  let acc = map.get(date);
  if (!acc) {
    acc = {
      sleepDeepMinutes: 0,
      sleepRemMinutes: 0,
      sleepLightMinutes: 0,
      sleepUnspecifiedMinutes: 0,
      sleepAwakeMinutes: 0,
      hasSleep: false,
      rhrSum: 0,
      rhrCount: 0,
      hrvSum: 0,
      hrvCount: 0,
      stepsSum: 0,
      hasSteps: false,
    };
    map.set(date, acc);
  }
  return acc;
}

function durationMinutes(start: Date | string, end: Date | string): number {
  const s = typeof start === 'string' ? Date.parse(start) : start.getTime();
  const e = typeof end === 'string' ? Date.parse(end) : end.getTime();
  if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) return 0;
  return (e - s) / 60_000;
}

function localDateFrom(value: Date | string): string {
  const d = typeof value === 'string' ? new Date(value) : value;
  return Number.isNaN(d.getTime()) ? '' : toLocalDate(d);
}

function finalizeDays(
  map: Map<string, DayAccumulator>,
  provider: 'apple_healthkit' | 'health_connect',
  hrvMetric: 'sdnn' | 'rmssd'
): DailyHealthSummaryInput[] {
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([localDate, acc]) => {
      const stagedMinutes =
        acc.sleepDeepMinutes +
        acc.sleepRemMinutes +
        acc.sleepLightMinutes +
        acc.sleepUnspecifiedMinutes;
      return {
        provider,
        localDate,
        sleepMinutes: acc.hasSleep && stagedMinutes > 0 ? Math.round(stagedMinutes) : null,
        sleepDeepMinutes: acc.sleepDeepMinutes > 0 ? Math.round(acc.sleepDeepMinutes) : null,
        sleepRemMinutes: acc.sleepRemMinutes > 0 ? Math.round(acc.sleepRemMinutes) : null,
        sleepLightMinutes: acc.sleepLightMinutes > 0 ? Math.round(acc.sleepLightMinutes) : null,
        sleepAwakeMinutes: acc.sleepAwakeMinutes > 0 ? Math.round(acc.sleepAwakeMinutes) : null,
        restingHeartRate: acc.rhrCount > 0 ? Math.round(acc.rhrSum / acc.rhrCount) : null,
        hrvValue:
          acc.hrvCount > 0 ? Math.round((acc.hrvSum / acc.hrvCount) * 10) / 10 : null,
        hrvMetric: acc.hrvCount > 0 ? hrvMetric : null,
        steps: acc.hasSteps ? Math.round(acc.stepsSum) : null,
      };
    });
}

function parseDateWindow(startDate: string, endDate: string): { start: Date; end: Date } {
  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T23:59:59.999`);
  return { start, end };
}

// --------------------------------------------------------------- HealthKit

/** Numeric values match `CategoryValueSleepAnalysis` in `@kingstinct/react-native-healthkit`. */
const HK_SLEEP_VALUE = {
  inBed: 0,
  asleepUnspecified: 1,
  awake: 2,
  asleepCore: 3,
  asleepDeep: 4,
  asleepREM: 5,
} as const;

export interface HealthKitSleepSampleLike {
  value: number;
  startDate: Date | string;
  endDate: Date | string;
}

export interface HealthKitQuantitySampleLike {
  quantity: number;
  startDate: Date | string;
  endDate?: Date | string;
}

export interface HealthKitSamplesInput {
  sleepSamples: readonly HealthKitSleepSampleLike[];
  restingHeartRateSamples: readonly HealthKitQuantitySampleLike[];
  hrvSamples: readonly HealthKitQuantitySampleLike[];
  stepSamples: readonly HealthKitQuantitySampleLike[];
}

export interface HealthKitModuleLike {
  isHealthDataAvailableAsync(): Promise<boolean>;
  requestAuthorization(toRequest: {
    toRead?: readonly string[];
    toShare?: readonly string[];
  }): Promise<boolean>;
  queryCategorySamples(
    identifier: string,
    options: { limit: number; filter?: { date?: { startDate?: Date; endDate?: Date } } }
  ): Promise<readonly HealthKitSleepSampleLike[]>;
  queryQuantitySamples(
    identifier: string,
    options: {
      limit: number;
      unit?: string;
      filter?: { date?: { startDate?: Date; endDate?: Date } };
    }
  ): Promise<readonly HealthKitQuantitySampleLike[]>;
}

/** Aggregate raw Apple HealthKit samples into daily summaries (`hrvMetric: 'sdnn'`). */
export function aggregateHealthKitSamples(
  input: HealthKitSamplesInput
): DailyHealthSummaryInput[] {
  const byDay = new Map<string, DayAccumulator>();

  for (const sample of input.sleepSamples) {
    const mins = durationMinutes(sample.startDate, sample.endDate);
    if (mins <= 0 || sample.value === HK_SLEEP_VALUE.inBed) continue;
    const date = localDateFrom(sample.endDate);
    if (!date) continue;
    const acc = getOrCreateDay(byDay, date);
    if (sample.value === HK_SLEEP_VALUE.asleepDeep) {
      acc.sleepDeepMinutes += mins;
      acc.hasSleep = true;
    } else if (sample.value === HK_SLEEP_VALUE.asleepREM) {
      acc.sleepRemMinutes += mins;
      acc.hasSleep = true;
    } else if (sample.value === HK_SLEEP_VALUE.asleepCore) {
      acc.sleepLightMinutes += mins;
      acc.hasSleep = true;
    } else if (sample.value === HK_SLEEP_VALUE.asleepUnspecified) {
      acc.sleepUnspecifiedMinutes += mins;
      acc.hasSleep = true;
    } else if (sample.value === HK_SLEEP_VALUE.awake) {
      acc.sleepAwakeMinutes += mins;
    }
  }

  for (const sample of input.restingHeartRateSamples) {
    if (!Number.isFinite(sample.quantity) || sample.quantity <= 0) continue;
    const date = localDateFrom(sample.startDate);
    if (!date) continue;
    const acc = getOrCreateDay(byDay, date);
    acc.rhrSum += sample.quantity;
    acc.rhrCount += 1;
  }

  for (const sample of input.hrvSamples) {
    if (!Number.isFinite(sample.quantity) || sample.quantity < 0) continue;
    const date = localDateFrom(sample.startDate);
    if (!date) continue;
    const acc = getOrCreateDay(byDay, date);
    acc.hrvSum += sample.quantity;
    acc.hrvCount += 1;
  }

  for (const sample of input.stepSamples) {
    if (!Number.isFinite(sample.quantity) || sample.quantity < 0) continue;
    const date = localDateFrom(sample.startDate);
    if (!date) continue;
    const acc = getOrCreateDay(byDay, date);
    acc.stepsSum += sample.quantity;
    acc.hasSteps = true;
  }

  return finalizeDays(byDay, 'apple_healthkit', 'sdnn');
}

function loadHealthKitModule(): HealthKitModuleLike | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('@kingstinct/react-native-healthkit') as Partial<HealthKitModuleLike>;
    if (
      typeof mod.isHealthDataAvailableAsync === 'function' &&
      typeof mod.requestAuthorization === 'function' &&
      typeof mod.queryCategorySamples === 'function' &&
      typeof mod.queryQuantitySamples === 'function'
    ) {
      return mod as HealthKitModuleLike;
    }
    return null;
  } catch {
    return null;
  }
}

const HEALTHKIT_READ_TYPES = [
  'HKCategoryTypeIdentifierSleepAnalysis',
  'HKQuantityTypeIdentifierRestingHeartRate',
  'HKQuantityTypeIdentifierHeartRateVariabilitySDNN',
  'HKQuantityTypeIdentifierStepCount',
] as const;

export function createHealthKitBridge(moduleOverride?: HealthKitModuleLike | null): NativeHealthBridge {
  const getMod = () =>
    moduleOverride !== undefined ? moduleOverride : loadHealthKitModule();

  return {
    async isAvailable() {
      if (Platform.OS !== 'ios') return false;
      const mod = getMod();
      if (!mod) return false;
      try {
        return await mod.isHealthDataAvailableAsync();
      } catch {
        return false;
      }
    },
    async requestReadPermissions(): Promise<HealthConnectionStatus> {
      if (Platform.OS !== 'ios') return { ok: false, reason: 'unavailable' };
      const mod = getMod();
      if (!mod) return { ok: false, reason: 'requires_dev_build' };
      try {
        const available = await mod.isHealthDataAvailableAsync();
        if (!available) return { ok: false, reason: 'unavailable' };
        const granted = await mod.requestAuthorization({ toRead: HEALTHKIT_READ_TYPES });
        return granted ? { ok: true } : { ok: false, reason: 'denied' };
      } catch {
        return { ok: false, reason: 'requires_dev_build' };
      }
    },
    async fetchDailySummaries(startDate: string, endDate: string) {
      if (Platform.OS !== 'ios') return [];
      const mod = getMod();
      if (!mod) return [];
      const { start, end } = parseDateWindow(startDate, endDate);
      const dateFilter = { filter: { date: { startDate: start, endDate: end } }, limit: -1 };
      const [sleepSamples, restingHeartRateSamples, hrvSamples, stepSamples] = await Promise.all([
        mod.queryCategorySamples('HKCategoryTypeIdentifierSleepAnalysis', dateFilter),
        mod.queryQuantitySamples('HKQuantityTypeIdentifierRestingHeartRate', {
          ...dateFilter,
          unit: 'count/min',
        }),
        mod.queryQuantitySamples('HKQuantityTypeIdentifierHeartRateVariabilitySDNN', {
          ...dateFilter,
          unit: 'ms',
        }),
        mod.queryQuantitySamples('HKQuantityTypeIdentifierStepCount', {
          ...dateFilter,
          unit: 'count',
        }),
      ]);
      return aggregateHealthKitSamples({
        sleepSamples,
        restingHeartRateSamples,
        hrvSamples,
        stepSamples,
      });
    },
    async disconnect() {
      // iOS HealthKit does not expose programmatic permission revocation.
      // Local summaries are cleared by the store and syncing stops immediately.
    },
  };
}

// ----------------------------------------------------------- Health Connect

/** Numeric values match `SleepStageType` in `react-native-health-connect`. */
const HC_SLEEP_STAGE = {
  UNKNOWN: 0,
  AWAKE: 1,
  SLEEPING: 2,
  OUT_OF_BED: 3,
  LIGHT: 4,
  DEEP: 5,
  REM: 6,
} as const;

/** Numeric value matches `SdkAvailabilityStatus.SDK_AVAILABLE`. */
const HC_SDK_AVAILABLE = 3;

export interface HealthConnectSleepStageLike {
  startTime: string;
  endTime: string;
  stage: number;
}

export interface HealthConnectSleepRecordLike {
  startTime: string;
  endTime: string;
  stages?: readonly HealthConnectSleepStageLike[];
}

export interface HealthConnectRhrRecordLike {
  time: string;
  beatsPerMinute: number;
}

export interface HealthConnectHrvRecordLike {
  time: string;
  heartRateVariabilityMillis: number;
}

export interface HealthConnectStepsRecordLike {
  startTime: string;
  endTime: string;
  count: number;
}

export interface HealthConnectRecordsInput {
  sleepRecords: readonly HealthConnectSleepRecordLike[];
  rhrRecords: readonly HealthConnectRhrRecordLike[];
  hrvRecords: readonly HealthConnectHrvRecordLike[];
  stepRecords: readonly HealthConnectStepsRecordLike[];
}

export interface HealthConnectModuleLike {
  getSdkStatus(): Promise<number>;
  initialize(): Promise<boolean>;
  requestPermission(
    permissions: readonly { accessType: 'read'; recordType: string }[]
  ): Promise<readonly { accessType: string; recordType: string }[]>;
  readRecords(
    recordType: string,
    options: {
      timeRangeFilter: { operator: 'between'; startTime: string; endTime: string };
    }
  ): Promise<{ records: readonly unknown[] }>;
}

/** Aggregate raw Android Health Connect records into daily summaries (`hrvMetric: 'rmssd'`). */
export function aggregateHealthConnectRecords(
  input: HealthConnectRecordsInput
): DailyHealthSummaryInput[] {
  const byDay = new Map<string, DayAccumulator>();

  for (const record of input.sleepRecords) {
    const date = localDateFrom(record.endTime);
    if (!date) continue;
    const acc = getOrCreateDay(byDay, date);

    if (record.stages && record.stages.length > 0) {
      for (const stage of record.stages) {
        const mins = durationMinutes(stage.startTime, stage.endTime);
        if (mins <= 0) continue;
        if (stage.stage === HC_SLEEP_STAGE.DEEP) {
          acc.sleepDeepMinutes += mins;
          acc.hasSleep = true;
        } else if (stage.stage === HC_SLEEP_STAGE.REM) {
          acc.sleepRemMinutes += mins;
          acc.hasSleep = true;
        } else if (stage.stage === HC_SLEEP_STAGE.LIGHT) {
          acc.sleepLightMinutes += mins;
          acc.hasSleep = true;
        } else if (
          stage.stage === HC_SLEEP_STAGE.SLEEPING ||
          stage.stage === HC_SLEEP_STAGE.UNKNOWN
        ) {
          acc.sleepUnspecifiedMinutes += mins;
          acc.hasSleep = true;
        } else if (
          stage.stage === HC_SLEEP_STAGE.AWAKE ||
          stage.stage === HC_SLEEP_STAGE.OUT_OF_BED
        ) {
          acc.sleepAwakeMinutes += mins;
        }
      }
    } else {
      const mins = durationMinutes(record.startTime, record.endTime);
      if (mins > 0) {
        acc.sleepUnspecifiedMinutes += mins;
        acc.hasSleep = true;
      }
    }
  }

  for (const record of input.rhrRecords) {
    if (!Number.isFinite(record.beatsPerMinute) || record.beatsPerMinute <= 0) continue;
    const date = localDateFrom(record.time);
    if (!date) continue;
    const acc = getOrCreateDay(byDay, date);
    acc.rhrSum += record.beatsPerMinute;
    acc.rhrCount += 1;
  }

  for (const record of input.hrvRecords) {
    if (
      !Number.isFinite(record.heartRateVariabilityMillis) ||
      record.heartRateVariabilityMillis < 0
    ) {
      continue;
    }
    const date = localDateFrom(record.time);
    if (!date) continue;
    const acc = getOrCreateDay(byDay, date);
    acc.hrvSum += record.heartRateVariabilityMillis;
    acc.hrvCount += 1;
  }

  for (const record of input.stepRecords) {
    if (!Number.isFinite(record.count) || record.count < 0) continue;
    const date = localDateFrom(record.startTime);
    if (!date) continue;
    const acc = getOrCreateDay(byDay, date);
    acc.stepsSum += record.count;
    acc.hasSteps = true;
  }

  return finalizeDays(byDay, 'health_connect', 'rmssd');
}

function loadHealthConnectModule(): HealthConnectModuleLike | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('react-native-health-connect') as Partial<HealthConnectModuleLike>;
    if (
      typeof mod.getSdkStatus === 'function' &&
      typeof mod.initialize === 'function' &&
      typeof mod.requestPermission === 'function' &&
      typeof mod.readRecords === 'function'
    ) {
      return mod as HealthConnectModuleLike;
    }
    return null;
  } catch {
    return null;
  }
}

const HEALTH_CONNECT_READ_PERMISSIONS = [
  { accessType: 'read', recordType: 'SleepSession' },
  { accessType: 'read', recordType: 'RestingHeartRate' },
  { accessType: 'read', recordType: 'HeartRateVariabilityRmssd' },
  { accessType: 'read', recordType: 'Steps' },
] as const;

export function createHealthConnectBridge(
  moduleOverride?: HealthConnectModuleLike | null
): NativeHealthBridge {
  const getMod = () =>
    moduleOverride !== undefined ? moduleOverride : loadHealthConnectModule();

  return {
    async isAvailable() {
      if (Platform.OS !== 'android') return false;
      const mod = getMod();
      if (!mod) return false;
      try {
        const status = await mod.getSdkStatus();
        return status === HC_SDK_AVAILABLE;
      } catch {
        return false;
      }
    },
    async requestReadPermissions(): Promise<HealthConnectionStatus> {
      if (Platform.OS !== 'android') return { ok: false, reason: 'unavailable' };
      const mod = getMod();
      if (!mod) return { ok: false, reason: 'requires_dev_build' };
      try {
        const sdkStatus = await mod.getSdkStatus();
        if (sdkStatus !== HC_SDK_AVAILABLE) return { ok: false, reason: 'unavailable' };
        const initialized = await mod.initialize();
        if (!initialized) return { ok: false, reason: 'unavailable' };
        const granted = await mod.requestPermission(HEALTH_CONNECT_READ_PERMISSIONS);
        return granted.length > 0 ? { ok: true } : { ok: false, reason: 'denied' };
      } catch {
        return { ok: false, reason: 'requires_dev_build' };
      }
    },
    async fetchDailySummaries(startDate: string, endDate: string) {
      if (Platform.OS !== 'android') return [];
      const mod = getMod();
      if (!mod) return [];
      const { start, end } = parseDateWindow(startDate, endDate);
      const timeRangeFilter = {
        operator: 'between' as const,
        startTime: start.toISOString(),
        endTime: end.toISOString(),
      };
      const [sleepRes, rhrRes, hrvRes, stepsRes] = await Promise.all([
        mod.readRecords('SleepSession', { timeRangeFilter }),
        mod.readRecords('RestingHeartRate', { timeRangeFilter }),
        mod.readRecords('HeartRateVariabilityRmssd', { timeRangeFilter }),
        mod.readRecords('Steps', { timeRangeFilter }),
      ]);
      return aggregateHealthConnectRecords({
        sleepRecords: sleepRes.records as HealthConnectSleepRecordLike[],
        rhrRecords: rhrRes.records as HealthConnectRhrRecordLike[],
        hrvRecords: hrvRes.records as HealthConnectHrvRecordLike[],
        stepRecords: stepsRes.records as HealthConnectStepsRecordLike[],
      });
    },
    async disconnect() {
      // Per Health Connect guidance, avoid calling revokeAllPermissions() on a
      // disconnect toggle because revocation only applies after process restart.
      // Local summaries are cleared by the store and syncing stops immediately.
    },
  };
}

/** Register both native bridges once at startup (safe on Expo Go, web, and dev builds). */
export function registerAvailableNativeHealthBridges(): void {
  registerNativeHealthBridge('apple_healthkit', createHealthKitBridge());
  registerNativeHealthBridge('health_connect', createHealthConnectBridge());
}
