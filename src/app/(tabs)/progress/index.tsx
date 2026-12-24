import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';

import { useAppStore } from '@/data/appStore';
import { toLocalDate } from '@/db/helpers';
import { AssessmentStageSvg } from '@/features/assessment/HairlineDiagramSvg';
import {
  formatAssessmentStageLabel,
  formatPatternCode,
  readSavedAssessment,
} from '@/features/assessment/norwoodAssessment';
import { createEntitlements } from '@/features/entitlements/entitlements';
import { buildDoctorExport, type DoctorExportInput } from '@/features/insights/doctorExport';
import { buildMonthlyReview } from '@/features/insights/insightsLogic';
import { MonthlyCalendarCard } from '@/features/insights/MonthlyCalendarCard';
import { shareDoctorExportPdf } from '@/features/insights/pdfShare';
import { VisitPrepCard } from '@/features/insights/VisitPrepCard';
import { FirstWeekCard } from '@/features/missions/FirstWeekCard';
import { openMission } from '@/features/missions/missionNavigation';
import { useMissions } from '@/features/missions/useMissions';
import { getPhotoStorageAdapter } from '@/features/photos/photoLogic';
import {
  Badge,
  CautionCard,
  Chip,
  ListRow,
  NotMedicalAdviceFooter,
  PillButton,
  ProgressBar,
  Screen,
  SectionCard,
  Text,
} from '@/ui/components';
import { Camera, ClipboardCheck, Download, FileText, Lock, Pill, Share2 } from '@/ui/icons';
import { useTheme } from '@/ui/theme';

export default function ProgressScreen() {
  const router = useRouter();
  const missions = useMissions();
  const theme = useTheme();
  const { t } = useTranslation();
  const today = toLocalDate(new Date());

  const habits = useAppStore((s) => s.habits);
  const habitLogs = useAppStore((s) => s.habitLogs);
  const treatments = useAppStore((s) => s.treatments);
  const treatmentLogs = useAppStore((s) => s.treatmentLogs);
  const morningCheckins = useAppStore((s) => s.morningCheckins);
  const eveningCheckins = useAppStore((s) => s.eveningCheckins);
  const scalpCheckins = useAppStore((s) => s.scalpCheckins);
  const breathingSessions = useAppStore((s) => s.breathingSessions);
  const healthSummaries = useAppStore((s) => s.healthSummaries);
  const lifeEvents = useAppStore((s) => s.lifeEvents);
  const photoSessions = useAppStore((s) => s.photoSessions);
  const photos = useAppStore((s) => s.photos);
  const hairProfile = useAppStore((s) => s.hairProfile);
  const supplements = useAppStore((s) => s.supplements);
  const sideEffects = useAppStore((s) => s.sideEffects);
  const consents = useAppStore((s) => s.consents);
  const subscriptionTier = useAppStore((s) => s.subscriptionTier);
  const entitlements = useMemo(() => createEntitlements(subscriptionTier), [subscriptionTier]);
  const savedAssessment = useMemo(
    () => readSavedAssessment(hairProfile.answers),
    [hairProfile.answers]
  );

  const photoConsentGranted = useMemo(() => {
    const matching = consents.filter((c) => c.purpose === 'photo_storage');
    if (matching.length === 0) return false;
    const latest = matching[matching.length - 1]!;
    return latest.granted && latest.withdrawnAt === null;
  }, [consents]);

  const [exportPreview, setExportPreview] = useState<string | null>(null);
  const [includePhotos, setIncludePhotos] = useState(true);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfStatus, setPdfStatus] = useState<string | null>(null);

  const review = useMemo(
    () =>
      buildMonthlyReview({
        today,
        habits: habits.map((h) => ({
          id: h.id,
          name: h.name,
          scheduledDaysPerWeek: Math.max(1, h.daysOfWeek.length),
        })),
        habitLogs,
        treatments: treatments.map((tr) => ({
          id: tr.id,
          name: tr.name,
          scheduledDaysPerWeek:
            tr.schedule.kind === 'weekdays'
              ? Math.max(1, tr.schedule.days.length)
              : tr.schedule.kind === 'every_n_days'
                ? 7 / Math.max(1, tr.schedule.intervalDays)
                : 7,
          timesPerDay:
            tr.schedule.kind === 'as_directed' ? 1 : Math.max(1, tr.schedule.times.length),
        })),
        treatmentLogs,
        morningCheckins,
        eveningCheckins,
        scalpCheckins,
        breathingSessions,
        healthSummaries,
        lifeEvents,
        photoSessionCount: photoSessions.length,
      }),
    [
      today,
      habits,
      habitLogs,
      treatments,
      treatmentLogs,
      morningCheckins,
      eveningCheckins,
      scalpCheckins,
      breathingSessions,
      healthSummaries,
      lifeEvents,
      photoSessions.length,
    ]
  );

  // Simple 30-day SVG trend chart with life event markers
  const chartWidth = 280;
  const chartHeight = 90;
  const stressPoints = review.trends
    .map((pt, i) => {
      if (pt.stress === null) return null;
      const x = (i / Math.max(1, review.trends.length - 1)) * chartWidth;
      const y = chartHeight - ((pt.stress - 1) / 4) * (chartHeight - 16) - 8;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .filter((v): v is string => v !== null)
    .join(' ');

  const eventMarkerXs = review.trends
    .map((pt, i) =>
      pt.events.length > 0 ? (i / Math.max(1, review.trends.length - 1)) * chartWidth : null
    )
    .filter((v): v is number => v !== null);

  const canExportDoctor = entitlements.canUse('doctor_export');

  const buildExportInput = (
    thumbnailsBySession?: Map<string, { viewId: string; dataUri: string }[]>
  ): DoctorExportInput => {
    const treatmentNameById = new Map(treatments.map((tr) => [tr.id, tr.name]));
    const adherenceById = new Map(review.adherence.map((a) => [a.id, a.percent]));
    return {
      generatedDate: today,
      hairProfile: { answers: hairProfile.answers, sex: hairProfile.sex },
      treatments: treatments.map((tr) => ({
        id: tr.id,
        name: tr.name,
        variant: tr.variant,
        strength: tr.strength,
        schedule: tr.schedule,
        courseStartDate: tr.courseStartDate,
        paused: tr.paused,
        endedAt: tr.endedAt,
        adherencePercent: adherenceById.get(tr.id) ?? 0,
      })),
      routineAdherence: review.adherence.filter((a) => a.kind === 'habit'),
      supplements: supplements.map((s) => ({ name: s.name, schedule: s.schedule })),
      sideEffects: sideEffects.map((se) => ({
        localDate: se.localDate,
        note: se.note,
        treatmentName: se.treatmentId ? (treatmentNameById.get(se.treatmentId) ?? null) : null,
      })),
      lifeEvents: lifeEvents.map((ev) => ({
        localDate: ev.localDate,
        type: ev.type,
        note: ev.note,
      })),
      photoSessions: photoSessions.map((ps) => {
        const thumbs = thumbnailsBySession?.get(ps.id);
        return {
          localDate: ps.localDate,
          viewCount: photos.filter((p) => p.sessionId === ps.id).length,
          journalNote: ps.journalNote,
          ...(thumbs && thumbs.length > 0 ? { thumbnails: thumbs } : {}),
        };
      }),
    };
  };

  const handleGenerateDoctorExport = () => {
    const doc = buildDoctorExport(buildExportInput());
    setExportPreview(doc.plainText);
  };

  const handleSharePdf = async () => {
    setPdfBusy(true);
    setPdfStatus(null);
    try {
      const thumbnailsBySession = new Map<string, { viewId: string; dataUri: string }[]>();
      if (includePhotos && photoConsentGranted && photos.length > 0) {
        const adapter = getPhotoStorageAdapter();
        for (const ps of photoSessions) {
          const sessionPhotos = photos.filter((p) => p.sessionId === ps.id);
          const thumbs: { viewId: string; dataUri: string }[] = [];
          for (const photo of sessionPhotos) {
            try {
              const dataUri = await adapter.readDecryptedPhotoDataUri(photo.encryptedFilePath);
              if (dataUri) {
                thumbs.push({ viewId: photo.viewId, dataUri });
              }
            } catch {
              // Skip unreadable photo without blocking PDF export
            }
          }
          if (thumbs.length > 0) {
            thumbnailsBySession.set(ps.id, thumbs);
          }
        }
      }

      const doc = buildDoctorExport(buildExportInput(thumbnailsBySession));
      setExportPreview(doc.plainText);
      const res = await shareDoctorExportPdf(doc.html, t('progress.doctorExportTitle'));
      if (res.ok) {
        setPdfStatus(t('progress.pdf.exportedSuccess'));
      } else if (res.reason === 'unavailable' && res.uri) {
        setPdfStatus(t('progress.pdf.sharingUnavailable', { uri: res.uri }));
      } else {
        setPdfStatus(t('progress.pdf.exportError'));
      }
    } catch {
      setPdfStatus(t('progress.pdf.exportError'));
    } finally {
      setPdfBusy(false);
    }
  };

  return (
    <Screen testID="progress-screen">
      <Text variant="title">{t('progress.title')}</Text>

      {/* First-week guide, shown until the charts have something to say */}
      <FirstWeekCard
        summary={missions.summary}
        week={missions.week}
        onOpenMission={(mission) => openMission(router, mission)}
      />

      {/* Calm Monthly Adherence Calendar */}
      <MonthlyCalendarCard today={today} />

      {/* Hairline Pattern & Norwood Assessment */}
      <SectionCard testID="progress-assessment-card" title={t('assessment.title')}>
        {savedAssessment ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s12 }}>
            <AssessmentStageSvg assessment={savedAssessment} size={72} selected />
            <View style={{ flex: 1, gap: theme.spacing.s4 }}>
              <Text variant="bodyStrong">
                {t('assessment.cardSummaryWithScale', {
                  pattern: formatPatternCode(savedAssessment.pattern),
                  stageLabel: formatAssessmentStageLabel(savedAssessment),
                })}
              </Text>
              {savedAssessment.assessedAt ? (
                <Text variant="caption" tone="secondary">
                  {t('assessment.assessedOn', { date: savedAssessment.assessedAt })}
                </Text>
              ) : null}
            </View>
          </View>
        ) : (
          <Text tone="secondary">{t('assessment.subtitle')}</Text>
        )}
        <ListRow
          testID="progress-open-assessment"
          icon={ClipboardCheck}
          title={
            savedAssessment ? t('assessment.updateAssessment') : t('assessment.startAssessment')
          }
          caption={
            savedAssessment
              ? formatAssessmentStageLabel(savedAssessment)
              : t('assessment.notAssessedYet')
          }
          onPress={() => router.push('/assessment')}
        />
      </SectionCard>

      {/* Photo Progress entry */}
      <SectionCard testID="progress-photos-card" title={t('photos.title')}>
        <Text tone="secondary">{t('photos.subtitle')}</Text>
        <ListRow
          testID="progress-open-photos"
          icon={Camera}
          title={t('photos.startSession')}
          caption={`${photoSessions.length}`}
          onPress={() => router.push('/photos')}
        />
      </SectionCard>

      {/* Monthly adherence */}
      <SectionCard testID="progress-adherence-card" title={t('progress.adherenceTitle')}>
        <ListRow
          testID="progress-open-treatments"
          icon={Pill}
          title={t('treatments.openList')}
          onPress={() => router.push('/treatments')}
        />
        {review.adherence.length === 0 ? (
          <Text tone="secondary">{t('progress.adherenceEmpty')}</Text>
        ) : (
          <View style={{ gap: theme.spacing.s12 }}>
            {review.adherence.map((item) => (
              <View key={item.id} style={{ gap: theme.spacing.s4 }}>
                <Text variant="bodyStrong">
                  {item.name} ({item.percent}%)
                </Text>
                <ProgressBar
                  value={item.percent / 100}
                  accessibilityLabel={`${item.name} ${item.percent}%`}
                />
              </View>
            ))}
          </View>
        )}
      </SectionCard>

      {/* Trends with life event markers */}
      <SectionCard testID="progress-trends-card" title={t('progress.trendsTitle')}>
        <Text tone="secondary">{t('progress.trendsSubtitle')}</Text>
        <Svg width="100%" height={chartHeight} viewBox={`0 0 ${chartWidth} ${chartHeight}`}>
          <Line
            x1={0}
            y1={chartHeight - 8}
            x2={chartWidth}
            y2={chartHeight - 8}
            stroke={theme.colors.outline}
            strokeWidth={1}
          />
          {eventMarkerXs.map((x, idx) => (
            <Circle
              key={`${x}-${idx}`}
              cx={x}
              cy={10}
              r={4}
              fill={theme.colors.caution}
            />
          ))}
          {stressPoints ? (
            <Polyline
              points={stressPoints}
              fill="none"
              stroke={theme.colors.accentStroke}
              strokeWidth={2}
            />
          ) : null}
        </Svg>
        <Badge
          label={t('progress.eventsLogged', { count: eventMarkerXs.length })}
        />
      </SectionCard>

      {/* Personal observations (strictly >= 4 weeks + sample size) */}
      <SectionCard testID="progress-observations-card" title={t('progress.observationsTitle')}>
        <Text variant="caption" tone="secondary">
          {t('progress.observationsDisclaimer')}
        </Text>
        {!review.hasEnoughDataForObservations || review.observations.length === 0 ? (
          <Text tone="secondary">
            {t('progress.observationsNeedMore', { days: review.totalTrackedDays })}
          </Text>
        ) : (
          <View style={{ gap: theme.spacing.s8 }}>
            {review.observations.map((obs) => (
              <Text key={obs.id}>
                {obs.kind === 'breathing_vs_stress'
                  ? t('progress.observationBreathing', {
                      countA: obs.groupACount,
                      valA: obs.groupAValue,
                      valB: obs.groupBValue,
                      countB: obs.groupBCount,
                    })
                  : t('progress.observationSleep', {
                      countA: obs.groupACount,
                      valA: obs.groupAValue,
                      valB: obs.groupBValue,
                      countB: obs.groupBCount,
                    })}
              </Text>
            ))}
          </View>
        )}
      </SectionCard>

      {/* Visit preparation checklist */}
      <VisitPrepCard />

      {/* Doctor Export */}
      <SectionCard testID="progress-doctor-export" title={t('progress.doctorExportTitle')}>
        <Text tone="secondary">{t('progress.doctorExportSubtitle')}</Text>
        {canExportDoctor ? (
          <View style={{ gap: theme.spacing.s8 }}>
            <PillButton
              testID="doctor-export-generate"
              leadingIcon={Download}
              label={t('progress.generateExport')}
              onPress={handleGenerateDoctorExport}
            />
            {photoConsentGranted && photos.length > 0 ? (
              <Chip
                testID="doctor-export-include-photos"
                label={t('progress.pdf.includePhotos')}
                selected={includePhotos}
                onPress={() => setIncludePhotos((v) => !v)}
              />
            ) : null}
            <PillButton
              testID="doctor-export-share-pdf"
              variant="secondary"
              leadingIcon={Share2}
              label={t('progress.pdf.sharePdf')}
              busy={pdfBusy}
              onPress={() => void handleSharePdf()}
            />
            {pdfStatus ? (
              <Text testID="doctor-export-pdf-status" variant="caption" tone="secondary">
                {pdfStatus}
              </Text>
            ) : null}
          </View>
        ) : (
          <>
            <CautionCard
              title={t('progress.doctorExportTitle')}
              body={t('progress.paidFeatureLock')}
              actionLabel={t('screens.profile.title')}
              onAction={() => router.push('/profile')}
            />
            <PillButton
              leadingIcon={Lock}
              label={t('progress.generateExport')}
              disabled
            />
          </>
        )}
        {exportPreview ? (
          <SectionCard testID="doctor-export-preview" title={t('progress.exportReady')}>
            <ListRow icon={FileText} title={today} />
            <Text variant="caption">{exportPreview}</Text>
          </SectionCard>
        ) : null}
      </SectionCard>

      <NotMedicalAdviceFooter />
    </Screen>
  );
}
