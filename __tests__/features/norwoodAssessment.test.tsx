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
  ANSWER_KEY_HISTORY,
  ANSWER_KEY_LUDWIG,
  ANSWER_KEY_NORWOOD,
  ANSWER_KEY_PATTERN,
  ANSWER_KEY_SCALE,
  ANSWER_KEY_SINCLAIR,
  deriveLudwigFromSinclair,
  deriveSinclairFromLudwig,
  deriveSinclairGrade,
  evaluateNorwoodAssessment,
  formatAssessmentStageLabel,
  formatLudwigCode,
  formatNorwoodCode,
  formatPatternCode,
  formatSinclairCode,
  readAssessmentHistory,
  readSavedAssessment,
  writeAssessmentToAnswers,
} from '@/features/assessment/norwoodAssessment';
import { buildDoctorExport } from '@/features/insights/doctorExport';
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
    expect(Array.isArray(merged[ANSWER_KEY_HISTORY])).toBe(true);
  });

  it('tracks multi-date assessment history newest-first and upserts same-day entries', () => {
    const first = evaluateNorwoodAssessment({
      pattern: 'm_shape',
      templeDepth: 'slight',
      crownDensity: 'full',
    });
    const second = evaluateNorwoodAssessment({
      pattern: 'm_shape',
      templeDepth: 'moderate',
      crownDensity: 'full',
    });
    const thirdSameDay = evaluateNorwoodAssessment({
      pattern: 'm_and_o',
      templeDepth: 'moderate',
      crownDensity: 'clear_with_bridge',
    });

    let answers = writeAssessmentToAnswers({}, first, '2026-10-01');
    answers = writeAssessmentToAnswers(answers, second, '2026-12-01');
    answers = writeAssessmentToAnswers(answers, thirdSameDay, '2026-12-01');

    const history = readAssessmentHistory(answers);
    expect(history).toHaveLength(2);
    expect(history[0]).toMatchObject({
      assessedAt: '2026-12-01',
      pattern: 'm_and_o',
      norwoodStage: '4',
    });
    expect(history[1]).toMatchObject({
      assessedAt: '2026-10-01',
      pattern: 'm_shape',
      norwoodStage: '2',
    });
  });
});

describe('AssessmentScreen UI flow', () => {
  it('guides the user through pattern -> temples -> crown -> Norwood result and saves locally', async () => {
    await render(withSafeArea(<AssessmentScreen />));

    // Step 1: Select M-shape pattern
    expect(screen.getByTestId('assessment-step-pattern')).toBeTruthy();
    // Nothing is chosen in advance.
    expect(screen.getByTestId('assessment-pattern-next').props.accessibilityState).toMatchObject({
      disabled: true,
    });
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
    expect(screen.getByTestId('assessment-history-card')).toBeTruthy();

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

  it('derives, switches, saves, and exports Sinclair (1–5) and Ludwig (I–III) scales', async () => {
    expect(
      deriveSinclairGrade({ pattern: 'full', templeDepth: 'none', crownDensity: 'full' })
    ).toBe('1');
    expect(
      deriveSinclairGrade({ pattern: 'diffuse', templeDepth: 'slight', crownDensity: 'mild' })
    ).toBe('2');
    expect(
      deriveSinclairGrade({
        pattern: 'o_shape',
        templeDepth: 'slight',
        crownDensity: 'clear_with_bridge',
      })
    ).toBe('3');
    expect(
      deriveSinclairGrade({
        pattern: 'm_and_o',
        templeDepth: 'deep',
        crownDensity: 'narrow_bridge',
      })
    ).toBe('4');
    expect(
      deriveSinclairGrade({
        pattern: 'u_shape',
        templeDepth: 'deep',
        crownDensity: 'merged',
      })
    ).toBe('5');

    expect(deriveLudwigFromSinclair('1')).toBe('1');
    expect(deriveLudwigFromSinclair('3')).toBe('2');
    expect(deriveLudwigFromSinclair('5')).toBe('3');
    expect(deriveSinclairFromLudwig('2')).toBe('3');
    expect(formatSinclairCode('4')).toBe('4');
    expect(formatLudwigCode('2')).toBe('II');

    // Persistence round-trip for Sinclair
    const base = evaluateNorwoodAssessment({
      pattern: 'diffuse',
      templeDepth: 'slight',
      crownDensity: 'clear_with_bridge',
    });
    const savedAnswers = writeAssessmentToAnswers(
      {},
      { ...base, scale: 'sinclair', sinclairGrade: '3', ludwigGrade: '2' },
      '2026-12-20'
    );
    expect(savedAnswers[ANSWER_KEY_SCALE]).toBe('sinclair');
    expect(savedAnswers[ANSWER_KEY_SINCLAIR]).toBe('3');
    expect(savedAnswers[ANSWER_KEY_LUDWIG]).toBe('2');

    const restored = readSavedAssessment(savedAnswers);
    expect(restored?.scale).toBe('sinclair');
    expect(restored?.sinclairGrade).toBe('3');
    expect(restored?.ludwigGrade).toBe('2');
    expect(formatAssessmentStageLabel(restored!)).toBe('Sinclair 3');

    // Switching back to Norwood clears alternate scale keys
    const backToNorwood = writeAssessmentToAnswers(
      savedAnswers,
      { ...base, scale: 'norwood' },
      '2026-12-21'
    );
    expect(backToNorwood[ANSWER_KEY_SCALE]).toBeUndefined();
    expect(backToNorwood[ANSWER_KEY_SINCLAIR]).toBeUndefined();
    expect(backToNorwood[ANSWER_KEY_LUDWIG]).toBeUndefined();

    // Doctor export includes formatted alternate scale label
    const doc = buildDoctorExport({
      generatedDate: '2026-12-21',
      hairProfile: { answers: savedAnswers, sex: null },
      treatments: [],
      routineAdherence: [],
      supplements: [],
      sideEffects: [],
      lifeEvents: [],
      photoSessions: [],
    });
    expect(doc.plainText).toContain('Sinclair 3');

    // Interactive UI switch to Sinclair & Ludwig
    await render(withSafeArea(<AssessmentScreen />));
    await fireEvent.press(screen.getByTestId('assessment-pattern-diffuse'));
    await fireEvent.press(screen.getByTestId('assessment-pattern-next'));
    await fireEvent.press(screen.getByText('Continue'));
    await fireEvent.press(screen.getByText('See my Norwood level'));

    await fireEvent.press(screen.getByTestId('assessment-scale-tab-sinclair'));
    expect(
      screen.getAllByTestId('sinclair-grade-svg-2', { includeHiddenElements: true }).length
    ).toBeGreaterThanOrEqual(1);
    await fireEvent.press(screen.getByTestId('assessment-sinclair-4'));
    expect(visibleText()).toContain('Sinclair 4');

    await fireEvent.press(screen.getByTestId('assessment-scale-tab-ludwig'));
    expect(
      screen.getAllByTestId('ludwig-grade-svg-2', { includeHiddenElements: true }).length
    ).toBeGreaterThanOrEqual(1);
    await fireEvent.press(screen.getByTestId('assessment-ludwig-3'));
    expect(visibleText()).toContain('Ludwig III');

    await fireEvent.press(screen.getByTestId('assessment-save-button'));
    const storeSaved = readSavedAssessment(useAppStore.getState().hairProfile.answers);
    expect(storeSaved?.scale).toBe('ludwig');
    expect(storeSaved?.ludwigGrade).toBe('3');
    expect(formatAssessmentStageLabel(storeSaved!)).toBe('Ludwig III');
  });
});
