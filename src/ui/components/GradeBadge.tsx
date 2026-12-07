import { useWindowDimensions, View, type ViewStyle } from 'react-native';

import { useBrandFontReady, useTheme, type Theme } from '@/ui/theme';

import { Text, type TextTone } from './Text';

export type EvidenceGrade = 'A' | 'B' | 'C' | 'D' | 'W';

export type GradeShape = 'circle' | 'square' | 'diamond' | 'shield' | 'leaf';

/** Each grade has its own outline, so the badge never depends on colour. */
export const GRADE_SHAPES: Record<EvidenceGrade, GradeShape> = {
  A: 'circle',
  B: 'square',
  C: 'diamond',
  D: 'shield',
  W: 'leaf',
};

export type GradeFill = 'solid' | 'outline' | 'muted' | 'dashed' | 'dotted';

/** A second, redundant cue on top of shape and letter. */
export const GRADE_FILLS: Record<EvidenceGrade, GradeFill> = {
  A: 'solid',
  B: 'outline',
  C: 'muted',
  D: 'dashed',
  W: 'dotted',
};

const BASE_SIZE = 32;
const BORDER_WIDTH = 2;

function shapeStyle(shape: GradeShape, size: number): ViewStyle {
  const round = size / 2;
  switch (shape) {
    case 'circle':
      return { borderRadius: round };
    case 'square':
      return { borderRadius: 0 };
    case 'diamond':
      // A square turned 45 degrees, shrunk so its points stay inside the box.
      return { borderRadius: 0, transform: [{ rotate: '45deg' }, { scale: 0.74 }] };
    case 'shield':
      return {
        borderTopLeftRadius: 0,
        borderTopRightRadius: 0,
        borderBottomLeftRadius: round,
        borderBottomRightRadius: round,
      };
    case 'leaf':
      return {
        borderTopLeftRadius: round,
        borderTopRightRadius: 0,
        borderBottomLeftRadius: 0,
        borderBottomRightRadius: round,
      };
  }
}

function fillStyle(fill: GradeFill, theme: Theme): { style: ViewStyle; tone: TextTone } {
  const { colors } = theme;
  switch (fill) {
    case 'solid':
      // `accentText` as the border keeps the edge visible on light cards.
      return {
        style: {
          backgroundColor: colors.accent,
          borderColor: colors.accentText,
          borderStyle: 'solid',
        },
        tone: 'onAccent',
      };
    case 'outline':
      return {
        style: {
          backgroundColor: 'transparent',
          borderColor: colors.accentText,
          borderStyle: 'solid',
        },
        tone: 'accent',
      };
    case 'muted':
      return {
        style: {
          backgroundColor: 'transparent',
          borderColor: colors.outline,
          borderStyle: 'solid',
        },
        tone: 'default',
      };
    case 'dashed':
      return {
        style: {
          backgroundColor: 'transparent',
          borderColor: colors.outline,
          borderStyle: 'dashed',
        },
        tone: 'default',
      };
    case 'dotted':
      return {
        style: {
          backgroundColor: colors.bgCardRaised,
          borderColor: colors.outline,
          borderStyle: 'dotted',
        },
        tone: 'secondary',
      };
  }
}

export type GradeBadgeProps = {
  grade: EvidenceGrade;
  /**
   * What screen readers announce. Supplied by the caller from the content
   * database (`meta.grade_scale`); this component holds no health copy.
   */
  label: string;
  /** Edge length before font scaling. */
  size?: number;
  testID?: string;
};

export function GradeBadge({
  grade,
  label,
  size: baseSize = BASE_SIZE,
  testID = 'grade-badge',
}: GradeBadgeProps) {
  const theme = useTheme();
  const brandFont = useBrandFontReady();
  const { fontScale } = useWindowDimensions();
  // Grow with the system font size so the letter is never clipped.
  const size = Math.round(baseSize * Math.max(1, fontScale));
  const fill = fillStyle(GRADE_FILLS[grade], theme);

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      testID={testID}
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View
        testID={`${testID}-shape`}
        style={[
          { position: 'absolute', width: size, height: size, borderWidth: BORDER_WIDTH },
          fill.style,
          shapeStyle(GRADE_SHAPES[grade], size),
        ]}
      />
      <Text
        variant="label"
        tone={fill.tone}
        // Custom fonts carry weight in the family name; see Text.
        style={brandFont ? { fontFamily: theme.fontFamilies['700'] } : { fontWeight: '700' }}>
        {grade}
      </Text>
    </View>
  );
}
