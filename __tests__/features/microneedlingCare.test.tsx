/**
 * Tests for the Dermarolling & Dermastamping care routine, visual guide panel,
 * soothing agents aftercare, and pre-session scalp safety gate.
 */
import { fireEvent, render, screen } from '@testing-library/react-native';
import { createElement, type ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import '@/i18n';
import CareRoutinePlayerScreen from '@/app/care/[id]';
import { getContent } from '@/content';
import { initialAppSnapshot, useAppStore } from '@/data/appStore';
import { listVisibleCareRoutines } from '@/features/careRoutines/careLogic';
import { findDoseLikeNumbers } from '../../scripts/copy-lint/dose';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => ({ id: 'microneedling_session' }),
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function withSafeArea(element: ReactElement) {
  return createElement(SafeAreaProvider, { initialMetrics: METRICS }, element);
}

function visibleText(): string {
  return screen
    .getAllByText(/.*/)
    .map((node) => {
      const children = node.props.children;
      return Array.isArray(children) ? children.join('') : String(children ?? '');
    })
    .join('\n');
}

beforeEach(() => {
  useAppStore.setState(initialAppSnapshot());
});

describe('Microneedling database content & visibility', () => {
  it('exposes microneedling_session and structured dermaroller/dermastamp guide', () => {
    const routines = listVisibleCareRoutines();
    const session = routines.find((r) => r.id === 'microneedling_session');
    expect(session).toBeDefined();
    expect(session?.steps).toHaveLength(5);

    const guide = getContent().care_routines.microneedling_guide;
    expect(guide).toBeDefined();
    expect(guide?.techniques.map((t) => t.id)).toEqual(['dermaroller', 'dermastamp']);
    expect(guide?.soothing_agents.gentle_options.length).toBeGreaterThanOrEqual(3);
    expect(guide?.soothing_agents.skip_for_24h.some((s) => /24 hours/i.test(s))).toBe(true);
    expect(guide?.hygiene_and_safety.length).toBeGreaterThanOrEqual(4);
  });
});

describe('CareRoutinePlayerScreen for microneedling_session', () => {
  it('blocks steps and shows dermatologist card when safety check is skipped', async () => {
    await render(withSafeArea(createElement(CareRoutinePlayerScreen)));

    expect(screen.getByTestId('microneedling-safety-gate')).toBeTruthy();
    expect(screen.queryByTestId('care-step-0')).toBeNull();

    await fireEvent.press(screen.getByTestId('microneedling-check-yes'));
    expect(screen.getByTestId('microneedling-skipped-dermatologist')).toBeTruthy();
    expect(screen.queryByTestId('care-step-0')).toBeNull();
  });

  it('unlocks timed steps, switches dermaroller/dermastamp guide, shows soothing agents, and logs completion', async () => {
    await render(withSafeArea(createElement(CareRoutinePlayerScreen)));

    await fireEvent.press(screen.getByTestId('microneedling-check-no'));
    expect(screen.getByTestId('care-step-0')).toBeTruthy();
    expect(screen.getByTestId('microneedling-guide-panel')).toBeTruthy();
    expect(screen.getByTestId('microneedling-technique-dermaroller')).toBeTruthy();
    expect(
      screen.getByTestId('microneedling-diagram-dermaroller', { includeHiddenElements: true })
    ).toBeTruthy();
    expect(screen.getByTestId('microneedling-soothing-card')).toBeTruthy();
    expect(screen.getByTestId('microneedling-hygiene-card')).toBeTruthy();

    // Switch to Dermastamp technique
    await fireEvent.press(screen.getByTestId('microneedling-technique-tabs-dermastamp'));
    expect(screen.getByTestId('microneedling-technique-dermastamp')).toBeTruthy();
    expect(
      screen.getByTestId('microneedling-diagram-dermastamp', { includeHiddenElements: true })
    ).toBeTruthy();

    const text = visibleText();
    expect(text).toMatch(/hyaluronic acid/i);
    expect(text).toMatch(/panthenol/i);
    expect(text).toMatch(/24 hours/i);

    // Ensure no numeric doses or banned phrases appear
    const doses = findDoseLikeNumbers(text).filter((m) => m.unit !== '%');
    expect(doses).toEqual([]);
    expect(text).not.toMatch(/\b(cure|guaranteed|regrow your hair|stop hair loss|clinically proven)\b/i);

    // Step through all 5 steps to complete and log the session
    for (let i = 0; i < 5; i += 1) {
      await fireEvent.press(screen.getByTestId('care-step-next'));
    }
    expect(screen.getByTestId('care-completed')).toBeTruthy();
    const runs = useAppStore.getState().routineRuns;
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({
      routineKind: 'care',
      routineId: 'microneedling_session',
      status: 'completed',
    });
  });
});
