import { BookOpen, Play } from '@/ui/icons';
import { useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from 'zustand';

import {
  getContent,
  isEntryHidden,
  reviewFlagStore,
  subscribeContent,
  type FlagOverride,
} from '@/content';
import {
  CautionCard,
  GradeBadge,
  HeroHeader,
  ListRow,
  NotMedicalAdviceFooter,
  PillButton,
  PlaceholderArt,
  Screen,
  SectionCard,
  SourceLinks,
  StatTriplet,
  Text,
} from '@/ui/components';
import { maxContentWidth, useTheme } from '@/ui/theme';

import {
  buildSafeMassageEvidenceSheet,
  type MassageTrackingSummary,
} from './massagePlayer';
import { splitDuration, type MassageRoutineDetail } from './massageRoutineDetail';
import { TechniqueIllustration } from './TechniqueIllustration';

const THUMBNAIL_SIZE = 56;

function resolveDoNotMassage(
  routineDoNotMassage: string[] | null,
  entry: Parameters<typeof isEntryHidden>[0] & { draft_list: readonly string[] },
  _overrides: Readonly<Record<string, FlagOverride>>
): string[] | null {
  if (routineDoNotMassage !== null) return routineDoNotMassage;
  return isEntryHidden(entry) ? null : [...entry.draft_list];
}

export type MassageRoutineDetailViewProps = {
  routine: MassageRoutineDetail;
  tracking?: MassageTrackingSummary;
  onStart?: () => void;
  onBack: () => void;
};

/**
 * Routine detail for a massage routine. Every health sentence on this screen
 * comes from the content database through the view-model; the strings here
 * are headings, units and controls only.
 */
export function MassageRoutineDetailView({
  routine,
  tracking,
  onStart,
  onBack,
}: MassageRoutineDetailViewProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const [evidenceOpen, setEvidenceOpen] = useState(false);

  const content = useSyncExternalStore(subscribeContent, getContent, getContent);
  const flagOverrides = useStore(reviewFlagStore, (s) => s.overrides);
  const doNotMassage = resolveDoNotMassage(
    routine.doNotMassage,
    content.massage.do_not_massage,
    flagOverrides
  );

  const length = t('routine.length', { minutes: routine.minutes });
  const evidenceSheet = evidenceOpen ? buildSafeMassageEvidenceSheet(routine.id) : null;

  const formatDuration = (totalSeconds: number) => {
    const { minutes, seconds } = splitDuration(totalSeconds);
    if (minutes > 0 && seconds > 0) return t('routine.duration.both', { minutes, seconds });
    if (minutes > 0) return t('routine.duration.minutes', { minutes });
    return t('routine.duration.seconds', { seconds });
  };

  const gradeLabel = routine.grade
    ? t('routine.gradeLabel', { grade: routine.grade.grade, meaning: routine.grade.meaning })
    : undefined;

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.bgBase }}>
    <ScrollView
      testID="routine-detail"
      style={{ flex: 1, backgroundColor: theme.colors.bgBase }}
      contentContainerStyle={{ paddingBottom: theme.spacing.s24 }}>
      <HeroHeader
        testID="routine-hero"
        title={routine.name}
        badges={[length, t('routine.steps', { count: routine.steps.length })]}
        image={<PlaceholderArt seed={routine.id} style={{ flex: 1 }} />}
        onBack={onBack}
        backLabel={t('common.back')}
      />

      <View
        style={{
          width: '100%',
          maxWidth: maxContentWidth,
          alignSelf: 'center',
          paddingHorizontal: theme.layout.screenPadding,
          paddingTop: theme.layout.cardGap,
          gap: theme.layout.cardGap,
        }}>
        <SectionCard testID="routine-about" title={t('routine.about')}>
          <Text>{routine.about}</Text>
          {/* Master prompt 5.2: the fidelity note stays in plain view. */}
          <Text variant="label" tone="secondary">
            {t('routine.fidelityHeading')}
          </Text>
          <Text testID="routine-fidelity">{routine.fidelity}</Text>
        </SectionCard>

        {doNotMassage && doNotMassage.length > 0 ? (
          <CautionCard testID="routine-do-not-massage" title={t('routine.cautionsTitle')}>
            {doNotMassage.map((item) => (
              <Text key={item}>• {item}</Text>
            ))}
          </CautionCard>
        ) : null}

        <SectionCard testID="routine-stats">
          <StatTriplet
            items={[
              { label: t('routine.stats.length'), value: length },
              { label: t('routine.stats.frequency'), value: routine.frequency },
              { label: t('routine.stats.grade'), value: routine.grade?.grade ?? '–' },
            ]}
          />
          {routine.grade && gradeLabel ? (
            <View
              testID="routine-grade"
              accessible
              accessibilityLabel={gradeLabel}
              style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s12 }}>
              <View
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: theme.spacing.s12,
                  flex: 1,
                }}>
                <GradeBadge grade={routine.grade.grade} label={gradeLabel} />
                <Text variant="caption" tone="secondary" style={{ flex: 1 }}>
                  {routine.grade.meaning}
                </Text>
              </View>
            </View>
          ) : null}
        </SectionCard>

        {tracking ? (
          <SectionCard testID="routine-tracking" title={t('routine.tracking.title')}>
            {/* Neutral stats per massage.tracking.copy_rule: no hours target or result promise. */}
            <StatTriplet
              items={[
                { label: t('routine.tracking.thisWeek'), value: String(tracking.sessionsThisWeek) },
                { label: t('routine.tracking.streak'), value: String(tracking.streak) },
                {
                  label: t('routine.tracking.totalHours'),
                  value: t('routine.tracking.hoursUnit', { hours: tracking.totalHours }),
                },
              ]}
            />
          </SectionCard>
        ) : null}

        <SectionCard testID="routine-nav">
          <ListRow
            testID="routine-evidence-row"
            icon={BookOpen}
            title={t('routine.evidence')}
            onPress={() => setEvidenceOpen(true)}
          />
        </SectionCard>

        <SectionCard testID="routine-steps" title={t('routine.stepsTitle')}>
          <View style={{ gap: theme.spacing.s8 }}>
            {routine.steps.map((step) => (
              <View
                key={step.position}
                testID={`routine-step-${step.position}`}
                accessible
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: theme.spacing.s12,
                  padding: theme.spacing.s12,
                  borderRadius: theme.radius.inner,
                  backgroundColor: theme.colors.bgCardRaised,
                }}>
                <View
                  style={{
                    width: THUMBNAIL_SIZE,
                    height: THUMBNAIL_SIZE,
                    borderRadius: theme.radius.small,
                    overflow: 'hidden',
                  }}>
                  <TechniqueIllustration
                    techniqueId={step.techniqueId}
                    size={THUMBNAIL_SIZE}
                    animated={false}
                  />
                </View>
                <View style={{ flex: 1, gap: theme.spacing.s4 }}>
                  <Text variant="bodyStrong" tone="accent">
                    {step.label ?? t('routine.stepNumber', { number: step.position })}
                  </Text>
                  <Text variant="caption" tone="secondary">
                    {formatDuration(step.seconds)}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </SectionCard>
      </View>

      <Modal
        visible={evidenceOpen}
        animationType="slide"
        onRequestClose={() => setEvidenceOpen(false)}>
        <Screen testID="routine-evidence-modal" edges={['top', 'left', 'right', 'bottom']}>
          <Text variant="title">{t('routine.evidenceSheet.title')}</Text>
          {evidenceSheet ? (
            <>
              <SectionCard title={t('routine.about')}>
                <Text>{evidenceSheet.honestSummary}</Text>
                <Text variant="label" tone="secondary">
                  {t('routine.fidelityHeading')}
                </Text>
                <Text>{evidenceSheet.fidelity}</Text>
              </SectionCard>

              {evidenceSheet.study ? (
                <SectionCard title={t('routine.evidenceSheet.studyGroup')}>
                  <Text>{evidenceSheet.study.who}</Text>
                  {evidenceSheet.study.findings ? (
                    <>
                      <Text variant="label" tone="secondary">
                        {t('routine.evidenceSheet.findings')}
                      </Text>
                      <Text>{evidenceSheet.study.findings}</Text>
                    </>
                  ) : null}
                  {evidenceSheet.study.notReported.length > 0 ? (
                    <>
                      <Text variant="label" tone="secondary">
                        {t('routine.evidenceSheet.notReported')}
                      </Text>
                      {evidenceSheet.study.notReported.map((item) => (
                        <Text key={item}>• {item}</Text>
                      ))}
                    </>
                  ) : null}
                </SectionCard>
              ) : null}

              {evidenceSheet.interventionSummary ? (
                <SectionCard title={t('routine.evidenceSheet.summary')}>
                  <Text>{evidenceSheet.interventionSummary}</Text>
                  {evidenceSheet.interventionLimitations ? (
                    <>
                      <Text variant="label" tone="secondary">
                        {t('routine.evidenceSheet.limitations')}
                      </Text>
                      <Text>{evidenceSheet.interventionLimitations}</Text>
                    </>
                  ) : null}
                </SectionCard>
              ) : null}

              {evidenceSheet.sources.length > 0 ? (
                <SectionCard>
                  <SourceLinks urls={evidenceSheet.sources} />
                </SectionCard>
              ) : null}
            </>
          ) : null}
          <NotMedicalAdviceFooter />
          <PillButton
            testID="routine-evidence-close"
            variant="secondary"
            label={t('common.close')}
            onPress={() => setEvidenceOpen(false)}
          />
        </Screen>
      </Modal>
    </ScrollView>
      {/* Always in reach: the page above is longer than a screen. */}
      <View
        style={{
          width: '100%',
          maxWidth: maxContentWidth,
          alignSelf: 'center',
          paddingHorizontal: theme.layout.screenPadding,
          paddingTop: theme.spacing.s8,
          paddingBottom: insets.bottom + theme.spacing.s12,
        }}>
        <PillButton
          testID="routine-start"
          label={t('routine.start')}
          leadingIcon={Play}
          onPress={onStart}
          disabled={!onStart}
        />
      </View>
    </View>
  );
}

export type RoutineNotFoundViewProps = { onBack: () => void };

/** Shown for an unknown id, or a routine hidden by a review flag. */
export function RoutineNotFoundView({ onBack }: RoutineNotFoundViewProps) {
  const { t } = useTranslation();
  return (
    <Screen testID="routine-not-found" edges={['top', 'left', 'right', 'bottom']}>
      <Text variant="title">{t('routine.notFound.title')}</Text>
      <Text tone="secondary">{t('routine.notFound.body')}</Text>
      <PillButton
        testID="routine-not-found-back"
        variant="secondary"
        label={t('routine.notFound.back')}
        onPress={onBack}
      />
    </Screen>
  );
}
