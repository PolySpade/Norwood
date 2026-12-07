import { render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import {
  GRADE_FILLS,
  GRADE_SHAPES,
  GradeBadge,
  type EvidenceGrade,
} from '@/ui/components/GradeBadge';

const GRADES: EvidenceGrade[] = ['A', 'B', 'C', 'D', 'W'];

function flat(style: unknown): Record<string, unknown> {
  return StyleSheet.flatten(style as never) as Record<string, unknown>;
}

/** The parts of the outline style that define its silhouette. */
function silhouette(style: unknown) {
  const s = flat(style);
  return JSON.stringify({
    borderRadius: s.borderRadius,
    borderTopLeftRadius: s.borderTopLeftRadius,
    borderTopRightRadius: s.borderTopRightRadius,
    borderBottomLeftRadius: s.borderBottomLeftRadius,
    borderBottomRightRadius: s.borderBottomRightRadius,
    transform: s.transform,
  });
}

/** The parts that define how the shape is filled and stroked. */
function fill(style: unknown) {
  const s = flat(style);
  return JSON.stringify({
    backgroundColor: s.backgroundColor,
    borderColor: s.borderColor,
    borderStyle: s.borderStyle,
  });
}

async function shapeStyles(): Promise<unknown[]> {
  const styles: unknown[] = [];
  for (const grade of GRADES) {
    const view = await render(<GradeBadge grade={grade} label={grade} testID="badge" />);
    styles.push(view.getByTestId('badge-shape').props.style);
    await view.unmount();
  }
  return styles;
}

describe('GradeBadge', () => {
  it.each(GRADES)('grade %s shows its letter and the given accessibility label', async (grade) => {
    const label = `label for ${grade}`;
    const view = await render(<GradeBadge grade={grade} label={label} />);

    expect(view.getByText(grade)).toBeTruthy();
    const badge = view.getByLabelText(label);
    expect(badge.props.accessibilityRole).toBe('image');
    expect(badge.props.accessible).toBe(true);
  });

  it('maps every grade to a different named shape and a different named fill', () => {
    expect(new Set(GRADES.map((g) => GRADE_SHAPES[g])).size).toBe(GRADES.length);
    expect(new Set(GRADES.map((g) => GRADE_FILLS[g])).size).toBe(GRADES.length);
  });

  it('renders a different silhouette for every grade (shape alone tells them apart)', async () => {
    const styles = await shapeStyles();
    expect(new Set(styles.map(silhouette)).size).toBe(GRADES.length);
  });

  it('renders a different fill treatment for every grade', async () => {
    const styles = await shapeStyles();
    expect(new Set(styles.map(fill)).size).toBe(GRADES.length);
  });

  it('gives every grade a visible outline', async () => {
    for (const style of await shapeStyles()) {
      const s = flat(style);
      expect(s.borderWidth).toBeGreaterThanOrEqual(2);
      expect(typeof s.borderColor).toBe('string');
      expect(s.borderColor).not.toBe('transparent');
    }
  });

  it('honours the size prop', async () => {
    // The rendered edge also grows with the system font scale, so compare ratios.
    const base = await render(<GradeBadge grade="A" label="A" size={32} testID="badge" />);
    const baseWidth = Number(flat(base.getByTestId('badge').props.style).width);
    await base.unmount();
    const large = await render(<GradeBadge grade="A" label="A" size={48} testID="badge" />);
    expect(Number(flat(large.getByTestId('badge').props.style).width)).toBe(baseWidth * 1.5);
  });
});
