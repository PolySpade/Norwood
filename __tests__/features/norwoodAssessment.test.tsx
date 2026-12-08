/**
 * Tests for the Hairline Pattern & Hamilton–Norwood Scale self-check assessment:
 * - Pure pattern + depth + crown -> Norwood stage mapping (I through VII)
 * - Diffuse / part-line handling
 * - Local `hairProfile.answers` persistence round-trip
 * - Full UI flow on `AssessmentScreen` (step 1 -> 2 -> 3 -> result -> fine-tune -> save)
 * - Zero numeric dose instructions on the rendered screen
 */
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import '@/i18n';
import AssessmentScreen from '@/app/assessment/index';
import { initialAppSnapshot, useAppStore } from '@/data/appStore';
import {
  ANSWER_KEY_NORWOOD,
  ANSWER_KEY_PATTERN,
  evaluateNorwoodAssessment,
  formatNorwoodCode,
  formatPatternCode,
  readSavedAssessment,
  writeAssessmentToAnswers,
} from '@/features/assessment/norwoodAssessment';
import { findDoseLikeNumbers } from '../../scripts/copy-lint/dose';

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

beforeEach(() => {
  useAppStore.setState(initialAppSnapshot());
});

describe('evaluateNorwoodAssessment logic', () => {
  it('maps hairline patterns (Full, M, O, M+O, U, Diffuse) and depths to Norwood I–VII', () => {
    expect(
      evaluateNorwoodAssessment({ pattern: 'full', templeDepth: 'none', crownDensity: 'full' })
        .norwoodStage
    ).toBe('1');

    expect(
      evaluateNorwoodAssessment({ pattern: 'm_shape', templeDepth: 'slight', crownDensity: 'full' })
        .norwoodStage
    ).toBe('2');

    expect(
      evaluateNorwoodAssessment({
        pattern: 'm_shape',
        templeDepth: 'moderate',
        crownDensity: 'full',
      }).norwoodStage
    ).toBe('3');

    expect(
      evaluateNorwoodAssessment({
        pattern: 'o_shape',
        templeDepth: 'slight',
        crownDensity: 'clear_with_bridge',
      }).norwoodStage
    ).toBe('3_vertex');

    expect(
      evaluateNorwoodAssessment({
        pattern: 'm_and_o',
        templeDepth: 'moderate',
        crownDensity: 'clear_with_bridge',
      }).norwoodStage
    ).toBe('4');

    expect(
      evaluateNorwoodAssessment({
        pattern: 'm_and_o',
        templeDepth: 'deep',
        crownDensity: 'narrow_bridge',
      }).norwoodStage
    ).toBe('5');

    expect(
      evaluateNorwoodAssessment({
        pattern: 'u_shape',
        templeDepth: 'deep',
        crownDensity: 'merged',
      }).norwoodStage
    ).toBe('6');

    expect(
      evaluateNorwoodAssessment({
        pattern: 'u_shape',
        templeDepth: 'deep',
        crownDensity: 'narrow_band',
      }).norwoodStage
    ).toBe('7');

    const diffuse = evaluateNorwoodAssessment({
      pattern: 'diffuse',
      templeDepth: 'slight',
      crownDensity: 'mild',
    });
    expect(diffuse.isDiffusePattern).toBe(true);
    expect(diffuse.norwoodStage).toBe('2');
  });

  it('round-trips saved assessment cleanly through hairProfile.answers', () => {
    const result = evaluateNorwoodAssessment({
      pattern: 'm_and_o',
      templeDepth: 'moderate',
      crownDensity: 'clear_with_bridge',
    });
    const merged = writeAssessmentToAnswers({ scalp: ['oily'] }, result, '2026-12-07');
    expect(merged.scalp).toEqual(['oily']);
    expect(merged[ANSWER_KEY_PATTERN]).toBe('m_and_o');
    expect(merged[ANSWER_KEY_NORWOOD]).toBe('4');

    const restored = readSavedAssessment(merged);
    expect(restored).toEqual({
      pattern: 'm_and_o',
      norwoodStage: '4',
      templeDepth: 'moderate',
      crownDensity: 'clear_with_bridge',
      isDiffusePattern: false,
      assessedAt: '2026-12-07',
    });
    expect(formatPatternCode(restored!.pattern)).toBe('M + O');
    expect(formatNorwoodCode(restored!.norwoodStage)).toBe('IV');
  });
});

describe('AssessmentScreen UI flow', () => {
  it('guides the user through pattern -> temples -> crown -> Norwood result and saves locally', async () => {
    await render(withSafeArea(<AssessmentScreen />));

    // Step 1: Select M-shape pattern
    expect(screen.getByTestId('assessment-step-pattern')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('assessment-pattern-m_shape'));
    await fireEvent.press(screen.getByTestId('assessment-pattern-next'));

    // Step 2: Select moderate temple depth
    expect(screen.getByTestId('assessment-step-temples')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('assessment-temple-moderate'));
    await fireEvent.press(screen.getByText('Continue'));

    // Step 3: Select full crown coverage
    expect(screen.getByTestId('assessment-step-crown')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('assessment-crown-full'));
    await fireEvent.press(screen.getByText('See my Norwood level'));

    // Result: Pattern M-shape + Norwood III
    expect(screen.getByTestId('assessment-result-card')).toBeTruthy();
    expect(visibleText()).toContain('Norwood III');
    expect(visibleText()).toContain('Pattern: M-shape');

    // Fine-tune on visual scale to Norwood IV and save locally
    await fireEvent.press(screen.getByTestId('assessment-scale-4'));
    expect(visibleText()).toContain('Norwood IV');

    await fireEvent.press(screen.getByTestId('assessment-save-button'));
    expect(screen.getByTestId('assessment-saved-notice')).toBeTruthy();

    const saved = readSavedAssessment(useAppStore.getState().hairProfile.answers);
    expect(saved?.pattern).toBe('m_shape');
    expect(saved?.norwoodStage).toBe('4');

    // Ensure zero dose-like strings are rendered
    const doses = findDoseLikeNumbers(visibleText()).filter((m) => m.unit !== '%');
    expect(doses).toEqual([]);
  });

  it('shows the diffuse pattern note when Diffuse / Part is selected', async () => {
    await render(withSafeArea(<AssessmentScreen />));

    await fireEvent.press(screen.getByTestId('assessment-pattern-diffuse'));
    await fireEvent.press(screen.getByTestId('assessment-pattern-next'));
    await fireEvent.press(screen.getByText('Continue'));
    await fireEvent.press(screen.getByText('See my Norwood level'));

    expect(screen.getByTestId('assessment-diffuse-note')).toBeTruthy();
  });
});
