/**
 * Interactive Hairline Pattern & Hamilton–Norwood Scale self-check view.
 *
 * Guides the user through:
 * 1. Visual hairline pattern selection (Full, M-shape, O-shape, M + O, U-shape, Diffuse)
 * 2. Front & temple recession depth
 * 3. Crown & hair-bridge density
 * 4. Visual Norwood Stage (I–VII) result with interactive scale comparison & local save
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  Badge,
  CautionCard,
  NotMedicalAdviceFooter,
  PillButton,
  PillButtonPair,
  ProgressBar,
  Screen,
  SectionCard,
  Text,
} from '@/ui/components';
import { Camera, Check, RotateCcw } from '@/ui/icons';
import { useTheme } from '@/ui/theme';
import { HairlinePatternSvg, NorwoodStageSvg } from './HairlineDiagramSvg';
import {
  CROWN_DENSITIES,
  HAIRLINE_PATTERNS,
  NORWOOD_STAGES,
  TEMPLE_DEPTHS,
  defaultDetailsForPattern,
  evaluateNorwoodAssessment,
  formatNorwoodCode,
  type CrownDensityId,
  type HairlinePatternId,
  type NorwoodAssessmentResult,
  type NorwoodStageId,
  type TempleDepthId,
} from './norwoodAssessment';

type AssessmentStep = 'pattern' | 'temples' | 'crown' | 'result';

export interface NorwoodAssessmentViewProps {
  initialAssessment?: NorwoodAssessmentResult | null;
  onSave: (result: NorwoodAssessmentResult) => void;
  onOpenPhotos?: () => void;
}

export function NorwoodAssessmentView({
  initialAssessment,
  onSave,
  onOpenPhotos,
}: NorwoodAssessmentViewProps) {
  const theme = useTheme();
  const { t } = useTranslation();

  const [step, setStep] = useState<AssessmentStep>(initialAssessment ? 'result' : 'pattern');
  const [pattern, setPattern] = useState<HairlinePatternId>(initialAssessment?.pattern ?? 'm_shape');
  const [templeDepth, setTempleDepth] = useState<TempleDepthId>(
    initialAssessment?.templeDepth ?? 'moderate'
  );
  const [crownDensity, setCrownDensity] = useState<CrownDensityId>(
    initialAssessment?.crownDensity ?? 'full'
  );
  const [stageOverride, setStageOverride] = useState<NorwoodStageId | null>(
    initialAssessment?.norwoodStage ?? null
  );
  const [savedNotice, setSavedNotice] = useState(false);

  const computed = evaluateNorwoodAssessment({ pattern, templeDepth, crownDensity });
  const activeStage: NorwoodStageId = stageOverride ?? computed.norwoodStage;
  const currentResult: NorwoodAssessmentResult = {
    ...computed,
    norwoodStage: activeStage,
    manuallyAdjusted: stageOverride !== null && stageOverride !== computed.norwoodStage,
  };

  const patternTitle = (id: HairlinePatternId): string => {
    switch (id) {
      case 'full':
        return t('assessment.patterns.fullTitle');
      case 'm_shape':
        return t('assessment.patterns.mTitle');
      case 'o_shape':
        return t('assessment.patterns.oTitle');
      case 'm_and_o':
        return t('assessment.patterns.moTitle');
      case 'u_shape':
        return t('assessment.patterns.uTitle');
      case 'diffuse':
        return t('assessment.patterns.diffuseTitle');
    }
  };

  const patternDesc = (id: HairlinePatternId): string => {
    switch (id) {
      case 'full':
        return t('assessment.patterns.fullDesc');
      case 'm_shape':
        return t('assessment.patterns.mDesc');
      case 'o_shape':
        return t('assessment.patterns.oDesc');
      case 'm_and_o':
        return t('assessment.patterns.moDesc');
      case 'u_shape':
        return t('assessment.patterns.uDesc');
      case 'diffuse':
        return t('assessment.patterns.diffuseDesc');
    }
  };

  const templeTitle = (id: TempleDepthId): string => {
    switch (id) {
      case 'none':
        return t('assessment.temples.noneTitle');
      case 'slight':
        return t('assessment.temples.slightTitle');
      case 'moderate':
        return t('assessment.temples.moderateTitle');
      case 'deep':
        return t('assessment.temples.deepTitle');
    }
  };

  const templeDesc = (id: TempleDepthId): string => {
    switch (id) {
      case 'none':
        return t('assessment.temples.noneDesc');
      case 'slight':
        return t('assessment.temples.slightDesc');
      case 'moderate':
        return t('assessment.temples.moderateDesc');
      case 'deep':
        return t('assessment.temples.deepDesc');
    }
  };

  const crownTitle = (id: CrownDensityId): string => {
    switch (id) {
      case 'full':
        return t('assessment.crown.fullTitle');
      case 'mild':
        return t('assessment.crown.mildTitle');
      case 'clear_with_bridge':
        return t('assessment.crown.clearBridgeTitle');
      case 'narrow_bridge':
        return t('assessment.crown.narrowBridgeTitle');
      case 'merged':
        return t('assessment.crown.mergedTitle');
      case 'narrow_band':
        return t('assessment.crown.narrowBandTitle');
    }
  };

  const crownDesc = (id: CrownDensityId): string => {
    switch (id) {
      case 'full':
        return t('assessment.crown.fullDesc');
      case 'mild':
        return t('assessment.crown.mildDesc');
      case 'clear_with_bridge':
        return t('assessment.crown.clearBridgeDesc');
      case 'narrow_bridge':
        return t('assessment.crown.narrowBridgeDesc');
      case 'merged':
        return t('assessment.crown.mergedDesc');
      case 'narrow_band':
        return t('assessment.crown.narrowBandDesc');
    }
  };

  const stageTitle = (id: NorwoodStageId): string => {
    switch (id) {
      case '1':
        return t('assessment.stages.s1Title');
      case '2':
        return t('assessment.stages.s2Title');
      case '3':
        return t('assessment.stages.s3Title');
      case '3_vertex':
        return t('assessment.stages.s3vTitle');
      case '4':
        return t('assessment.stages.s4Title');
      case '5':
        return t('assessment.stages.s5Title');
      case '6':
        return t('assessment.stages.s6Title');
      case '7':
        return t('assessment.stages.s7Title');
    }
  };

  const stageDesc = (id: NorwoodStageId): string => {
    switch (id) {
      case '1':
        return t('assessment.stages.s1Desc');
      case '2':
        return t('assessment.stages.s2Desc');
      case '3':
        return t('assessment.stages.s3Desc');
      case '3_vertex':
        return t('assessment.stages.s3vDesc');
      case '4':
        return t('assessment.stages.s4Desc');
      case '5':
        return t('assessment.stages.s5Desc');
      case '6':
        return t('assessment.stages.s6Desc');
      case '7':
        return t('assessment.stages.s7Desc');
    }
  };

  const handleSelectPattern = (next: HairlinePatternId) => {
    setPattern(next);
    const defaults = defaultDetailsForPattern(next);
    setTempleDepth(defaults.templeDepth);
    setCrownDensity(defaults.crownDensity);
    setStageOverride(null);
    setSavedNotice(false);
  };

  const handleSave = () => {
    onSave(currentResult);
    setSavedNotice(true);
  };

  const handleRetake = () => {
    setStageOverride(null);
    setSavedNotice(false);
    setStep('pattern');
  };

  const stepIndex = step === 'pattern' ? 1 : step === 'temples' ? 2 : step === 'crown' ? 3 : 3;

  return (
    <Screen testID="assessment-screen" edges={['left', 'right', 'bottom']}>
      <Text variant="title">{t('assessment.title')}</Text>
      <Text tone="secondary">{t('assessment.subtitle')}</Text>

      {step !== 'result' ? (
        <View style={{ gap: theme.spacing.s8 }}>
          <Text variant="caption" tone="secondary">
            {t('assessment.stepProgress', { current: stepIndex, total: 3 })}
          </Text>
          <ProgressBar
            value={stepIndex / 3}
            accessibilityLabel={t('assessment.stepProgress', { current: stepIndex, total: 3 })}
          />
        </View>
      ) : null}

      {/* Step 1: Hairline Pattern (Full, M, O, M+O, U, Diffuse) */}
      {step === 'pattern' ? (
        <SectionCard testID="assessment-step-pattern" title={t('assessment.step1Title')}>
          <Text variant="caption" tone="secondary">
            {t('assessment.step1Subtitle')}
          </Text>
          <View style={styles.patternGrid}>
            {HAIRLINE_PATTERNS.map((id) => {
              const isSelected = pattern === id;
              return (
                <Pressable
                  key={id}
                  testID={`assessment-pattern-${id}`}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => handleSelectPattern(id)}
                  style={[
                    styles.patternCard,
                    {
                      backgroundColor: isSelected
                        ? theme.colors.bgCardRaised
                        : theme.colors.bgBase,
                      borderColor: isSelected ? theme.colors.accent : theme.colors.outline,
                      borderWidth: isSelected ? 2 : 1,
                      borderRadius: theme.radius.card,
                      padding: theme.spacing.s12,
                      minHeight: theme.minTouchTarget,
                    },
                  ]}>
                  <HairlinePatternSvg pattern={id} size={76} selected={isSelected} />
                  <Text variant="bodyStrong" style={styles.centerText}>
                    {patternTitle(id)}
                  </Text>
                  <Text variant="caption" tone="secondary" style={styles.centerText}>
                    {patternDesc(id)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <PillButton
            testID="assessment-pattern-next"
            label={t('common.continue')}
            onPress={() => setStep('temples')}
          />
        </SectionCard>
      ) : null}

      {/* Step 2: Front & Temple Recession Depth */}
      {step === 'temples' ? (
        <SectionCard testID="assessment-step-temples" title={t('assessment.step2Title')}>
          <Text variant="caption" tone="secondary">
            {t('assessment.step2Subtitle')}
          </Text>
          <View style={{ gap: theme.spacing.s8 }}>
            {TEMPLE_DEPTHS.map((id) => {
              const isSelected = templeDepth === id;
              return (
                <Pressable
                  key={id}
                  testID={`assessment-temple-${id}`}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => {
                    setTempleDepth(id);
                    setStageOverride(null);
                    setSavedNotice(false);
                  }}
                  style={{
                    backgroundColor: isSelected ? theme.colors.bgCardRaised : theme.colors.bgBase,
                    borderColor: isSelected ? theme.colors.accent : theme.colors.outline,
                    borderWidth: isSelected ? 2 : 1,
                    borderRadius: theme.radius.inner,
                    padding: theme.spacing.s12,
                    minHeight: theme.minTouchTarget,
                    gap: theme.spacing.s4,
                  }}>
                  <Text variant="bodyStrong">{templeTitle(id)}</Text>
                  <Text variant="caption" tone="secondary">
                    {templeDesc(id)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <PillButtonPair
            previous={{
              label: t('common.back'),
              onPress: () => setStep('pattern'),
            }}
            next={{
              label: t('common.continue'),
              onPress: () => setStep('crown'),
            }}
          />
        </SectionCard>
      ) : null}

      {/* Step 3: Crown & Bridge Density */}
      {step === 'crown' ? (
        <SectionCard testID="assessment-step-crown" title={t('assessment.step3Title')}>
          <Text variant="caption" tone="secondary">
            {t('assessment.step3Subtitle')}
          </Text>
          <View style={{ gap: theme.spacing.s8 }}>
            {CROWN_DENSITIES.map((id) => {
              const isSelected = crownDensity === id;
              return (
                <Pressable
                  key={id}
                  testID={`assessment-crown-${id}`}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => {
                    setCrownDensity(id);
                    setStageOverride(null);
                    setSavedNotice(false);
                  }}
                  style={{
                    backgroundColor: isSelected ? theme.colors.bgCardRaised : theme.colors.bgBase,
                    borderColor: isSelected ? theme.colors.accent : theme.colors.outline,
                    borderWidth: isSelected ? 2 : 1,
                    borderRadius: theme.radius.inner,
                    padding: theme.spacing.s12,
                    minHeight: theme.minTouchTarget,
                    gap: theme.spacing.s4,
                  }}>
                  <Text variant="bodyStrong">{crownTitle(id)}</Text>
                  <Text variant="caption" tone="secondary">
                    {crownDesc(id)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <PillButtonPair
            previous={{
              label: t('common.back'),
              onPress: () => setStep('temples'),
            }}
            next={{
              label: t('assessment.viewResult'),
              onPress: () => setStep('result'),
            }}
          />
        </SectionCard>
      ) : null}

      {/* Result Screen: Pattern + Norwood Level + Full Interactive Scale */}
      {step === 'result' ? (
        <>
          <SectionCard testID="assessment-result-card" title={t('assessment.resultTitle')}>
            <View style={styles.resultHero}>
              <NorwoodStageSvg stage={activeStage} size={132} selected />
              <View style={styles.resultBadges}>
                <Badge
                  testID="assessment-result-pattern-badge"
                  tone="neutral"
                  label={t('assessment.resultPatternBadge', { pattern: patternTitle(pattern) })}
                />
                <Badge
                  testID="assessment-result-norwood-badge"
                  tone="accent"
                  label={stageTitle(activeStage)}
                />
              </View>
              <Text variant="cardTitle" style={styles.centerText}>
                {stageTitle(activeStage)}
              </Text>
              <Text tone="secondary" style={styles.centerText}>
                {stageDesc(activeStage)}
              </Text>
            </View>

            {currentResult.isDiffusePattern ? (
              <CautionCard
                testID="assessment-diffuse-note"
                title={t('assessment.diffuseNoteTitle')}
                body={t('assessment.diffuseNoteBody')}
              />
            ) : null}

            <Text variant="caption" tone="secondary">
              {t('assessment.selfCheckNote')}
            </Text>

            <PillButton
              testID="assessment-save-button"
              leadingIcon={Check}
              label={t('assessment.saveToProfile')}
              onPress={handleSave}
            />

            {savedNotice ? (
              <Text testID="assessment-saved-notice" variant="caption" tone="accent">
                {t('assessment.savedLocally')}
              </Text>
            ) : null}

            {onOpenPhotos ? (
              <PillButton
                testID="assessment-open-photos"
                variant="secondary"
                leadingIcon={Camera}
                label={t('assessment.takeBaselinePhotos')}
                onPress={onOpenPhotos}
              />
            ) : null}

            <PillButton
              testID="assessment-retake-button"
              variant="secondary"
              leadingIcon={RotateCcw}
              label={t('assessment.retake')}
              onPress={handleRetake}
            />
          </SectionCard>

          {/* Interactive Norwood Scale (I – VII) Comparison & Fine-Tune */}
          <SectionCard testID="assessment-scale-card" title={t('assessment.scaleTitle')}>
            <Text variant="caption" tone="secondary">
              {t('assessment.scaleSubtitle')}
            </Text>
            <View style={styles.scaleGrid}>
              {NORWOOD_STAGES.map((stageId) => {
                const isSelected = activeStage === stageId;
                return (
                  <Pressable
                    key={stageId}
                    testID={`assessment-scale-${stageId}`}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    onPress={() => {
                      setStageOverride(stageId);
                      setSavedNotice(false);
                    }}
                    style={[
                      styles.scaleCard,
                      {
                        backgroundColor: isSelected
                          ? theme.colors.bgCardRaised
                          : theme.colors.bgBase,
                        borderColor: isSelected ? theme.colors.accent : theme.colors.outline,
                        borderWidth: isSelected ? 2 : 1,
                        borderRadius: theme.radius.inner,
                        padding: theme.spacing.s8,
                        minHeight: theme.minTouchTarget,
                      },
                    ]}>
                    <NorwoodStageSvg stage={stageId} size={60} selected={isSelected} />
                    <Text variant="label" style={styles.centerText}>
                      {formatNorwoodCode(stageId)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </SectionCard>
        </>
      ) : null}

      <NotMedicalAdviceFooter />
    </Screen>
  );
}

const styles = StyleSheet.create({
  patternGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  patternCard: {
    width: '48%',
    alignItems: 'center',
    gap: 6,
  },
  resultHero: {
    alignItems: 'center',
    gap: 10,
  },
  resultBadges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  scaleGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  scaleCard: {
    width: '23%',
    alignItems: 'center',
    gap: 4,
  },
  centerText: {
    textAlign: 'center',
  },
});
