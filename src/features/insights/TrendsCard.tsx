/** Trend chart with the treatment timeline on the same time axis. */
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Svg, { Circle, Line, Polyline, Rect } from 'react-native-svg';

import { useAppStore } from '@/data/appStore';
import { SectionCard, SegmentedTabs, Text } from '@/ui/components';
import { useFormat } from '@/ui/format';
import { useTheme } from '@/ui/theme';

import {
  buildTrends,
  TREND_METRICS,
  TREND_RANGES,
  type TrendMetric,
  type TrendRange,
} from './trendsLogic';

const WIDTH = 300;
const HEIGHT = 120;
const PAD = 8;
const BAR_HEIGHT = 10;
/** A treatment that started today still needs a visible bar. */
const MIN_BAR_WIDTH = 4;

const toX = (x: number) => PAD + x * (WIDTH - 2 * PAD);
const toY = (y: number) => HEIGHT - PAD - y * (HEIGHT - 2 * PAD);

export function TrendsCard({ today }: { today: string }) {
  const theme = useTheme();
  const { t } = useTranslation();
  const format = useFormat();
  const morningCheckins = useAppStore((s) => s.morningCheckins);
  const eveningCheckins = useAppStore((s) => s.eveningCheckins);
  const scalpCheckins = useAppStore((s) => s.scalpCheckins);
  const treatments = useAppStore((s) => s.treatments);
  const treatmentLogs = useAppStore((s) => s.treatmentLogs);
  const lifeEvents = useAppStore((s) => s.lifeEvents);
  const [metric, setMetric] = useState<TrendMetric>('shedding');
  const [range, setRange] = useState<TrendRange>(90);

  const trends = useMemo(
    () =>
      buildTrends({
        today,
        range,
        metric,
        morningCheckins,
        eveningCheckins,
        scalpCheckins,
        treatments,
        treatmentLogs,
        lifeEvents,
      }),
    [
      today,
      range,
      metric,
      morningCheckins,
      eveningCheckins,
      scalpCheckins,
      treatments,
      treatmentLogs,
      lifeEvents,
    ]
  );

  const metricLabel: Record<TrendMetric, string> = {
    shedding: t('progress.trends.shedding'),
    scalp: t('progress.trends.scalp'),
    stress: t('progress.trends.stress'),
    sleep: t('progress.trends.sleep'),
    treatments: t('progress.trends.treatments'),
  };
  const rangeLabel: Record<TrendRange, string> = {
    30: t('progress.trends.days30'),
    90: t('progress.trends.months3'),
    180: t('progress.trends.months6'),
    365: t('progress.trends.year'),
  };
  const axis: Record<TrendMetric, { high: string; low: string }> = {
    shedding: { high: t('calm.sheddingMore'), low: t('calm.sheddingLess') },
    scalp: { high: t('progress.trends.scalpHigh'), low: t('progress.trends.scalpLow') },
    stress: { high: t('progress.trends.stressHigh'), low: t('progress.trends.stressLow') },
    sleep: { high: t('progress.trends.sleepHigh'), low: t('progress.trends.sleepLow') },
    treatments: { high: '100%', low: '0%' },
  };
  const eventLabel = {
    illness: t('calm.eventTypes.illness'),
    major_stressor: t('calm.eventTypes.major_stressor'),
    diet_change: t('calm.eventTypes.diet_change'),
    new_medicine: t('calm.eventTypes.new_medicine'),
  };
  const countText = t('progress.trends.entries', { count: trends.entryCount });

  return (
    <SectionCard testID="progress-trends-card" title={t('progress.trendsTitle')}>
      <Text tone="secondary">{t('progress.trends.subtitle')}</Text>

      <SegmentedTabs
        testID="trends-metric"
        value={metric}
        onChange={setMetric}
        items={TREND_METRICS.map((id) => ({ key: id, label: metricLabel[id] }))}
      />
      <SegmentedTabs
        testID="trends-range"
        value={String(range)}
        onChange={(key) => setRange(Number(key) as TrendRange)}
        items={TREND_RANGES.map((id) => ({ key: String(id), label: rangeLabel[id] }))}
      />

      {trends.segments.length === 0 ? (
        <Text testID="trends-empty" tone="secondary">
          {metric === 'treatments'
            ? t('progress.trends.emptyTreatments')
            : t('progress.trends.emptyCheckins')}
        </Text>
      ) : (
        <View style={{ gap: theme.spacing.s4 }}>
          <Text variant="caption" tone="secondary">
            {axis[metric].high}
          </Text>
          <View
            accessible
            accessibilityRole="image"
            accessibilityLabel={`${metricLabel[metric]}, ${rangeLabel[range]}. ${countText}`}>
            <Svg
              testID="trends-chart"
              width="100%"
              height={HEIGHT}
              viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
              preserveAspectRatio="none">
              {[0, 0.5, 1].map((y) => (
                <Line
                  key={y}
                  x1={PAD}
                  x2={WIDTH - PAD}
                  y1={toY(y)}
                  y2={toY(y)}
                  stroke={theme.colors.outline}
                  strokeOpacity={0.35}
                  strokeWidth={1}
                />
              ))}
              {trends.events.map((event) => (
                <Line
                  key={event.id}
                  x1={toX(event.x)}
                  x2={toX(event.x)}
                  y1={0}
                  y2={HEIGHT}
                  stroke={theme.colors.caution}
                  strokeDasharray="4 4"
                  strokeWidth={1.5}
                />
              ))}
              {trends.segments.map((segment, i) => (
                <Polyline
                  key={i}
                  points={segment.map((dot) => `${toX(dot.x)},${toY(dot.y)}`).join(' ')}
                  fill="none"
                  stroke={theme.colors.accentStroke}
                  strokeWidth={2}
                />
              ))}
              {trends.segments.flat().map((dot, i) => (
                <Circle
                  key={i}
                  cx={toX(dot.x)}
                  cy={toY(dot.y)}
                  r={3}
                  fill={theme.colors.accentStroke}
                />
              ))}
            </Svg>
          </View>
          <Text variant="caption" tone="secondary">
            {axis[metric].low}
          </Text>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text variant="caption" tone="secondary">
              {format.day(trends.startDate)}
            </Text>
            <Text variant="caption" tone="secondary">
              {t('progress.trends.today')}
            </Text>
          </View>
          <Text testID="trends-count" variant="caption" tone="secondary">
            {range === 30 || metric === 'treatments'
              ? countText
              : `${countText} ${t('progress.trends.weeklyAverage')}`}
          </Text>
          {metric === 'treatments' ? (
            <Text variant="caption" tone="secondary">
              {t('progress.trends.treatmentsHint')}
            </Text>
          ) : null}
        </View>
      )}

      {trends.spans.length > 0 ? (
        <View testID="trends-timeline" style={{ gap: theme.spacing.s8 }}>
          <Text variant="label" tone="secondary">
            {t('progress.trends.timelineTitle')}
          </Text>
          {trends.spans.map((span) => {
            const dates = span.endDate
              ? t('progress.trends.spanEnded', {
                  start: format.day(span.startDate),
                  end: format.day(span.endDate),
                })
              : t('progress.trends.spanOngoing', { start: format.day(span.startDate) });
            const left = Math.min(toX(span.x1), WIDTH - PAD - MIN_BAR_WIDTH);
            return (
              <View
                key={span.id}
                testID={`trends-span-${span.id}`}
                accessible
                accessibilityLabel={`${span.name}. ${dates}`}
                style={{ gap: theme.spacing.s4 }}>
                <View style={{ flexDirection: 'row', gap: theme.spacing.s8 }}>
                  <Text variant="label" style={{ flex: 1 }}>
                    {span.name}
                  </Text>
                  <Text variant="caption" tone="secondary">
                    {dates}
                  </Text>
                </View>
                <Svg
                  width="100%"
                  height={BAR_HEIGHT}
                  viewBox={`0 0 ${WIDTH} ${BAR_HEIGHT}`}
                  preserveAspectRatio="none">
                  <Rect
                    x={left}
                    y={0}
                    width={Math.max(MIN_BAR_WIDTH, toX(span.x2) - left)}
                    height={BAR_HEIGHT}
                    rx={3}
                    fill={span.endDate ? theme.colors.outline : theme.colors.accentStroke}
                  />
                </Svg>
              </View>
            );
          })}
        </View>
      ) : null}

      {trends.events.length > 0 ? (
        <View testID="trends-events" style={{ gap: theme.spacing.s4 }}>
          <Text variant="label" tone="secondary">
            {t('progress.trends.eventsTitle')}
          </Text>
          {trends.events.map((event) => (
            <Text key={event.id} variant="caption" tone="caution">
              {format.day(event.localDate)}: {eventLabel[event.type]}
            </Text>
          ))}
        </View>
      ) : null}

      <Text variant="caption" tone="secondary">
        {t('progress.trends.notCause')}
      </Text>
    </SectionCard>
  );
}
