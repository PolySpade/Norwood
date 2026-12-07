import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';

import { useAppStore } from '@/data/appStore';
import { toLocalDate } from '@/db/helpers';
import { createEntitlements } from '@/features/entitlements/entitlements';
import { buildDoctorExport } from '@/features/insights/doctorExport';
import { buildMonthlyReview } from '@/features/insights/insightsLogic';
import {
  Badge,
  CautionCard,
  ListRow,
  NotMedicalAdviceFooter,
  PillButton,
  ProgressBar,
  Screen,
  SectionCard,
  Text,
} from '@/ui/components';
import { Camera, Download, FileText, Lock } from '@/ui/icons';
import { useTheme } from '@/ui/theme';

export default function ProgressScreen() {
  const router = useRouter();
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
  const subscriptionTier = useAppStore((s) => s.subscriptionTier);
  const entitlements = useMemo(() => createEntitlements(subscriptionTier), [subscriptionTier]);

  const [exportPreview, setExportPreview] = useState<string | null>(null);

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
                ? Math.max(1, Math.round(7 / Math.max(1, tr.schedule.intervalDays)))
                : 7,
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

  const handleGenerateDoctorExport = () => {
    const treatmentNameById = new Map(treatments.map((tr) => [tr.id, tr.name]));
    const adherenceById = new Map(review.adherence.map((a) => [a.id, a.percent]));
    const doc = buildDoctorExport({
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
      photoSessions: photoSessions.map((ps) => ({
        localDate: ps.localDate,
        viewCount: photos.filter((p) => p.sessionId === ps.id).length,
        journalNote: ps.journalNote,
      })),
    });
    setExportPreview(doc.plainText);
  };

  return (
    <Screen testID="progress-screen">
      <Text variant="title">{t('progress.title')}</Text>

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

      {/* Doctor Export */}
      <SectionCard testID="progress-doctor-export" title={t('progress.doctorExportTitle')}>
        <Text tone="secondary">{t('progress.doctorExportSubtitle')}</Text>
        {canExportDoctor ? (
          <PillButton
            testID="doctor-export-generate"
            leadingIcon={Download}
            label={t('progress.generateExport')}
            onPress={handleGenerateDoctorExport}
          />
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
