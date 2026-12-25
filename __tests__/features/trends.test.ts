import { fireEvent, render, screen } from '@testing-library/react-native';
import { createElement } from 'react';

import '@/i18n';
import { initialAppSnapshot, useAppStore } from '@/data/appStore';
import { toLocalDate } from '@/db/helpers';
import type { IntakeSchedule } from '@/db/schema';
import { addDays } from '@/features/habits/streaks';
import { formatDay } from '@/ui/format';
import { TrendsCard } from '@/features/insights/TrendsCard';
import { buildTrends, type TrendsInput } from '@/features/insights/trendsLogic';

const TODAY = '2026-12-25';
const ago = (days: number) => addDays(TODAY, -days);
const noon = (localDate: string) => new Date(`${localDate}T12:00:00`).getTime();

const build = (overrides: Partial<TrendsInput>) =>
  buildTrends({
    today: TODAY,
    range: 30,
    metric: 'stress',
    morningCheckins: [],
    eveningCheckins: [],
    scalpCheckins: [],
    treatments: [],
    treatmentLogs: [],
    lifeEvents: [],
    ...overrides,
  });

const treatment = (id: string, start: string, extra: object = {}) => ({
  id,
  name: id,
  schedule: { kind: 'daily', times: ['08:00', '20:00'] } as IntakeSchedule,
  courseStartDate: start,
  createdAt: noon(start),
  paused: false,
  endedAt: null,
  ...extra,
});
const scalp = (localDate: string, sheddingVsUsual: 'less' | 'same' | 'more') => ({
  localDate,
  itch: 3,
  flaking: 3,
  oiliness: 0,
  tenderness: 0,
  sheddingVsUsual,
});

describe('buildTrends', () => {
  it('places entries on the scale, ignores older ones and keeps logging gaps open', () => {
    const result = build({
      eveningCheckins: [
        { localDate: ago(30), stress: 3 },
        { localDate: ago(29), stress: 1 },
        { localDate: ago(28), stress: 5 },
        { localDate: ago(0), stress: 3 },
      ],
    });
    expect(result.startDate).toBe(ago(29));
    expect(result.entryCount).toBe(3);
    expect(result.segments.map((s) => s.length)).toEqual([2, 1]);
    expect(result.segments[0]![0]).toEqual({ x: 0, y: 0 });
    expect(result.segments[0]![1]!.y).toBe(1);
    expect(result.segments[1]![0]).toEqual({ x: 1, y: 0.5 });
  });

  it('averages by week on longer ranges', () => {
    const result = build({
      range: 90,
      eveningCheckins: [
        { localDate: ago(0), stress: 1 },
        { localDate: ago(6), stress: 5 },
        { localDate: ago(7), stress: 5 },
      ],
    });
    expect(result.segments.flat().map((d) => d.y)).toEqual([1, 0.5]);
  });

  it('joins weekly scalp check-ins and scales shedding and scalp separately', () => {
    const scalpCheckins = [scalp(ago(14), 'more'), scalp(ago(7), 'same'), scalp(ago(0), 'less')];
    const shedding = build({ metric: 'shedding', scalpCheckins });
    expect(shedding.segments).toHaveLength(1);
    expect(shedding.segments[0]!.map((d) => d.y)).toEqual([1, 0.5, 0]);
    expect(build({ metric: 'scalp', scalpCheckins }).segments[0]![0]!.y).toBe(0.5);
  });

  it('shows treatments active in the window with their real dates', () => {
    const { spans } = build({
      treatments: [
        treatment('ongoing', ago(100)),
        treatment('stopped', ago(20), { endedAt: noon(ago(10)) }),
        treatment('long gone', ago(200), { endedAt: noon(ago(60)) }),
        treatment('future', addDays(TODAY, 3)),
      ],
    });
    expect(spans.map((s) => [s.id, s.startDate, s.endDate])).toEqual([
      ['ongoing', ago(100), null],
      ['stopped', ago(20), ago(10)],
    ]);
    expect([spans[0]!.x1, spans[0]!.x2]).toEqual([0, 1]);
  });

  it('counts only the days a treatment was active, and extra logs never exceed 100%', () => {
    const logs = (id: string, day: number, times: number) =>
      Array.from({ length: times }, () => ({ treatmentId: id, localDate: ago(day) }));
    const oneDayOld = build({
      metric: 'treatments',
      treatments: [treatment('a', ago(0))],
      treatmentLogs: logs('a', 0, 2),
    });
    expect(oneDayOld.segments.flat().map((d) => d.y)).toEqual([1]);

    const mixed = build({
      metric: 'treatments',
      treatments: [treatment('a', ago(0)), treatment('b', ago(0))],
      treatmentLogs: logs('a', 0, 4),
    });
    expect(mixed.segments.flat().map((d) => d.y)).toEqual([0.5]);

    const leftOut = build({
      metric: 'treatments',
      treatments: [
        treatment('paused', ago(20), { paused: true }),
        treatment('directed', ago(20), { schedule: { kind: 'as_directed' } }),
        treatment('monthly', ago(20), {
          schedule: { kind: 'every_n_days', intervalDays: 28, times: ['20:00'] },
        }),
      ],
    });
    expect(leftOut.segments).toEqual([]);
    expect(leftOut.spans).toHaveLength(3);
  });
});

describe('TrendsCard', () => {
  it('switches metric and always says a change is not proof of cause', async () => {
    useAppStore.setState(initialAppSnapshot());
    const store = useAppStore.getState();
    const today = toLocalDate(new Date());
    store.logEveningCheckin(4, [], today);
    store.addLifeEvent('illness', null, today);
    const { treatment: added } = store.addTreatment({
      presetId: 'generic_daily_tablet',
      name: 'My tablet',
      schedule: { kind: 'daily', times: ['09:00'] },
      gateConfirmed: true,
    });

    await render(createElement(TrendsCard, { today }));
    expect(screen.getByTestId('trends-empty')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('trends-metric-stress'));
    expect(screen.getByTestId('trends-chart')).toBeTruthy();
    expect(screen.getByText(/^Entries in this period: 1\./)).toBeTruthy();
    expect(screen.getByTestId(`trends-span-${added!.id}`)).toBeTruthy();
    expect(screen.getByText(`${formatDay(today, 'en')}: Illness`)).toBeTruthy();
    expect(screen.getByText(/does not mean the treatment caused it/)).toBeTruthy();
  });
});
