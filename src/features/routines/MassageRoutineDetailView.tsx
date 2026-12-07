import { BookOpen, Lock } from '@/ui/icons';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  GradeBadge,
  HeroHeader,
  ListRow,
  PillButton,
  PlaceholderArt,
  Screen,
  SectionCard,
  StatTriplet,
  Text,
} from '@/ui/components';
import { maxContentWidth, useTheme } from '@/ui/theme';

import { splitDuration, type MassageRoutineDetail } from './massageRoutineDetail';

const THUMBNAIL_SIZE = 56;

export type MassageRoutineDetailViewProps = {
  routine: MassageRoutineDetail;
  onBack: () => void;
};

/**
 * Routine detail for a massage routine. Every health sentence on this screen
 * comes from the content database through the view-model; the strings here
 * are headings, units and controls only.
 */
export function MassageRoutineDetailView({ routine, onBack }: MassageRoutineDetailViewProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();

  const length = t('routine.length', { minutes: routine.minutes });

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
    <ScrollView
      testID="routine-detail"
      style={{ flex: 1, backgroundColor: theme.colors.bgBase }}
      contentContainerStyle={{ paddingBottom: insets.bottom + theme.spacing.s24 }}>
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

        <SectionCard testID="routine-stats">
          <StatTriplet
            items={[
              { label: t('routine.stats.length'), value: length },
              { label: t('routine.stats.frequency'), value: routine.frequency },
              // TODO(content): when the evidence entry is hidden or missing
              // there is no grade to show; the cell then holds a dash.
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
                style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s12, flex: 1 }}>
                <GradeBadge grade={routine.grade.grade} label={gradeLabel} />
                <Text variant="caption" tone="secondary" style={{ flex: 1 }}>
                  {routine.grade.meaning}
                </Text>
              </View>
            </View>
          ) : null}
        </SectionCard>

        <SectionCard testID="routine-nav">
          {/* The evidence sheet is phase 4. Until it exists the row says so
              and is not pressable. "What the label says" applies to treatment
              presets only, so it has no row here. */}
          <ListRow
            testID="routine-evidence-row"
            icon={BookOpen}
            title={t('routine.evidence')}
            caption={t('routine.notBuiltYet')}
            accessibilityLabel={t('routine.unavailableRow', { title: t('routine.evidence') })}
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
                  <PlaceholderArt seed={step.artSeed} style={{ flex: 1 }} />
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

        {/* The guided player is phase 4: the button is present but disabled,
            with a lock icon and a caption so the state is not colour alone. */}
        <View style={{ gap: theme.spacing.s8 }}>
          <PillButton
            testID="routine-start"
            label={t('routine.start')}
            leadingIcon={Lock}
            disabled
            accessibilityHint={t('routine.notBuiltYet')}
          />
          <Text variant="caption" tone="secondary" style={{ textAlign: 'center' }}>
            {t('routine.notBuiltYet')}
          </Text>
        </View>
      </View>
    </ScrollView>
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
