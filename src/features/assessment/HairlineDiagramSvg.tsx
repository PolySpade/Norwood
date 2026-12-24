/**
 * Top-down scalp & hairline SVG diagrams for the Hairline Pattern and
 * Hamilton–Norwood Scale self-check assessment.
 *
 * Uses the same clean top-down head silhouette as `HeadMapSvg.tsx` (nose
 * indicator at the top) with high-contrast hair coverage vs. scalp fill
 * driven by theme tokens.
 */
import Svg, { Circle, ClipPath, Defs, Ellipse, G, Line, Path } from 'react-native-svg';

import { decorativeSvgProps } from '@/ui/a11y';
import { useTheme } from '@/ui/theme';
import {
  deriveLudwigFromSinclair,
  type HairlinePatternId,
  type LudwigGradeId,
  type NorwoodAssessmentResult,
  type NorwoodStageId,
  type SinclairGradeId,
} from './norwoodAssessment';

export interface HairlinePatternSvgProps {
  pattern: HairlinePatternId;
  size?: number;
  selected?: boolean;
}

export interface NorwoodStageSvgProps {
  stage: NorwoodStageId;
  size?: number;
  selected?: boolean;
}

/**
 * Top-down head outline clipped so hair coverage and receded/thinned scalp
 * zones stay cleanly inside the scalp ellipse.
 *
 * Head ellipse: cx=80, cy=84, rx=46, ry=56 (top=28, bottom=140, left=34, right=126).
 */
export function HairlinePatternSvg({
  pattern,
  size = 84,
  selected = false,
}: HairlinePatternSvgProps) {
  const theme = useTheme();
  const clipId = `pattern-clip-${pattern}`;
  const hairFill = selected ? theme.colors.accent : theme.colors.textPrimary;
  const scalpFill = theme.colors.bgCardRaised;
  const stroke = selected ? theme.colors.accentStroke : theme.colors.outline;
  const thinningFill = theme.colors.bgBase;

  return (
    <Svg
      testID={`hairline-pattern-svg-${pattern}`}
      width={size}
      height={size}
      viewBox="0 0 160 160"
      {...decorativeSvgProps}>
      <Defs>
        <ClipPath id={clipId}>
          <Ellipse cx={80} cy={84} rx={45} ry={55} />
        </ClipPath>
      </Defs>

      {/* Nose indicator at top (front of head) */}
      <Path d="M74 22 L80 12 L86 22" stroke={stroke} strokeWidth={2.2} fill="none" />

      {/* Base head (hair fill) */}
      <Ellipse cx={80} cy={84} rx={46} ry={56} fill={hairFill} stroke={stroke} strokeWidth={2.2} />

      <G clipPath={`url(#${clipId})`}>
        {pattern === 'full' ? (
          /* Slight forehead band only */
          <Path d="M30 24 L130 24 L130 42 Q80 38 30 42 Z" fill={scalpFill} />
        ) : null}

        {pattern === 'm_shape' ? (
          /* Classic M-shape temple recession */
          <Path
            d="M30 24 L130 24 L130 44 L112 72 Q104 78 96 66 Q88 50 80 48 Q72 50 64 66 Q56 78 48 72 L30 44 Z"
            fill={scalpFill}
          />
        ) : null}

        {pattern === 'o_shape' ? (
          <>
            <Path d="M30 24 L130 24 L130 44 Q80 40 30 44 Z" fill={scalpFill} />
            {/* Crown / vertex O-spot */}
            <Circle cx={80} cy={96} r={21} fill={scalpFill} />
          </>
        ) : null}

        {pattern === 'm_and_o' ? (
          <>
            {/* Temple M recession */}
            <Path
              d="M30 24 L130 24 L130 46 L112 72 Q103 78 95 66 Q88 52 80 50 Q72 52 65 66 Q57 78 48 72 L30 46 Z"
              fill={scalpFill}
            />
            {/* Crown O thinning */}
            <Circle cx={80} cy={100} r={20} fill={scalpFill} />
          </>
        ) : null}

        {pattern === 'u_shape' ? (
          /* Merged front + crown leaving horseshoe U-band on sides & back */
          <Path
            d="M30 24 L130 24 L130 44 L114 48 L112 96 C112 114 98 122 80 122 C62 122 48 114 48 96 L46 48 L30 44 Z"
            fill={scalpFill}
          />
        ) : null}

        {pattern === 'diffuse' ? (
          <>
            <Path d="M30 24 L130 24 L130 42 Q80 38 30 42 Z" fill={scalpFill} />
            {/* Widened central part + diffuse top thinning */}
            <Ellipse cx={80} cy={78} rx={16} ry={34} fill={scalpFill} opacity={0.85} />
            <Line
              x1={80}
              y1={42}
              x2={80}
              y2={112}
              stroke={thinningFill}
              strokeWidth={4}
              strokeDasharray="4 4"
            />
          </>
        ) : null}
      </G>

      {/* Outer crisp outline on top */}
      <Ellipse cx={80} cy={84} rx={46} ry={56} fill="none" stroke={stroke} strokeWidth={2.2} />
    </Svg>
  );
}

/**
 * Top-down Hamilton–Norwood stage diagram (Stages I through VII).
 */
export function NorwoodStageSvg({
  stage,
  size = 96,
  selected = false,
}: NorwoodStageSvgProps) {
  const theme = useTheme();
  const clipId = `norwood-clip-${stage}`;
  const hairFill = selected ? theme.colors.accent : theme.colors.textPrimary;
  const scalpFill = theme.colors.bgCardRaised;
  const stroke = selected ? theme.colors.accentStroke : theme.colors.outline;

  return (
    <Svg
      testID={`norwood-stage-svg-${stage}`}
      width={size}
      height={size}
      viewBox="0 0 160 160"
      {...decorativeSvgProps}>
      <Defs>
        <ClipPath id={clipId}>
          <Ellipse cx={80} cy={84} rx={45} ry={55} />
        </ClipPath>
      </Defs>

      {/* Nose indicator at top */}
      <Path d="M74 22 L80 12 L86 22" stroke={stroke} strokeWidth={2.2} fill="none" />

      {/* Base head (hair fill) */}
      <Ellipse cx={80} cy={84} rx={46} ry={56} fill={hairFill} stroke={stroke} strokeWidth={2.2} />

      <G clipPath={`url(#${clipId})`}>
        {stage === '1' ? (
          /* Norwood I: minimal / no recession */
          <Path d="M30 24 L130 24 L130 41 Q80 38 30 41 Z" fill={scalpFill} />
        ) : null}

        {stage === '2' ? (
          /* Norwood II: slight symmetrical temple recession */
          <Path
            d="M30 24 L130 24 L130 42 L114 55 Q106 58 98 50 Q89 44 80 43 Q71 44 62 50 Q54 58 46 55 L30 42 Z"
            fill={scalpFill}
          />
        ) : null}

        {stage === '3' ? (
          /* Norwood III: deeper M-shaped temple recession */
          <Path
            d="M30 24 L130 24 L130 44 L113 70 Q105 76 97 65 Q89 52 80 50 Q71 52 63 65 Q55 76 47 70 L30 44 Z"
            fill={scalpFill}
          />
        ) : null}

        {stage === '3_vertex' ? (
          /* Norwood III Vertex: mild-to-moderate temples + crown thinning */
          <>
            <Path
              d="M30 24 L130 24 L130 44 L114 62 Q105 68 97 58 Q89 49 80 48 Q71 49 63 58 Q55 68 46 62 L30 44 Z"
              fill={scalpFill}
            />
            <Circle cx={80} cy={100} r={16} fill={scalpFill} />
          </>
        ) : null}

        {stage === '4' ? (
          /* Norwood IV: deeper frontal/temple loss + larger crown, solid hair bridge */
          <>
            <Path
              d="M30 24 L130 24 L130 46 L112 76 Q102 82 92 70 Q86 62 80 61 Q74 62 68 70 Q58 82 48 76 L30 46 Z"
              fill={scalpFill}
            />
            <Circle cx={80} cy={104} r={20} fill={scalpFill} />
          </>
        ) : null}

        {stage === '5' ? (
          /* Norwood V: larger front and crown zones, narrow thinning bridge */
          <>
            <Path
              d="M30 24 L130 24 L130 48 L113 82 Q100 88 80 82 Q60 88 47 82 L30 48 Z"
              fill={scalpFill}
            />
            <Ellipse cx={80} cy={107} rx={25} ry={19} fill={scalpFill} />
          </>
        ) : null}

        {stage === '6' ? (
          /* Norwood VI: bridge gone, front and crown merged */
          <Path
            d="M30 24 L130 24 L130 48 L114 54 L112 102 C112 118 98 126 80 126 C62 126 48 118 48 102 L46 54 L30 48 Z"
            fill={scalpFill}
          />
        ) : null}

        {stage === '7' ? (
          /* Norwood VII: narrow horseshoe band remaining on lower sides & back */
          <Path
            d="M30 24 L130 24 L130 56 L118 64 L117 108 C117 124 101 132 80 132 C59 132 43 124 43 108 L42 64 L30 56 Z"
            fill={scalpFill}
          />
        ) : null}
      </G>

      {/* Outer outline */}
      <Ellipse cx={80} cy={84} rx={46} ry={56} fill="none" stroke={stroke} strokeWidth={2.2} />
    </Svg>
  );
}

export interface SinclairGradeSvgProps {
  grade: SinclairGradeId;
  size?: number;
  selected?: boolean;
}

/**
 * Top-down Sinclair Scale (Grades 1–5) diagram depicting central part-line
 * widening with a preserved frontal hairline.
 */
export function SinclairGradeSvg({
  grade,
  size = 96,
  selected = false,
}: SinclairGradeSvgProps) {
  const theme = useTheme();
  const clipId = `sinclair-clip-${grade}`;
  const hairFill = selected ? theme.colors.accent : theme.colors.textPrimary;
  const scalpFill = theme.colors.bgCardRaised;
  const stroke = selected ? theme.colors.accentStroke : theme.colors.outline;

  const partRx =
    grade === '1' ? 2 : grade === '2' ? 6 : grade === '3' ? 12 : grade === '4' ? 20 : 28;
  const partRy =
    grade === '1' ? 38 : grade === '2' ? 40 : grade === '3' ? 42 : grade === '4' ? 44 : 46;

  return (
    <Svg
      testID={`sinclair-grade-svg-${grade}`}
      width={size}
      height={size}
      viewBox="0 0 160 160"
      {...decorativeSvgProps}>
      <Defs>
        <ClipPath id={clipId}>
          <Ellipse cx={80} cy={84} rx={45} ry={55} />
        </ClipPath>
      </Defs>

      {/* Nose indicator at top */}
      <Path d="M74 22 L80 12 L86 22" stroke={stroke} strokeWidth={2.2} fill="none" />

      {/* Base head (hair fill) */}
      <Ellipse cx={80} cy={84} rx={46} ry={56} fill={hairFill} stroke={stroke} strokeWidth={2.2} />

      <G clipPath={`url(#${clipId})`}>
        {/* Preserved narrow frontal hairline */}
        <Path d="M30 24 L130 24 L130 40 Q80 37 30 40 Z" fill={scalpFill} />
        {/* Widening midline part / central scalp ellipse */}
        <Ellipse
          cx={80}
          cy={82}
          rx={partRx}
          ry={partRy}
          fill={scalpFill}
          opacity={grade === '1' ? 0.9 : 0.95}
        />
        {grade === '4' || grade === '5' ? (
          <Ellipse
            cx={80}
            cy={74}
            rx={grade === '5' ? 32 : 24}
            ry={grade === '5' ? 36 : 30}
            fill={scalpFill}
            opacity={0.55}
          />
        ) : null}
      </G>

      {/* Outer outline */}
      <Ellipse cx={80} cy={84} rx={46} ry={56} fill="none" stroke={stroke} strokeWidth={2.2} />
    </Svg>
  );
}

export interface LudwigGradeSvgProps {
  grade: LudwigGradeId;
  size?: number;
  selected?: boolean;
}

/**
 * Top-down Ludwig Scale (Grades I–III) diagram depicting diffuse crown
 * thinning with a preserved frontal hairline.
 */
export function LudwigGradeSvg({
  grade,
  size = 96,
  selected = false,
}: LudwigGradeSvgProps) {
  const theme = useTheme();
  const clipId = `ludwig-clip-${grade}`;
  const hairFill = selected ? theme.colors.accent : theme.colors.textPrimary;
  const scalpFill = theme.colors.bgCardRaised;
  const stroke = selected ? theme.colors.accentStroke : theme.colors.outline;

  const rx = grade === '1' ? 11 : grade === '2' ? 21 : 32;
  const ry = grade === '1' ? 30 : grade === '2' ? 38 : 44;

  return (
    <Svg
      testID={`ludwig-grade-svg-${grade}`}
      width={size}
      height={size}
      viewBox="0 0 160 160"
      {...decorativeSvgProps}>
      <Defs>
        <ClipPath id={clipId}>
          <Ellipse cx={80} cy={84} rx={45} ry={55} />
        </ClipPath>
      </Defs>

      {/* Nose indicator at top */}
      <Path d="M74 22 L80 12 L86 22" stroke={stroke} strokeWidth={2.2} fill="none" />

      {/* Base head (hair fill) */}
      <Ellipse cx={80} cy={84} rx={46} ry={56} fill={hairFill} stroke={stroke} strokeWidth={2.2} />

      <G clipPath={`url(#${clipId})`}>
        {/* Preserved frontal hairline band */}
        <Path d="M30 24 L130 24 L130 41 Q80 38 30 41 Z" fill={scalpFill} />
        {/* Diffuse crown zone */}
        <Ellipse
          cx={80}
          cy={84}
          rx={rx}
          ry={ry}
          fill={scalpFill}
          opacity={grade === '1' ? 0.72 : grade === '2' ? 0.86 : 0.96}
        />
        <Line
          x1={80}
          y1={42}
          x2={80}
          y2={122}
          stroke={scalpFill}
          strokeWidth={grade === '1' ? 3 : grade === '2' ? 5 : 8}
          opacity={0.95}
        />
      </G>

      {/* Outer outline */}
      <Ellipse cx={80} cy={84} rx={46} ry={56} fill="none" stroke={stroke} strokeWidth={2.2} />
    </Svg>
  );
}

export interface AssessmentStageSvgProps {
  assessment: Pick<
    NorwoodAssessmentResult,
    'scale' | 'norwoodStage' | 'sinclairGrade' | 'ludwigGrade'
  >;
  size?: number;
  selected?: boolean;
}

/** Convenience wrapper picking Norwood, Sinclair, or Ludwig SVG for a saved assessment. */
export function AssessmentStageSvg({
  assessment,
  size = 96,
  selected = false,
}: AssessmentStageSvgProps) {
  if (assessment.scale === 'sinclair') {
    return (
      <SinclairGradeSvg
        grade={assessment.sinclairGrade ?? '1'}
        size={size}
        selected={selected}
      />
    );
  }
  if (assessment.scale === 'ludwig') {
    return (
      <LudwigGradeSvg
        grade={
          assessment.ludwigGrade ??
          deriveLudwigFromSinclair(assessment.sinclairGrade ?? '1')
        }
        size={size}
        selected={selected}
      />
    );
  }
  return <NorwoodStageSvg stage={assessment.norwoodStage} size={size} selected={selected} />;
}
