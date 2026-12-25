/**
 * Feature UI integration tests:
 * - Learn screen hides flagged entries (traction, oily_flat, dry_damaged, caffeine myth,
 *   saw_palmetto cautions, local_examples), shows them in the shipped content, and runs neutral ingredient checker.
 * - Onboarding age gate blocks under-18 and advances for 18+.
 * - No rendered screen outside label_facts / mix contains numeric dose instructions.
 */
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import '@/i18n';
import CalmScreen from '@/app/(tabs)/calm/index';
import LearnScreen from '@/app/(tabs)/learn/index';
import ProgressScreen from '@/app/(tabs)/progress/index';
import PhotosScreen from '@/app/photos/index';
import ProfileScreen from '@/app/profile';
import { clearContentOverride, getContent, setContentOverride } from '@/content';
import { initialAppSnapshot, useAppStore } from '@/data/appStore';
import { OnboardingFlow } from '@/features/onboarding/OnboardingFlow';
import { findDoseLikeNumbers } from '../../scripts/copy-lint/dose';
import { flaggedDb } from '../../test-utils/flaggedContent';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => ({}),
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function withSafeArea(element: ReactElement) {
  return <SafeAreaProvider initialMetrics={METRICS}>{element}</SafeAreaProvider>;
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

afterEach(() => {
  clearContentOverride();
});

beforeEach(() => {
  useAppStore.setState(initialAppSnapshot());
});

describe('Learn screen: review flags and ingredient checker', () => {
  it('shows the shipped content, including saw palmetto cautions', async () => {
    const content = getContent();
    await render(withSafeArea(<LearnScreen />));
    expect(screen.getByText('Traction alopecia')).toBeTruthy();
    expect(screen.getByTestId('content-source-note').props.children).toBe(
      'Compiled from published research. Not reviewed by a doctor.'
    );

    await fireEvent.press(screen.getByTestId('learn-tabs-shampoo'));
    expect(screen.getByTestId('shampoo-profile-oily_flat')).toBeTruthy();
    expect(screen.getByTestId('shampoo-profile-dry_damaged')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('learn-tabs-nutrition'));
    const sawPalmetto = content.nutrition.supplements.find((s) => s.id === 'saw_palmetto')!;
    await fireEvent.press(screen.getByTestId('supplement-card-saw_palmetto'));
    expect(screen.getByText(sawPalmetto.cautions)).toBeTruthy();
    expect(screen.getByTestId('nutrition-local-examples')).toBeTruthy();
  });

  it('hides flagged content across Evidence, Shampoo, and Food tabs', async () => {
    setContentOverride(flaggedDb());
    const content = getContent();
    await render(withSafeArea(<LearnScreen />));

    // Evidence tab: traction alopecia (needs_source) is hidden; AGA is visible
    expect(screen.getByText('Pattern hair loss (androgenetic alopecia)')).toBeTruthy();
    expect(screen.queryByText('Traction alopecia')).toBeNull();
    // Community guides are never shown
    expect(screen.queryByText(/r\/tressless/i)).toBeNull();

    // Switch to Shampoo tab: oily_flat, dry_damaged, and caffeine myth are hidden
    await fireEvent.press(screen.getByTestId('learn-tabs-shampoo'));
    expect(screen.queryByTestId('shampoo-profile-oily_flat')).toBeNull();
    expect(screen.queryByTestId('shampoo-profile-dry_damaged')).toBeNull();
    expect(screen.getByTestId('shampoo-profile-balanced')).toBeTruthy();
    expect(screen.queryByText(/Caffeine or 'anti-hair-loss'/i)).toBeNull();

    // Ingredient checker works case-insensitively with neutral wording
    await fireEvent.changeText(
      screen.getByTestId('ingredient-checker-input'),
      'AQUA, FRAGRANCE, Sodium-Lauryl-Sulfate, Ketoconazole'
    );
    const checkerText = visibleText();
    expect(checkerText).toContain('Contains 2 ingredients some sensitive scalps react to');
    expect(checkerText).not.toMatch(/\b(bad|unsafe|toxic|dangerous)\b/i);

    // Switch to Food tab: saw_palmetto cautions and local_examples are hidden
    await fireEvent.press(screen.getByTestId('learn-tabs-nutrition'));
    const sawPalmetto = content.nutrition.supplements.find((s) => s.id === 'saw_palmetto')!;
    await fireEvent.press(screen.getByTestId('supplement-card-saw_palmetto'));
    expect(screen.getByText(sawPalmetto.what_studies_found)).toBeTruthy();
    expect(screen.queryByText(sawPalmetto.cautions)).toBeNull();
    expect(screen.queryByTestId('nutrition-local-examples')).toBeNull();
    // Biotin blood-test notice triggers when biotin is logged
    await fireEvent.changeText(screen.getByTestId('supplement-name-input'), 'Biotin');
    await fireEvent.press(screen.getByTestId('supplement-add-button'));
    expect(screen.getByTestId('biotin-blood-test-notice')).toBeTruthy();
  });
});

describe('Calm check-ins', () => {
  it('suggests no answer, saves the chosen one and then shows it as done', async () => {
    await render(withSafeArea(<CalmScreen />));
    expect(screen.getByTestId('morning-save').props.accessibilityState).toMatchObject({
      disabled: true,
    });
    await fireEvent.press(screen.getByTestId('morning-sleep-4'));
    await fireEvent.press(screen.getByTestId('morning-save'));
    expect(useAppStore.getState().morningCheckins).toMatchObject([{ sleepQuality: 4 }]);
    expect(screen.getByText('Saved for today: 4 out of 5.')).toBeTruthy();
  });

  it('keeps the stress rating given after a breathing session', async () => {
    await render(withSafeArea(<CalmScreen />));
    await fireEvent.press(screen.getByTestId('breathing-start'));
    await fireEvent.press(screen.getByTestId('breathing-stop'));
    await fireEvent.press(screen.getByTestId('breathing-after-2'));
    expect(useAppStore.getState().breathingSessions).toMatchObject([{ stressAfter: 2 }]);
  });
});

describe('Onboarding flow', () => {
  it('blocks under-18 users and allows adults to progress through notice and consent', async () => {
    const onComplete = jest.fn();
    await render(withSafeArea(<OnboardingFlow onComplete={onComplete} />));

    await fireEvent.press(screen.getByTestId('onboarding-age-under'));
    expect(screen.getByTestId('onboarding-age-blocked')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('onboarding-age-blocked-action'));
    await fireEvent.press(screen.getByTestId('onboarding-age-confirm'));
    expect(screen.getByTestId('onboarding-notice')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('onboarding-notice-accept'));
    expect(screen.getByTestId('onboarding-consent-local')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('onboarding-back'));
    expect(screen.getByTestId('onboarding-notice')).toBeTruthy();
  });
});

describe('No screen renders a numeric dose outside label_facts and mix', () => {
  it.each([
    ['CalmScreen', () => <CalmScreen />],
    ['ProgressScreen', () => <ProgressScreen />],
    ['PhotosScreen', () => <PhotosScreen />],
    ['ProfileScreen', () => <ProfileScreen />],
  ])('%s renders zero numeric doses', async (_name, makeEl) => {
    await render(withSafeArea(makeEl()));
    const text = visibleText();
    const doses = findDoseLikeNumbers(text).filter((m) => m.unit !== '%');
    expect(doses).toEqual([]);
  });
});
