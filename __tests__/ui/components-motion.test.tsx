import { fireEvent, render } from '@testing-library/react-native';
import fs from 'node:fs';
import path from 'node:path';
import { StyleSheet } from 'react-native';

import { CountdownOverlay } from '@/ui/components/CountdownOverlay';
import { PillButton, PillButtonPair } from '@/ui/components/PillButton';
import { ProgressBar } from '@/ui/components/ProgressBar';
import { ProgressRing } from '@/ui/components/ProgressRing';
import { StatNumber } from '@/ui/components/StatNumber';
import { SuccessPanel } from '@/ui/components/SuccessPanel';
import { clamp01, springTo, timingTo } from '@/ui/motion';
import { palettes } from '@/ui/theme/tokens';

// Tests run with the system colour scheme unset, which the theme treats as light.
const colors = palettes.light;

function flat(style: unknown): Record<string, unknown> {
  const resolved = typeof style === 'function' ? style({ pressed: false }) : style;
  return StyleSheet.flatten(resolved as never) as Record<string, unknown>;
}

describe('motion helpers', () => {
  it('clamps progress into 0-1 and treats unusable values as 0', () => {
    expect(clamp01(-0.5)).toBe(0);
    expect(clamp01(0.4)).toBe(0.4);
    expect(clamp01(3)).toBe(1);
    expect(clamp01(Number.NaN)).toBe(0);
    expect(clamp01(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it('assigns the value instantly when motion is reduced', () => {
    expect(timingTo(0.7, true)).toBe(0.7);
    expect(springTo(1, true)).toBe(1);
  });
});

describe('PillButton', () => {
  it.each([
    ['primary', colors.accent, colors.textOnAccent],
    ['secondary', colors.bgCardRaised, colors.accentText],
    ['inverse', colors.textOnAccent, colors.accent],
  ] as const)('%s uses its fill and label colours', async (variant, fill, ink) => {
    const view = await render(<PillButton label="Continue" variant={variant} testID="btn" />);
    const button = view.getByTestId('btn');

    expect(button.props.accessibilityRole).toBe('button');
    expect(flat(button.props.style).backgroundColor).toBe(fill);
    expect(flat(view.getByText('Continue').props.style).color).toBe(ink);
  });

  it('is a pill at least as tall as the minimum touch target', async () => {
    const view = await render(<PillButton label="Continue" testID="btn" />);
    const style = flat(view.getByTestId('btn').props.style);

    expect(style.borderRadius).toBe(999);
    expect(style.minHeight).toBeGreaterThanOrEqual(52);
    expect(style.height).toBeUndefined();
  });

  it('fires onPress when enabled', async () => {
    const onPress = jest.fn();
    const view = await render(<PillButton label="Continue" onPress={onPress} />);

    await fireEvent.press(view.getByRole('button', { name: 'Continue' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('reports disabled and blocks presses', async () => {
    const onPress = jest.fn();
    const view = await render(
      <PillButton label="Continue" onPress={onPress} disabled testID="btn" />,
    );
    const button = view.getByTestId('btn');

    expect(button.props.accessibilityState).toEqual({ disabled: true, busy: false });
    await fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('reports busy and blocks presses', async () => {
    const onPress = jest.fn();
    const view = await render(<PillButton label="Continue" onPress={onPress} busy testID="btn" />);
    const button = view.getByTestId('btn');

    expect(button.props.accessibilityState).toEqual({ disabled: true, busy: true });
    await fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('pairs a secondary Previous on the left with a primary Next on the right', async () => {
    const onPrevious = jest.fn();
    const onNext = jest.fn();
    const view = await render(
      <PillButtonPair
        previous={{ label: 'Previous', onPress: onPrevious }}
        next={{ label: 'Next', onPress: onNext }}
      />,
    );

    const previous = view.getByTestId('pill-button-pair-previous');
    const next = view.getByTestId('pill-button-pair-next');
    expect(flat(previous.props.style).backgroundColor).toBe(colors.bgCardRaised);
    expect(flat(next.props.style).backgroundColor).toBe(colors.accent);
    expect(flat(previous.props.style).flex).toBe(1);
    expect(flat(next.props.style).flex).toBe(1);

    const labels = view.getAllByRole('button').map((node) => node.props.accessibilityLabel);
    expect(labels).toEqual(['Previous', 'Next']);

    await fireEvent.press(next);
    expect(onNext).toHaveBeenCalledTimes(1);
    expect(onPrevious).not.toHaveBeenCalled();
  });
});

describe('StatNumber', () => {
  it('reads value, unit and caption as one phrase', async () => {
    const view = await render(<StatNumber value="12" unit="/ 20 min" caption="Massage" />);

    expect(view.getByText('12')).toBeTruthy();
    expect(view.getByText('/ 20 min')).toBeTruthy();
    const stat = view.getByTestId('stat-number');
    expect(stat.props.accessible).toBe(true);
    expect(stat.props.accessibilityLabel).toBe('12 / 20 min Massage');
  });

  it('prefers a label supplied by the caller', async () => {
    const view = await render(
      <StatNumber value="12" unit="/ 20 min" accessibilityLabel="12 of 20 minutes" />,
    );
    expect(view.getByLabelText('12 of 20 minutes')).toBeTruthy();
  });

  it('sets the value in the accent text colour', async () => {
    const view = await render(<StatNumber value="12" />);
    expect(flat(view.getByText('12').props.style).color).toBe(colors.accentText);
  });
});

describe('ProgressBar', () => {
  it.each([
    [0.42, 42],
    [-1, 0],
    [7, 100],
    [Number.NaN, 0],
  ])('value %p is exposed as %p percent', async (value, now) => {
    const view = await render(<ProgressBar value={value} accessibilityLabel="Routines done" />);
    const bar = view.getByLabelText('Routines done');

    expect(bar.props.accessibilityRole).toBe('progressbar');
    expect(bar.props.accessibilityValue).toMatchObject({ min: 0, max: 100, now });
  });

  it('shows the label supplied by the caller', async () => {
    const view = await render(
      <ProgressBar value={0.5} label="50%" accessibilityLabel="Routines done" />,
    );
    expect(view.getByText('50%')).toBeTruthy();
  });

  it('draws a pill track in the track colour', async () => {
    const view = await render(<ProgressBar value={0.5} accessibilityLabel="Routines done" />);
    const track = view.getByTestId('progress-bar-fill').parent;
    expect(flat(track?.props.style).backgroundColor).toBe(colors.track);
    expect(flat(track?.props.style).borderRadius).toBe(999);
  });
});

describe('ProgressRing', () => {
  const RINGS = [
    { value: 0.5, accessibilityLabel: 'Routines' },
    { value: 2, accessibilityLabel: 'Massage' },
    { value: -1, accessibilityLabel: 'Check-ins' },
    { value: 0.1, accessibilityLabel: 'Ignored fourth' },
  ];

  it.each([1, 2, 3])('renders %i ring(s) with labels and clamped values', async (count) => {
    const view = await render(<ProgressRing rings={RINGS.slice(0, count)} />);

    const values = view.getAllByRole('progressbar');
    expect(values).toHaveLength(count);
    expect(values.map((node) => node.props.accessibilityLabel)).toEqual(
      RINGS.slice(0, count).map((ring) => ring.accessibilityLabel),
    );
    expect(values.map((node) => node.props.accessibilityValue.now)).toEqual(
      [50, 100, 0].slice(0, count),
    );
    for (let index = 0; index < count; index += 1) {
      expect(view.getByTestId(`progress-ring-ring-${index}`)).toBeTruthy();
    }
  });

  it('draws at most three rings', async () => {
    const view = await render(<ProgressRing rings={RINGS} />);
    expect(view.getAllByRole('progressbar')).toHaveLength(3);
    expect(view.queryByLabelText('Ignored fourth')).toBeNull();
  });

  it('renders centre content', async () => {
    const view = await render(
      <ProgressRing rings={RINGS.slice(0, 1)}>
        <StatNumber value="3" />
      </ProgressRing>,
    );
    expect(view.getByText('3')).toBeTruthy();
  });
});

describe('SuccessPanel', () => {
  it('shows the copy it is given on the lime panel and fires the action', async () => {
    const onAction = jest.fn();
    const view = await render(
      <SuccessPanel
        title="Session logged"
        body="Saved to today."
        actionLabel="Done"
        onAction={onAction}
      />,
    );

    expect(flat(view.getByTestId('success-panel').props.style).backgroundColor).toBe(
      colors.bgInverse,
    );
    // Text on lime is always the dark ink, never white.
    expect(flat(view.getByText('Session logged').props.style).color).toBe(colors.textOnAccent);
    expect(flat(view.getByText('Saved to today.').props.style).color).toBe(colors.textOnAccent);

    await fireEvent.press(view.getByRole('button', { name: 'Done' }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });
});

describe('CountdownOverlay', () => {
  const props = {
    seconds: 42,
    stepName: 'Step one',
    progress: 0.25,
    timeLabel: '42 seconds left',
    progressLabel: 'Routine progress',
    previous: { label: 'Previous' },
    next: { label: 'Next' },
  };

  it('renders the numeral, step name, progress and the button pair', async () => {
    const view = await render(<CountdownOverlay {...props} />);

    expect(view.getByText('42', { includeHiddenElements: true })).toBeTruthy();
    expect(view.getByText('Step one')).toBeTruthy();
    expect(view.getByLabelText('Routine progress').props.accessibilityValue.now).toBe(25);
    expect(view.getByRole('button', { name: 'Previous' })).toBeTruthy();
    expect(view.getByRole('button', { name: 'Next' })).toBeTruthy();
  });

  it('exposes the time as one timer element that is not a live region', async () => {
    const view = await render(<CountdownOverlay {...props} />);
    const timer = view.getByTestId('countdown-overlay-timer');

    expect(timer.props.accessible).toBe(true);
    expect(timer.props.accessibilityRole).toBe('timer');
    expect(timer.props.accessibilityLabel).toBe('42 seconds left');
    expect(timer.props.accessibilityLiveRegion).toBe('none');

    const numeral = view.getByTestId('countdown-overlay-numeral', {
      includeHiddenElements: true,
    });
    expect(numeral.props.accessibilityLiveRegion).toBeUndefined();
    expect(numeral.props.importantForAccessibility).toBe('no');
  });

  it('never shows a negative or fractional number', async () => {
    const view = await render(<CountdownOverlay {...props} seconds={-3} />);
    expect(view.getByText('0', { includeHiddenElements: true })).toBeTruthy();
    await view.rerender(<CountdownOverlay {...props} seconds={4.2} />);
    expect(view.getByText('5', { includeHiddenElements: true })).toBeTruthy();
  });

  it('shows the "see all steps" link only when given a label and a handler', async () => {
    const onSeeAllSteps = jest.fn();
    const view = await render(<CountdownOverlay {...props} />);
    expect(view.queryByRole('link')).toBeNull();

    await view.rerender(
      <CountdownOverlay
        {...props}
        onSeeAllSteps={onSeeAllSteps}
        seeAllStepsLabel="See all steps"
      />,
    );
    await fireEvent.press(view.getByRole('link', { name: 'See all steps' }));
    expect(onSeeAllSteps).toHaveBeenCalledTimes(1);
  });

  it('draws the illustration it is given behind the numeral', async () => {
    const view = await render(
      <CountdownOverlay {...props}>
        <StatNumber value="map" testID="illustration" />
      </CountdownOverlay>,
    );
    expect(view.getByTestId('illustration')).toBeTruthy();
  });
});

describe('colour literals', () => {
  const ROOT = path.resolve(__dirname, '../../src/ui');
  const FILES = [
    'motion.ts',
    'components/PillButton.tsx',
    'components/StatNumber.tsx',
    'components/ProgressBar.tsx',
    'components/ProgressRing.tsx',
    'components/SuccessPanel.tsx',
    'components/CountdownOverlay.tsx',
  ];

  it.each(FILES)('%s contains no hex or rgb literal', (file) => {
    const source = fs.readFileSync(path.join(ROOT, file), 'utf8');
    expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
  });
});
