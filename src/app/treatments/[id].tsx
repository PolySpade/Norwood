import { useLocalSearchParams, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { getContent } from '@/content';
import { useAppStore } from '@/data/appStore';
import { now, toLocalDate } from '@/db/helpers';
import {
  evaluateKetoconazoleCourse,
  evaluateTreatmentCheckpoints,
  getPsaTip,
  getLinkedIntervention,
  getVisibleStopAndSeeDoctor,
  isMinoxidilSpacingTooClose,
} from '@/features/treatments/treatmentLogic';
import { intervalReminderDates } from '@/features/treatments/treatmentSchedule';
import {
  Badge,
  CautionCard,
  GradeBadge,
  ListRow,
  NotMedicalAdviceFooter,
  PillButton,
  Screen,
  SectionCard,
  SegmentedTabs,
  Text,
} from '@/ui/components';
import { Check, ExternalLink, FileText, TriangleAlert } from '@/ui/icons';
import { goBackOr } from '@/ui/navigation/backNavigation';
import { useTheme } from '@/ui/theme';

type TabKey = 'routine' | 'label' | 'evidence';

export default function TreatmentDetailScreen() {
  const { id } = useLocalSearchParams<{ id?: string | string[] }>();
  const router = useRouter();
  const theme = useTheme();
  const { t } = useTranslation();
  const content = getContent();

  const treatmentId = typeof id === 'string' ? id : '';
  const treatment = useAppStore((s) => s.treatments.find((tr) => tr.id === treatmentId) ?? null);
  const treatmentLogs = useAppStore((s) => s.treatmentLogs);
  const logTreatmentTaken = useAppStore((s) => s.logTreatmentTaken);
  const setTreatmentPaused = useAppStore((s) => s.setTreatmentPaused);
  const setKetoconazoleWeek4Result = useAppStore((s) => s.setKetoconazoleWeek4Result);
  const stopTreatment = useAppStore((s) => s.stopTreatment);

  const [tab, setTab] = useState<TabKey>('routine');
  const [spacingNotice, setSpacingNotice] = useState(false);
  const [showStopSheet, setShowStopSheet] = useState(false);
  const [dryingRemaining, setDryingRemaining] = useState<number | null>(null);

  useEffect(() => {
    if (dryingRemaining === null || dryingRemaining <= 0) return;
    const timer = setInterval(() => {
      setDryingRemaining((prev) => (prev !== null && prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [dryingRemaining]);

  const preset = useMemo(
    () =>
      treatment
        ? content.treatment_presets.presets.find((p) => p.id === treatment.presetId) ?? null
        : null,
    [content, treatment]
  );

  const intervention = preset ? getLinkedIntervention(preset, content) : null;
  const stopItems = preset ? getVisibleStopAndSeeDoctor(preset) : [];
  const today = toLocalDate(new Date());

  const ketoCourse =
    treatment && treatment.presetId === 'ketoconazole_shampoo'
      ? evaluateKetoconazoleCourse(treatment.courseStartDate, today, treatment.strength, content)
      : null;

  const checkpoints = treatment
    ? evaluateTreatmentCheckpoints(treatment.presetId, treatment.courseStartDate, today, content)
    : [];

  const psaTip = treatment ? getPsaTip(treatment.presetId, content) : null;

  // Auto-pause ketoconazole reminders once week 8 completes
  useEffect(() => {
    if (treatment && ketoCourse?.shouldPauseReminders && !treatment.paused) {
      setTreatmentPaused(treatment.id, true);
    }
  }, [treatment, ketoCourse?.shouldPauseReminders, setTreatmentPaused]);

  if (!treatment) {
    return (
      <Screen>
        <Text variant="title">{t('routine.notFound.title')}</Text>
        <PillButton label={t('common.back')} onPress={() => goBackOr(router, '/treatments')} />
      </Screen>
    );
  }

  const myLogs = treatmentLogs.filter((l) => l.treatmentId === treatment.id);
  const todayLogs = myLogs.filter((l) => l.localDate === today);

  const handleLogTaken = () => {
    const ts = now();
    if (
      treatment.presetId === 'minoxidil_topical' &&
      treatment.schedule.kind === 'daily' &&
      treatment.schedule.times.length >= 2
    ) {
      const tooClose = isMinoxidilSpacingTooClose(
        myLogs.map((l) => l.takenAt),
        ts
      );
      setSpacingNotice(tooClose);
    }
    logTreatmentTaken(treatment.id, ts, today);
  };

  return (
    <Screen testID="treatment-detail-screen" edges={['top', 'left', 'right', 'bottom']}>
      <Text variant="title">{treatment.name}</Text>
      <Text tone="secondary">{content.treatment_presets.global_rules[0]}</Text>

      <SegmentedTabs
        testID="treatment-tabs"
        value={tab}
        onChange={setTab}
        items={[
          { key: 'routine', label: t('treatments.tabs.routine') },
          { key: 'label', label: t('treatments.tabs.label') },
          { key: 'evidence', label: t('treatments.tabs.evidence') },
        ]}
      />

      {tab === 'routine' ? (
        <View style={{ gap: theme.layout.cardGap }}>
          {ketoCourse ? (
            <SectionCard
              testID="keto-course-card"
              title={t('treatments.ketoCourseCounter', {
                week: ketoCourse.displayWeek,
                total: ketoCourse.totalWeeks,
              })}>
              <Text variant="caption" tone="secondary">
                {t('treatments.ketoOffLabelNotice')}
              </Text>
              {ketoCourse.courseComplete && ketoCourse.afterCourseText ? (
                <CautionCard
                  testID="keto-after-course"
                  title={t('treatments.ketoCoursePaused')}
                  body={ketoCourse.afterCourseText}
                />
              ) : null}
              {ketoCourse.showWeek4FlakingCheck && treatment.week4FlakingImproved === null ? (
                <View style={{ gap: theme.spacing.s8 }}>
                  <Text variant="bodyStrong">{t('treatments.ketoWeek4Question')}</Text>
                  <View style={{ flexDirection: 'row', gap: theme.spacing.s8 }}>
                    <PillButton
                      variant="secondary"
                      label={t('common.yes')}
                      onPress={() => setKetoconazoleWeek4Result(treatment.id, true)}
                    />
                    <PillButton
                      variant="secondary"
                      label={t('common.no')}
                      onPress={() => setKetoconazoleWeek4Result(treatment.id, false)}
                    />
                  </View>
                </View>
              ) : null}
              {treatment.week4FlakingImproved === false && ketoCourse.week4DoctorFact ? (
                <CautionCard
                  testID="keto-week4-doctor-card"
                  title={t('dermatologist.title')}
                  body={ketoCourse.week4DoctorFact}
                />
              ) : null}
            </SectionCard>
          ) : null}

          {checkpoints
            .filter((cp) => cp.reached)
            .map((cp) => (
              <CautionCard
                key={cp.months}
                testID={`treatment-checkpoint-${cp.months}`}
                title={t('treatments.checkpointPrompt', { months: cp.months })}
                body={cp.labelFactQuote ?? undefined}
                actionLabel={t('photos.startSession')}
                onAction={() => router.push('/photos')}
              />
            ))}

          {spacingNotice ? (
            <CautionCard
              testID="minoxidil-spacing-notice"
              title={t('treatments.scheduleTitle')}
              body={t('treatments.minoxidilSpacingNotice')}
            />
          ) : null}

          {treatment.schedule.kind === 'every_n_days' ? (
            <SectionCard title={t('treatments.scheduleTitle')}>
              <Text testID="treatment-interval-summary">
                {t('treatments.intervalSummary', {
                  days: treatment.schedule.intervalDays,
                  date: intervalReminderDates(
                    treatment,
                    treatment.schedule.intervalDays,
                    treatmentLogs,
                    today
                  )[0],
                })}
              </Text>
            </SectionCard>
          ) : null}

          <SectionCard title={t('routine.stepsTitle')}>
            {(preset?.steps ?? []).map((step, i) => (
              <View key={step.label} style={{ gap: theme.spacing.s8 }}>
                <Text>
                  {i + 1}. {step.label}
                </Text>
                {step.timer_optional ? (
                  <PillButton
                    variant="secondary"
                    label={
                      dryingRemaining !== null
                        ? `${Math.floor(dryingRemaining / 60)}:${String(dryingRemaining % 60).padStart(2, '0')}`
                        : t('treatments.dryingTimer')
                    }
                    onPress={() => setDryingRemaining(300)}
                  />
                ) : null}
              </View>
            ))}

            <PillButton
              testID="treatment-mark-taken"
              leadingIcon={Check}
              label={`${t('treatments.markTaken')} (${todayLogs.length})`}
              onPress={handleLogTaken}
            />
          </SectionCard>

          {psaTip ? (
            <CautionCard
              testID="finasteride-psa-tip"
              title={t('treatments.psaTipTitle')}
              body={psaTip}
            />
          ) : null}

          <SectionCard>
            <ListRow
              testID="treatment-side-effect-shortcut"
              icon={FileText}
              title={t('treatments.sideEffectLog')}
              onPress={() =>
                router.push({
                  pathname: '/treatments/side-effects',
                  params: { treatmentId: treatment.id },
                })
              }
            />
            <PillButton
              testID="treatment-something-wrong"
              variant="secondary"
              leadingIcon={TriangleAlert}
              label={t('common.somethingFeelsWrong')}
              onPress={() => setShowStopSheet((v) => !v)}
            />
            <PillButton
              variant="secondary"
              label={
                treatment.paused
                  ? t('treatments.resumeReminders')
                  : t('treatments.pauseReminders')
              }
              onPress={() => setTreatmentPaused(treatment.id, !treatment.paused)}
            />
            <PillButton
              variant="secondary"
              label={t('treatments.stopTreatment')}
              onPress={() => {
                stopTreatment(treatment.id);
                goBackOr(router, '/treatments');
              }}
            />
          </SectionCard>

          {showStopSheet ? (
            <CautionCard
              testID="treatment-stop-sheet"
              title={t('treatments.stopAndSeeDoctorTitle')}
              actionLabel={t('treatments.sideEffectLog')}
              onAction={() =>
                router.push({
                  pathname: '/treatments/side-effects',
                  params: { treatmentId: treatment.id },
                })
              }>
              {stopItems.map((item) => (
                <Text key={item}>• {item}</Text>
              ))}
              <Text variant="caption" tone="caution">
                {t('dermatologist.prescriberTitle')}: {t('dermatologist.prescriberBody')}
              </Text>
            </CautionCard>
          ) : null}
        </View>
      ) : null}

      {tab === 'label' ? (
        <SectionCard testID="treatment-label-tab" title={t('treatments.tabs.label')}>
          {preset && preset.label_facts.length > 0 ? (
            <>
              {preset.label_facts.map((fact) => (
                <Text key={fact}>• {fact}</Text>
              ))}
              {(preset.sources ?? []).map((url) => (
                <ListRow
                  key={url}
                  icon={ExternalLink}
                  title={t('common.openSource')}
                  caption={url}
                  onPress={() => void WebBrowser.openBrowserAsync(url)}
                />
              ))}
            </>
          ) : (
            <Text tone="secondary">{preset?.note ?? content.treatment_presets.global_rules[0]}</Text>
          )}
        </SectionCard>
      ) : null}

      {tab === 'evidence' ? (
        <SectionCard testID="treatment-evidence-tab" title={t('treatments.tabs.evidence')}>
          {intervention ? (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s8 }}>
                <GradeBadge
                  grade={intervention.grade}
                  label={t('routine.gradeLabel', {
                    grade: intervention.grade,
                    meaning: content.meta.grade_scale[intervention.grade],
                  })}
                />
                {intervention.requires_clinician ? (
                  <Badge label={t('learn.talkToDoctorBanner')} />
                ) : null}
              </View>
              <Text variant="label" tone="secondary">
                {t('learn.whatStudiesFound')}
              </Text>
              <Text>{intervention.what_studies_found}</Text>
              <Text variant="label" tone="secondary">
                {t('learn.limitations')}
              </Text>
              <Text>{intervention.limitations}</Text>
              {intervention.sources.map((url) => (
                <ListRow
                  key={url}
                  icon={ExternalLink}
                  title={t('common.openSource')}
                  caption={url}
                  onPress={() => void WebBrowser.openBrowserAsync(url)}
                />
              ))}
            </>
          ) : (
            <Text tone="secondary">{t('common.none')}</Text>
          )}
        </SectionCard>
      ) : null}

      <NotMedicalAdviceFooter />
    </Screen>
  );
}
