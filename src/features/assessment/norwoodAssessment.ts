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

export const ASSESSMENT_SCALES = ['norwood', 'sinclair', 'ludwig'] as const;
export type AssessmentScaleId = (typeof ASSESSMENT_SCALES)[number];

export const SINCLAIR_GRADES = ['1', '2', '3', '4', '5'] as const;
export type SinclairGradeId = (typeof SINCLAIR_GRADES)[number];

export const LUDWIG_GRADES = ['1', '2', '3'] as const;
export type LudwigGradeId = (typeof LUDWIG_GRADES)[number];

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
  /** Selected visual classification scale (defaults to `'norwood'` when omitted). */
  scale?: AssessmentScaleId;
  /** Sinclair midline part-width grade (1–5), stored when using Sinclair/Ludwig scales. */
  sinclairGrade?: SinclairGradeId;
  /** Ludwig diffuse crown grade (I–III), stored when using Sinclair/Ludwig scales. */
  ludwigGrade?: LudwigGradeId;
}

export const ANSWER_KEY_PATTERN = 'hairline_pattern';
export const ANSWER_KEY_NORWOOD = 'norwood_level';
export const ANSWER_KEY_TEMPLE = 'hairline_temple_depth';
export const ANSWER_KEY_CROWN = 'hairline_crown_density';
export const ANSWER_KEY_ASSESSED_AT = 'hairline_assessed_at';
export const ANSWER_KEY_HISTORY = 'hairline_assessment_history';
export const ANSWER_KEY_SCALE = 'hairline_scale';
export const ANSWER_KEY_SINCLAIR = 'sinclair_grade';
export const ANSWER_KEY_LUDWIG = 'ludwig_grade';

export const ASSESSMENT_ANSWER_KEYS: ReadonlySet<string> = new Set([
  ANSWER_KEY_PATTERN,
  ANSWER_KEY_NORWOOD,
  ANSWER_KEY_TEMPLE,
  ANSWER_KEY_CROWN,
  ANSWER_KEY_ASSESSED_AT,
  ANSWER_KEY_HISTORY,
  ANSWER_KEY_SCALE,
  ANSWER_KEY_SINCLAIR,
  ANSWER_KEY_LUDWIG,
]);

export interface NorwoodHistoryEntry {
  assessedAt: string;
  pattern: HairlinePatternId;
  norwoodStage: NorwoodStageId;
  templeDepth: TempleDepthId;
  crownDensity: CrownDensityId;
  scale?: AssessmentScaleId;
  sinclairGrade?: SinclairGradeId;
  ludwigGrade?: LudwigGradeId;
}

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

/** Derive a reference Sinclair midline-part grade (1–5) from self-check inputs. */
export function deriveSinclairGrade(input: NorwoodAssessmentInput): SinclairGradeId {
  if (input.crownDensity === 'narrow_band' || input.crownDensity === 'merged') {
    return '5';
  }
  if (input.crownDensity === 'narrow_bridge') {
    return '4';
  }
  if (input.crownDensity === 'clear_with_bridge') {
    return '3';
  }
  if (
    input.crownDensity === 'mild' ||
    (input.pattern === 'diffuse' && input.templeDepth !== 'none')
  ) {
    return '2';
  }
  return '1';
}

/** Map a Sinclair grade (1–5) to the closest Ludwig grade (I–III). */
export function deriveLudwigFromSinclair(grade: SinclairGradeId): LudwigGradeId {
  switch (grade) {
    case '1':
    case '2':
      return '1';
    case '3':
    case '4':
      return '2';
    case '5':
      return '3';
  }
}

/** Map a Ludwig grade (I–III) to the corresponding representative Sinclair grade (1–5). */
export function deriveSinclairFromLudwig(grade: LudwigGradeId): SinclairGradeId {
  switch (grade) {
    case '1':
      return '2';
    case '2':
      return '3';
    case '3':
      return '5';
  }
}

/** Short display code for a Sinclair grade, e.g. `1`–`5`. */
export function formatSinclairCode(grade: SinclairGradeId): string {
  return grade;
}

/** Short display code for a Ludwig grade, e.g. `I`, `II`, `III`. */
export function formatLudwigCode(grade: LudwigGradeId): string {
  switch (grade) {
    case '1':
      return 'I';
    case '2':
      return 'II';
    case '3':
      return 'III';
  }
}

/** Format the saved stage label for whichever scale is active. */
export function formatAssessmentStageLabel(
  entry: Pick<NorwoodAssessmentResult, 'scale' | 'norwoodStage' | 'sinclairGrade' | 'ludwigGrade'>
): string {
  if (entry.scale === 'sinclair') {
    const grade = entry.sinclairGrade ?? '1';
    return `Sinclair ${formatSinclairCode(grade)}`;
  }
  if (entry.scale === 'ludwig') {
    const grade = entry.ludwigGrade ?? deriveLudwigFromSinclair(entry.sinclairGrade ?? '1');
    return `Ludwig ${formatLudwigCode(grade)}`;
  }
  return `Norwood ${formatNorwoodCode(entry.norwoodStage)}`;
}

function isAssessmentScale(val: unknown): val is AssessmentScaleId {
  return typeof val === 'string' && (ASSESSMENT_SCALES as readonly string[]).includes(val);
}

function isSinclairGrade(val: unknown): val is SinclairGradeId {
  return typeof val === 'string' && (SINCLAIR_GRADES as readonly string[]).includes(val);
}

function isLudwigGrade(val: unknown): val is LudwigGradeId {
  return typeof val === 'string' && (LUDWIG_GRADES as readonly string[]).includes(val);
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

/** Read a previously saved hairline & scale assessment from `hairProfile.answers`. */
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

  const rawScale = answers[ANSWER_KEY_SCALE];
  const scale =
    isAssessmentScale(rawScale) && rawScale !== 'norwood' ? rawScale : undefined;
  const sinclairGrade = isSinclairGrade(answers[ANSWER_KEY_SINCLAIR])
    ? (answers[ANSWER_KEY_SINCLAIR] as SinclairGradeId)
    : undefined;
  const ludwigGrade = isLudwigGrade(answers[ANSWER_KEY_LUDWIG])
    ? (answers[ANSWER_KEY_LUDWIG] as LudwigGradeId)
    : undefined;

  return {
    pattern,
    norwoodStage: stage,
    templeDepth,
    crownDensity,
    isDiffusePattern: pattern === 'diffuse',
    assessedAt,
    ...(scale ? { scale } : {}),
    ...(sinclairGrade ? { sinclairGrade } : {}),
    ...(ludwigGrade ? { ludwigGrade } : {}),
  };
}

function parseHistoryEntry(raw: string): NorwoodHistoryEntry | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const obj = parsed as Record<string, unknown>;
    if (
      typeof obj.assessedAt !== 'string' ||
      !obj.assessedAt.trim() ||
      !isHairlinePattern(obj.pattern) ||
      !isNorwoodStage(obj.norwoodStage) ||
      !isTempleDepth(obj.templeDepth) ||
      !isCrownDensity(obj.crownDensity)
    ) {
      return null;
    }
    const scale =
      isAssessmentScale(obj.scale) && obj.scale !== 'norwood' ? obj.scale : undefined;
    const sinclairGrade = isSinclairGrade(obj.sinclairGrade)
      ? obj.sinclairGrade
      : undefined;
    const ludwigGrade = isLudwigGrade(obj.ludwigGrade) ? obj.ludwigGrade : undefined;

    return {
      assessedAt: obj.assessedAt.trim(),
      pattern: obj.pattern,
      norwoodStage: obj.norwoodStage,
      templeDepth: obj.templeDepth,
      crownDensity: obj.crownDensity,
      ...(scale ? { scale } : {}),
      ...(sinclairGrade ? { sinclairGrade } : {}),
      ...(ludwigGrade ? { ludwigGrade } : {}),
    };
  } catch {
    return null;
  }
}

/**
 * Read dated hairline & scale assessment history from `hairProfile.answers`,
 * sorted newest-first by `assessedAt`. Falls back to the latest saved result if
 * no history array exists yet.
 */
export function readAssessmentHistory(answers: HairProfileAnswers): NorwoodHistoryEntry[] {
  const rawHistory = answers[ANSWER_KEY_HISTORY];
  const entries: NorwoodHistoryEntry[] = [];

  if (Array.isArray(rawHistory)) {
    for (const item of rawHistory) {
      if (typeof item !== 'string') continue;
      const entry = parseHistoryEntry(item);
      if (entry) entries.push(entry);
    }
  }

  if (entries.length === 0) {
    const saved = readSavedAssessment(answers);
    if (saved?.assessedAt) {
      return [
        {
          assessedAt: saved.assessedAt,
          pattern: saved.pattern,
          norwoodStage: saved.norwoodStage,
          templeDepth: saved.templeDepth,
          crownDensity: saved.crownDensity,
          ...(saved.scale ? { scale: saved.scale } : {}),
          ...(saved.sinclairGrade ? { sinclairGrade: saved.sinclairGrade } : {}),
          ...(saved.ludwigGrade ? { ludwigGrade: saved.ludwigGrade } : {}),
        },
      ];
    }
    return [];
  }

  return entries.sort((a, b) => b.assessedAt.localeCompare(a.assessedAt));
}

/** Merge a hairline & scale assessment (plus dated history entry) into `hairProfile.answers`. */
export function writeAssessmentToAnswers(
  answers: HairProfileAnswers,
  assessment: NorwoodAssessmentResult,
  assessedDate: string
): HairProfileAnswers {
  const useAlternateScale =
    assessment.scale === 'sinclair' || assessment.scale === 'ludwig';
  const resolvedSinclair = useAlternateScale
    ? assessment.sinclairGrade ?? deriveSinclairGrade(assessment)
    : undefined;
  const resolvedLudwig = useAlternateScale
    ? assessment.ludwigGrade ?? deriveLudwigFromSinclair(resolvedSinclair!)
    : undefined;

  const existingHistory = readAssessmentHistory(answers);
  const newEntry: NorwoodHistoryEntry = {
    assessedAt: assessedDate,
    pattern: assessment.pattern,
    norwoodStage: assessment.norwoodStage,
    templeDepth: assessment.templeDepth,
    crownDensity: assessment.crownDensity,
    ...(useAlternateScale ? { scale: assessment.scale } : {}),
    ...(resolvedSinclair ? { sinclairGrade: resolvedSinclair } : {}),
    ...(resolvedLudwig ? { ludwigGrade: resolvedLudwig } : {}),
  };
  const updatedHistory = [
    newEntry,
    ...existingHistory.filter((entry) => entry.assessedAt !== assessedDate),
  ].sort((a, b) => b.assessedAt.localeCompare(a.assessedAt));

  const next: HairProfileAnswers = { ...answers };
  next[ANSWER_KEY_PATTERN] = assessment.pattern;
  next[ANSWER_KEY_NORWOOD] = assessment.norwoodStage;
  next[ANSWER_KEY_TEMPLE] = assessment.templeDepth;
  next[ANSWER_KEY_CROWN] = assessment.crownDensity;
  next[ANSWER_KEY_ASSESSED_AT] = assessedDate;
  next[ANSWER_KEY_HISTORY] = updatedHistory.map((entry) => JSON.stringify(entry));

  if (useAlternateScale && assessment.scale) {
    next[ANSWER_KEY_SCALE] = assessment.scale;
    if (resolvedSinclair) next[ANSWER_KEY_SINCLAIR] = resolvedSinclair;
    if (resolvedLudwig) next[ANSWER_KEY_LUDWIG] = resolvedLudwig;
  } else {
    delete next[ANSWER_KEY_SCALE];
    delete next[ANSWER_KEY_SINCLAIR];
    delete next[ANSWER_KEY_LUDWIG];
  }

  return next;
}
