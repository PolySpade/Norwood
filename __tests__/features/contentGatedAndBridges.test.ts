import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { createElement, type ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import '@/i18n';
import { flaggedDb } from '../../test-utils/flaggedContent';
import CalmScreen from '@/app/(tabs)/calm/index';
import LearnScreen from '@/app/(tabs)/learn/index';
import {
  clearContentOverride,
  getContent,
  setContentOverride,
  setRemoteFlagOverrides,
} from '@/content';
import { initialAppSnapshot, useAppStore } from '@/data/appStore';
import { listVisibleBreathingPresets } from '@/features/calm/calmLogic';
import {
  createEntitlements,
  FREE_PHOTO_SESSION_LIMIT,
  getBillingAdapter,
  noopBillingAdapter,
  setBillingAdapter,
  type BillingAdapter,
} from '@/features/entitlements/entitlements';
import {
  appleHealthKitProvider,
  buildSampleHealthSummaries,
  clearNativeHealthBridges,
  GOOGLE_HEALTH_API_BASE,
  HEALTH_DATA_PROVIDERS,
  healthConnectProvider,
  registerNativeHealthBridge,
  type NativeHealthBridge,
} from '@/features/health/providers';
import { listVisibleExplainers } from '@/features/learn/explainersLogic';
import { LearnExplainers } from '@/features/learn/LearnExplainers';
import * as playerFeedback from '@/features/routines/playerFeedback';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => ({}),
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function withSafeArea(element: ReactElement) {
  return createElement(SafeAreaProvider, { initialMetrics: METRICS }, element);
}

function cloneDb(): Record<string, unknown> {
  return flaggedDb() as unknown as Record<string, unknown>;
}

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  setRemoteFlagOverrides({});
  clearContentOverride();
  clearNativeHealthBridges();
  setBillingAdapter(noopBillingAdapter);
  useAppStore.setState(initialAppSnapshot());
});

describe('Content-gated Learn explainers', () => {
  it('lists the bundled explainers, each with sources, and renders them on Learn', async () => {
    const bundled = listVisibleExplainers(getContent());
    expect(bundled.map((e) => e.id)).toEqual([
      'hair_cycle',
      'results_timeline',
      'early_shedding',
      'shedding_vs_breakage',
      'traction_hairstyles',
      'hair_transplant',
    ]);
    for (const explainer of bundled) {
      expect(explainer.summary).toBeTruthy();
      expect(explainer.limitations).toBeTruthy();
      expect(explainer.sources.length).toBeGreaterThan(0);
      expect(explainer.hasPendingFieldReview).toBe(false);
    }

    await render(withSafeArea(createElement(LearnScreen)));
    expect(screen.getByTestId('learn-explainers')).toBeTruthy();
    expect(screen.queryByText(/r\/tressless/i)).toBeNull();
  });

  it('renders nothing when the database has no explainers', async () => {
    const updated = cloneDb();
    (updated.meta as Record<string, unknown>).version = '99.0.0';
    delete updated.explainers;
    expect(setContentOverride(updated).accepted).toBe(true);
    expect(listVisibleExplainers(getContent())).toEqual([]);

    const rendered = await render(createElement(LearnExplainers));
    expect(rendered.toJSON()).toBeNull();
  });

  it('renders explicit explainers only when unflagged or cleared live via reviewFlagStore', async () => {
    const updated = cloneDb();
    (updated.meta as Record<string, unknown>).version = '99.0.0';
    updated.explainers = [
      {
        id: 'four_mechanisms',
        title: 'Four core mechanisms',
        summary: 'Different interventions act through distinct pathways.',
        grade: 'B',
        mechanisms: ['Follicle blood flow support', 'Androgen pathway'],
        limitations: 'Evidence strength varies by option.',
        sources: ['https://pubmed.ncbi.nlm.nih.gov/12345/'],
        needs_clinical_review: true,
      },
      {
        id: 'shedding_vs_breakage',
        title: 'Shedding versus breakage',
        summary: 'Full-length strands vs shorter snapped fragments.',
        cautions: 'Draft caution pending clinician sign-off.',
        cautions_needs_clinical_review: true,
      },
    ];
    expect(setContentOverride(updated).accepted).toBe(true);

    // Only the unflagged entry is visible initially; flagged field shows pending badge.
    const initialList = listVisibleExplainers(getContent());
    expect(initialList.map((e) => e.id)).toEqual(['shedding_vs_breakage']);
    expect(initialList[0]?.cautions).toBeNull();
    expect(initialList[0]?.hasPendingFieldReview).toBe(true);

    await render(withSafeArea(createElement(LearnScreen)));
    expect(screen.getByTestId('learn-explainers')).toBeTruthy();
    expect(screen.getByTestId('explainer-shedding_vs_breakage')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('explainer-shedding_vs_breakage'));
    expect(screen.getByText('Clinical review pending')).toBeTruthy();
    expect(screen.queryByText('Draft caution pending clinician sign-off.')).toBeNull();
    expect(screen.queryByTestId('explainer-four_mechanisms')).toBeNull();

    // Live reviewFlagStore override clears `four_mechanisms` without remounting!
    await act(async () => {
      setRemoteFlagOverrides({
        'explainers:four_mechanisms:needs_clinical_review': 'cleared',
      });
    });

    expect(screen.getByTestId('explainer-four_mechanisms')).toBeTruthy();
    expect(screen.getByText('Four core mechanisms')).toBeTruthy();

    // Resetting overrides hides it again dynamically.
    await act(async () => {
      setRemoteFlagOverrides({});
    });
    expect(screen.queryByTestId('explainer-four_mechanisms')).toBeNull();
  });
});

describe('Content-gated breathing presets & CalmScreen feedback', () => {
  it('shows the bundled breathing presets, and hides them while paced_breathing is flagged', () => {
    expect(listVisibleBreathingPresets(getContent())).toHaveLength(3);
    setContentOverride(flaggedDb());
    expect(listVisibleBreathingPresets(getContent())).toEqual([]);

    setRemoteFlagOverrides({ 'stress_and_recovery_tools:paced_breathing:needs_source': 'cleared' });
    expect(listVisibleBreathingPresets(getContent()).map((p) => p.id)).toEqual([
      'gentle_4_0_6',
      'calm_4_2_6',
      'steady_4_4_4',
    ]);
    setRemoteFlagOverrides({});

    const updated = cloneDb();
    (updated.meta as Record<string, unknown>).version = '99.0.0';
    const tools = updated.stress_and_recovery_tools as Record<string, unknown>[];
    const breathing = tools.find((t) => t.id === 'paced_breathing')!;
    breathing.presets = [
      {
        id: 'calm_4_2_6',
        label: '4-2-6 Calm',
        inhale_seconds: 4,
        hold_seconds: 2,
        exhale_seconds: 6,
        duration_minutes: 3,
      },
      {
        id: 'draft_preset',
        label: 'Draft preset',
        inhale_seconds: 5,
        hold_seconds: 5,
        exhale_seconds: 5,
        duration_minutes: 4,
        needs_source: true,
      },
    ];
    expect(setContentOverride(updated).accepted).toBe(true);

    // Still [] while `paced_breathing` carries `needs_source: true`.
    expect(listVisibleBreathingPresets(getContent())).toEqual([]);

    // Once `paced_breathing` clears, unflagged presets appear (flagged draft preset stays hidden).
    setRemoteFlagOverrides({ 'stress_and_recovery_tools:paced_breathing:needs_source': 'cleared' });
    expect(listVisibleBreathingPresets(getContent())).toEqual([
      {
        id: 'calm_4_2_6',
        label: '4-2-6 Calm',
        inhaleSeconds: 4,
        holdSeconds: 2,
        exhaleSeconds: 6,
        durationMinutes: 3,
      },
    ]);
  });

  it('updates CalmScreen dynamically on live flag changes and applies selected preset', async () => {
    const updated = cloneDb();
    (updated.meta as Record<string, unknown>).version = '99.0.0';
    const tools = updated.stress_and_recovery_tools as Record<string, unknown>[];
    const breathing = tools.find((t) => t.id === 'paced_breathing')!;
    breathing.presets = [
      {
        id: 'box_4_4_4',
        label: '4-4-4 Steady',
        inhale_seconds: 5,
        hold_seconds: 3,
        exhale_seconds: 7,
        duration_minutes: 4,
      },
    ];
    expect(setContentOverride(updated).accepted).toBe(true);

    await render(withSafeArea(createElement(CalmScreen)));
    expect(screen.getByTestId('breathing-custom-only-badge')).toBeTruthy();
    expect(screen.queryByTestId('breathing-presets-section')).toBeNull();

    // Clear paced_breathing live -> preset section and evidence copy appear dynamically.
    await act(async () => {
      setRemoteFlagOverrides({ 'stress_and_recovery_tools:paced_breathing:needs_source': 'cleared' });
    });

    expect(screen.queryByTestId('breathing-custom-only-badge')).toBeNull();
    expect(screen.getByTestId('breathing-presets-section')).toBeTruthy();
    expect(screen.getByText('Guided timer with inhale and exhale pacing, 2 to 10 minutes')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('breathing-preset-box_4_4_4'));
    expect(screen.getByText('In 5, hold 3, out 7 · 4 min')).toBeTruthy();
  });

  it('wires keep-awake, haptics toggle, phase haptics, and completion haptic in CalmScreen', async () => {
    jest.useFakeTimers();
    const keepAwakeSpy = jest
      .spyOn(playerFeedback, 'activateSessionKeepAwake')
      .mockResolvedValue();
    const deactivateKeepAwakeSpy = jest
      .spyOn(playerFeedback, 'deactivateSessionKeepAwake')
      .mockImplementation(() => {});
    const pulseSpy = jest.spyOn(playerFeedback, 'triggerPulseHaptic').mockResolvedValue();
    const completeSpy = jest
      .spyOn(playerFeedback, 'triggerCompletionHaptic')
      .mockResolvedValue();

    await render(withSafeArea(createElement(CalmScreen)));

    // Turn vibration off and back on
    const haptics = () => screen.getByTestId('breathing-haptics-toggle');
    if (!screen.queryByTestId('breathing-haptics-toggle')) {
      await fireEvent.press(screen.getByTestId('breathing-custom'));
    }
    expect(haptics().props.accessibilityState).toMatchObject({ checked: true });
    await fireEvent.press(haptics());
    expect(haptics().props.accessibilityState).toMatchObject({ checked: false });
    await fireEvent.press(haptics());
    expect(haptics().props.accessibilityState).toMatchObject({ checked: true });

    // Shorten the default 3 minutes to 2
    await fireEvent.press(screen.getByLabelText('Less: Length (min)'));
    expect(screen.getByText(/ · 2 min$/)).toBeTruthy();

    await fireEvent.press(screen.getByTestId('breathing-start'));
    expect(keepAwakeSpy).toHaveBeenCalledWith('calm-paced-breathing');

    // Default inhale=4s: at 4000ms phase transitions from inhale -> hold
    await act(async () => {
      jest.advanceTimersByTime(4000);
    });
    expect(pulseSpy).toHaveBeenCalledWith(true);

    // Advance remaining 116s to finish 2-minute (120s) session
    await act(async () => {
      jest.advanceTimersByTime(116000);
    });
    expect(completeSpy).toHaveBeenCalledWith(true);
    expect(deactivateKeepAwakeSpy).toHaveBeenCalledWith('calm-paced-breathing');
    expect(screen.getByText('Breathing session saved.')).toBeTruthy();
  }, 15000);
});

describe('Health providers: NativeHealthBridge & buildSampleHealthSummaries', () => {
  it('keeps GOOGLE_HEALTH_API_BASE and excludes Fitbit', () => {
    expect(GOOGLE_HEALTH_API_BASE).toBe('https://health.googleapis.com/v4');
    expect(HEALTH_DATA_PROVIDERS.map((p) => p.id)).toEqual([
      'apple_healthkit',
      'health_connect',
      'google_health',
    ]);
  });

  it('delegates to registered NativeHealthBridge and restores defaults when cleared', async () => {
    expect(await appleHealthKitProvider.fetchDailySummaries('2026-12-01', '2026-12-08')).toEqual([]);
    expect(await healthConnectProvider.fetchDailySummaries('2026-12-01', '2026-12-08')).toEqual([]);

    const sampleHk = buildSampleHealthSummaries('apple_healthkit', '2026-12-08', 2);
    const hkBridge: NativeHealthBridge = {
      isAvailable: jest.fn().mockResolvedValue(true),
      requestReadPermissions: jest.fn().mockResolvedValue({ ok: true }),
      fetchDailySummaries: jest.fn().mockResolvedValue(sampleHk),
      disconnect: jest.fn().mockResolvedValue(undefined),
    };
    const sampleHc = buildSampleHealthSummaries('health_connect', '2026-12-08', 2);
    const hcBridge: NativeHealthBridge = {
      isAvailable: jest.fn().mockResolvedValue(true),
      requestReadPermissions: jest.fn().mockResolvedValue({ ok: true }),
      fetchDailySummaries: jest.fn().mockResolvedValue(sampleHc),
      disconnect: jest.fn().mockResolvedValue(undefined),
    };

    registerNativeHealthBridge('apple_healthkit', hkBridge);
    registerNativeHealthBridge('health_connect', hcBridge);

    expect(await appleHealthKitProvider.isAvailable()).toBe(true);
    expect(await appleHealthKitProvider.requestReadPermissions()).toEqual({ ok: true });
    expect(await appleHealthKitProvider.fetchDailySummaries('2026-12-07', '2026-12-08')).toEqual(
      sampleHk
    );
    await appleHealthKitProvider.disconnect();
    expect(hkBridge.disconnect).toHaveBeenCalledTimes(1);

    expect(await healthConnectProvider.isAvailable()).toBe(true);
    expect(await healthConnectProvider.requestReadPermissions()).toEqual({ ok: true });
    expect(await healthConnectProvider.fetchDailySummaries('2026-12-07', '2026-12-08')).toEqual(
      sampleHc
    );
    await healthConnectProvider.disconnect();
    expect(hcBridge.disconnect).toHaveBeenCalledTimes(1);

    clearNativeHealthBridges();
    expect(await appleHealthKitProvider.fetchDailySummaries('2026-12-07', '2026-12-08')).toEqual([]);
    expect(await healthConnectProvider.fetchDailySummaries('2026-12-07', '2026-12-08')).toEqual([]);
  });

  it('builds sample summaries respecting SDNN vs RMSSD HRV separation', () => {
    const hk = buildSampleHealthSummaries('apple_healthkit', '2026-12-08', 7);
    expect(hk).toHaveLength(7);
    expect(hk[0]?.localDate).toBe('2026-12-02');
    expect(hk[6]?.localDate).toBe('2026-12-08');
    expect(hk.every((d) => d.provider === 'apple_healthkit' && d.hrvMetric === 'sdnn' && d.hrvValue !== null)).toBe(true);

    const hc = buildSampleHealthSummaries('health_connect', '2026-12-08', 5);
    expect(hc).toHaveLength(5);
    expect(hc.every((d) => d.provider === 'health_connect' && d.hrvMetric === 'rmssd' && d.hrvValue !== null)).toBe(true);

    const gh = buildSampleHealthSummaries('google_health', '2026-12-08', 3);
    expect(gh).toHaveLength(3);
    expect(gh.every((d) => d.provider === 'google_health' && d.hrvMetric === 'rmssd' && d.hrvValue !== null)).toBe(true);
  });
});

describe('Entitlements & BillingAdapter seam', () => {
  it('preserves existing entitlement APIs and provides noopBillingAdapter + setter', async () => {
    expect(FREE_PHOTO_SESSION_LIMIT).toBe(2);
    expect(createEntitlements('free').canUse('habits')).toBe(true);
    expect(createEntitlements('paid').canUse('doctor_export')).toBe(true);

    expect(getBillingAdapter()).toBe(noopBillingAdapter);
    expect(await noopBillingAdapter.isAvailable()).toBe(false);
    expect(await noopBillingAdapter.getProducts()).toEqual([]);
    expect(await noopBillingAdapter.purchase('pro_monthly')).toEqual({
      ok: false,
      reason: 'unavailable',
    });
    expect(await noopBillingAdapter.restorePurchases()).toEqual({
      ok: false,
      reason: 'unavailable',
    });
    expect(await noopBillingAdapter.getCurrentTier()).toBe('free');

    const mockBilling: BillingAdapter = {
      isAvailable: async () => true,
      getProducts: async () => [
        { id: 'pro_annual', title: 'Annual Plan', localizedPrice: '$19.99', period: 'annual' },
      ],
      purchase: async (productId) => ({ ok: true, tier: 'paid', productId }),
      restorePurchases: async () => ({ ok: true, tier: 'paid' }),
      getCurrentTier: async () => 'paid',
    };

    setBillingAdapter(mockBilling);
    expect(getBillingAdapter()).toBe(mockBilling);
    expect(await getBillingAdapter().isAvailable()).toBe(true);
    expect(await getBillingAdapter().purchase('pro_annual')).toEqual({
      ok: true,
      tier: 'paid',
      productId: 'pro_annual',
    });
    expect(await getBillingAdapter().getCurrentTier()).toBe('paid');
  });
});
