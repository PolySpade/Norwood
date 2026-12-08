/**
 * Hairline Pattern & Hamilton–Norwood Scale self-check assessment.
 *
 * Pure logic stored locally inside `hair_profile.answers` (SQLite) so the user
 * can record their visual hairline pattern (Full, M-shape, O-shape, M + O,
 * U-shape, or Diffuse / part-line) and reference Norwood stage (I through VII)
 * for personal tracking and dermatologist discussions.
 *
 * Wellness self-check only — not a medical assessment or clinical classification.
 */
import type { HairProfileAnswers } from '@/db/schema';

export const HAIRLINE_PATTERNS = [
  'full',
  'm_shape',
  'o_shape',
  'm_and_o',
  'u_shape',
  'diffuse',
] as const;

export type HairlinePatternId = (typeof HAIRLINE_PATTERNS)[number];

export const TEMPLE_DEPTHS = ['none', 'slight', 'moderate', 'deep'] as const;
export type TempleDepthId = (typeof TEMPLE_DEPTHS)[number];

export const CROWN_DENSITIES = [
  'full',
  'mild',
  'clear_with_bridge',
  'narrow_bridge',
  'merged',
  'narrow_band',
] as const;

export type CrownDensityId = (typeof CROWN_DENSITIES)[number];

export const NORWOOD_STAGES = [
  '1',
  '2',
  '3',
  '3_vertex',
  '4',
  '5',
  '6',
  '7',
] as const;

export type NorwoodStageId = (typeof NORWOOD_STAGES)[number];

export interface NorwoodAssessmentInput {
  pattern: HairlinePatternId;
  templeDepth: TempleDepthId;
  crownDensity: CrownDensityId;
}

export interface NorwoodAssessmentResult {
  pattern: HairlinePatternId;
  norwoodStage: NorwoodStageId;
  templeDepth: TempleDepthId;
  crownDensity: CrownDensityId;
  /** True when diffuse / part-line thinning is selected (outside classic Norwood M/U stages). */
  isDiffusePattern: boolean;
  /** True when the user manually adjusted the stage on the visual scale. */
  manuallyAdjusted?: boolean;
  /** Local calendar date `YYYY-MM-DD` when saved. */
  assessedAt?: string;
}

export const ANSWER_KEY_PATTERN = 'hairline_pattern';
export const ANSWER_KEY_NORWOOD = 'norwood_level';
export const ANSWER_KEY_TEMPLE = 'hairline_temple_depth';
export const ANSWER_KEY_CROWN = 'hairline_crown_density';
export const ANSWER_KEY_ASSESSED_AT = 'hairline_assessed_at';

/** Default follow-up selections when the user picks a primary hairline pattern. */
export function defaultDetailsForPattern(pattern: HairlinePatternId): {
  templeDepth: TempleDepthId;
  crownDensity: CrownDensityId;
} {
  switch (pattern) {
    case 'full':
      return { templeDepth: 'none', crownDensity: 'full' };
    case 'm_shape':
      return { templeDepth: 'moderate', crownDensity: 'full' };
    case 'o_shape':
      return { templeDepth: 'slight', crownDensity: 'clear_with_bridge' };
    case 'm_and_o':
      return { templeDepth: 'moderate', crownDensity: 'clear_with_bridge' };
    case 'u_shape':
      return { templeDepth: 'deep', crownDensity: 'merged' };
    case 'diffuse':
      return { templeDepth: 'slight', crownDensity: 'mild' };
  }
}

/**
 * Compute the closest Hamilton–Norwood reference stage from the user's
 * self-reported hairline pattern, temple recession depth, and crown density.
 */
export function evaluateNorwoodAssessment(
  input: NorwoodAssessmentInput
): NorwoodAssessmentResult {
  const { pattern, templeDepth, crownDensity } = input;
  const isDiffusePattern = pattern === 'diffuse';

  let norwoodStage: NorwoodStageId;

  if (crownDensity === 'narrow_band') {
    norwoodStage = '7';
  } else if (crownDensity === 'merged' || pattern === 'u_shape') {
    norwoodStage = '6';
  } else if (crownDensity === 'narrow_bridge') {
    norwoodStage = '5';
  } else if (pattern === 'full') {
    if (crownDensity === 'clear_with_bridge') {
      norwoodStage = '3_vertex';
    } else if (crownDensity === 'mild') {
      norwoodStage = templeDepth === 'none' ? '2' : '3_vertex';
    } else if (templeDepth === 'deep') {
      norwoodStage = '3';
    } else if (templeDepth === 'moderate') {
      norwoodStage = '3';
    } else if (templeDepth === 'slight') {
      norwoodStage = '2';
    } else {
      norwoodStage = '1';
    }
  } else if (pattern === 'm_shape') {
    if (crownDensity === 'clear_with_bridge') {
      norwoodStage = templeDepth === 'deep' || templeDepth === 'moderate' ? '4' : '3_vertex';
    } else if (crownDensity === 'mild') {
      norwoodStage = templeDepth === 'deep' ? '4' : '3_vertex';
    } else {
      switch (templeDepth) {
        case 'none':
          norwoodStage = '1';
          break;
        case 'slight':
          norwoodStage = '2';
          break;
        case 'moderate':
          norwoodStage = '3';
          break;
        case 'deep':
          norwoodStage = '4';
          break;
      }
    }
  } else if (pattern === 'o_shape') {
    if (crownDensity === 'full') {
      norwoodStage = templeDepth === 'moderate' || templeDepth === 'deep' ? '3' : templeDepth === 'slight' ? '2' : '1';
    } else if (templeDepth === 'deep') {
      norwoodStage = '4';
    } else {
      norwoodStage = '3_vertex';
    }
  } else if (pattern === 'm_and_o') {
    if (templeDepth === 'deep') {
      norwoodStage = '4';
    } else if (templeDepth === 'moderate' && crownDensity === 'clear_with_bridge') {
      norwoodStage = '4';
    } else if (crownDensity === 'full') {
      norwoodStage = templeDepth === 'moderate' ? '3' : templeDepth === 'slight' ? '2' : '1';
    } else {
      norwoodStage = '3_vertex';
    }
  } else {
    // Diffuse / part-line thinning
    if (templeDepth === 'deep' || crownDensity === 'clear_with_bridge') {
      norwoodStage = '4';
    } else if (crownDensity === 'mild' && templeDepth === 'moderate') {
      norwoodStage = '3_vertex';
    } else if (templeDepth === 'moderate') {
      norwoodStage = '3';
    } else if (templeDepth === 'slight' || crownDensity === 'mild') {
      norwoodStage = '2';
    } else {
      norwoodStage = '1';
    }
  }

  return {
    pattern,
    norwoodStage,
    templeDepth,
    crownDensity,
    isDiffusePattern,
  };
}

/** Short display code for a Norwood stage, e.g. `I`, `III Vertex`, `VI`. */
export function formatNorwoodCode(stage: NorwoodStageId): string {
  switch (stage) {
    case '1':
      return 'I';
    case '2':
      return 'II';
    case '3':
      return 'III';
    case '3_vertex':
      return 'III Vertex';
    case '4':
      return 'IV';
    case '5':
      return 'V';
    case '6':
      return 'VI';
    case '7':
      return 'VII';
  }
}

/** Short pattern code for badges and summaries, e.g. `M`, `O`, `M + O`, `U`. */
export function formatPatternCode(pattern: HairlinePatternId): string {
  switch (pattern) {
    case 'full':
      return 'Full';
    case 'm_shape':
      return 'M';
    case 'o_shape':
      return 'O';
    case 'm_and_o':
      return 'M + O';
    case 'u_shape':
      return 'U';
    case 'diffuse':
      return 'Diffuse';
  }
}

function isHairlinePattern(val: unknown): val is HairlinePatternId {
  return typeof val === 'string' && (HAIRLINE_PATTERNS as readonly string[]).includes(val);
}

function isNorwoodStage(val: unknown): val is NorwoodStageId {
  return typeof val === 'string' && (NORWOOD_STAGES as readonly string[]).includes(val);
}

function isTempleDepth(val: unknown): val is TempleDepthId {
  return typeof val === 'string' && (TEMPLE_DEPTHS as readonly string[]).includes(val);
}

function isCrownDensity(val: unknown): val is CrownDensityId {
  return typeof val === 'string' && (CROWN_DENSITIES as readonly string[]).includes(val);
}

/** Read a previously saved hairline & Norwood assessment from `hairProfile.answers`. */
export function readSavedAssessment(answers: HairProfileAnswers): NorwoodAssessmentResult | null {
  const pattern = answers[ANSWER_KEY_PATTERN];
  const stage = answers[ANSWER_KEY_NORWOOD];
  if (!isHairlinePattern(pattern) || !isNorwoodStage(stage)) {
    return null;
  }
  const defaults = defaultDetailsForPattern(pattern);
  const templeDepth = isTempleDepth(answers[ANSWER_KEY_TEMPLE])
    ? (answers[ANSWER_KEY_TEMPLE] as TempleDepthId)
    : defaults.templeDepth;
  const crownDensity = isCrownDensity(answers[ANSWER_KEY_CROWN])
    ? (answers[ANSWER_KEY_CROWN] as CrownDensityId)
    : defaults.crownDensity;
  const assessedAt =
    typeof answers[ANSWER_KEY_ASSESSED_AT] === 'string'
      ? answers[ANSWER_KEY_ASSESSED_AT]
      : undefined;

  return {
    pattern,
    norwoodStage: stage,
    templeDepth,
    crownDensity,
    isDiffusePattern: pattern === 'diffuse',
    assessedAt,
  };
}

/** Merge a hairline & Norwood assessment into `hairProfile.answers` for local SQLite storage. */
export function writeAssessmentToAnswers(
  answers: HairProfileAnswers,
  assessment: NorwoodAssessmentResult,
  assessedDate: string
): HairProfileAnswers {
  return {
    ...answers,
    [ANSWER_KEY_PATTERN]: assessment.pattern,
    [ANSWER_KEY_NORWOOD]: assessment.norwoodStage,
    [ANSWER_KEY_TEMPLE]: assessment.templeDepth,
    [ANSWER_KEY_CROWN]: assessment.crownDensity,
    [ANSWER_KEY_ASSESSED_AT]: assessedDate,
  };
}
