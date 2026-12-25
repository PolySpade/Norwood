import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { createElement, type ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import '@/i18n';
import ProgressScreen from '@/app/(tabs)/progress/index';
import TreatmentsIndexScreen from '@/app/treatments/index';
import { getContent } from '@/content';
import { initialAppSnapshot, useAppStore } from '@/data/appStore';
import { toLocalDate } from '@/db/helpers';
import {
  noopNotificationAdapter,
  setNotificationAdapter,
  type NotificationAdapter,
} from '@/features/habits/reminders';
import { buildMonthGrid, shiftMonth } from '@/features/insights/calendarLogic';
import { buildDoctorExport } from '@/features/insights/doctorExport';
import { MonthlyCalendarCard } from '@/features/insights/MonthlyCalendarCard';
import { shareDoctorExportPdf } from '@/features/insights/pdfShare';
import { buildVisitPrepChecklist } from '@/features/insights/visitPrep';
import { VisitPrepCard } from '@/features/insights/VisitPrepCard';
import {
  localPhotoStorageAdapter,
  setPhotoStorageAdapter,
} from '@/features/photos/photoLogic';
import { computeRefillStatus, REFILL_CADENCE_PRESETS } from '@/features/treatments/refillLogic';
import { palettes } from '@/ui/theme/tokens';
import { findDoseLikeNumbers } from '../../scripts/copy-lint/dose';

const mockPrintToFileAsync = jest.fn();
const mockIsAvailableAsync = jest.fn();
const mockShareAsync = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => ({}),
}));

jest.mock('expo-print', () => ({
  printToFileAsync: (...args: unknown[]) => mockPrintToFileAsync(...args),
}));

jest.mock('expo-sharing', () => ({
  isAvailableAsync: (...args: unknown[]) => mockIsAvailableAsync(...args),
  shareAsync: (...args: unknown[]) => mockShareAsync(...args),
}));

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function withSafeArea(element: ReactElement) {
  return createElement(SafeAreaProvider, { initialMetrics: METRICS }, element);
}

beforeEach(() => {
  useAppStore.setState(initialAppSnapshot());
  mockPrintToFileAsync.mockReset();
  mockIsAvailableAsync.mockReset();
  mockShareAsync.mockReset();
  setNotificationAdapter(noopNotificationAdapter);
  setPhotoStorageAdapter(localPhotoStorageAdapter);
});

afterEach(() => {
  setNotificationAdapter(noopNotificationAdapter);
  setPhotoStorageAdapter(localPhotoStorageAdapter);
});

describe('calendarLogic', () => {
  it('shifts months cleanly across year boundaries', () => {
    expect(shiftMonth(2026, 0, -1)).toEqual({ year: 2025, monthIndex0: 11 });
    expect(shiftMonth(2026, 11, 1)).toEqual({ year: 2027, monthIndex0: 0 });
    expect(shiftMonth(2026, 5, 14)).toEqual({ year: 2027, monthIndex0: 7 });
    expect(shiftMonth(2026, 2, -15)).toEqual({ year: 2024, monthIndex0: 11 });
  });

  it('builds a Sunday-aligned month grid with activity, event, and photo summaries', () => {
    // December 2026 starts on Tuesday (getDay() === 2), 31 days
    const grid = buildMonthGrid(2026, 11, {
      today: '2026-12-08',
      habitLogs: [
        { localDate: '2026-12-08', status: 'done' },
        { localDate: '2026-12-08', status: 'skipped' },
        { localDate: '2026-11-30', status: 'done' },
      ],
      treatmentLogs: [{ localDate: '2026-12-08' }, { localDate: '2026-12-10' }],
      routineRuns: [
        { localDate: '2026-12-08', status: 'completed' },
        { localDate: '2026-12-09', status: 'abandoned' },
      ],
      lifeEvents: [
        { localDate: '2026-12-08', type: 'illness', note: 'Mild fever' },
        { localDate: '2026-12-15', type: 'major_stressor', note: null },
      ],
      photoSessions: [{ localDate: '2026-12-08' }],
    });

    expect(grid.year).toBe(2026);
    expect(grid.monthIndex0).toBe(11);
    expect(grid.label).toBe('2026-12');
    expect(grid.leadingBlankCount).toBe(2);
    expect(grid.days).toHaveLength(31);

    const day8 = grid.days.find((d) => d.localDate === '2026-12-08')!;
    expect(day8).toEqual({
      localDate: '2026-12-08',
      dayOfMonth: 8,
      isToday: true,
      habitsDone: 1,
      treatmentsDone: 1,
      routinesDone: 1,
      hasActivity: true,
      eventsCount: 1,
      photosCount: 1,
      eventLabels: ['illness: Mild fever'],
    });

    const day9 = grid.days.find((d) => d.localDate === '2026-12-09')!;
    expect(day9.hasActivity).toBe(false);
    expect(day9.routinesDone).toBe(0);

    const day15 = grid.days.find((d) => d.localDate === '2026-12-15')!;
    expect(day15.eventsCount).toBe(1);
    expect(day15.eventLabels).toEqual(['major_stressor']);
  });

  it('handles leap-year February correctly', () => {
    const leapFeb = buildMonthGrid(2024, 1, {
      today: '2024-02-29',
      habitLogs: [],
      treatmentLogs: [],
      routineRuns: [],
      lifeEvents: [],
      photoSessions: [],
    });
    expect(leapFeb.days).toHaveLength(29);
    expect(leapFeb.days[28]?.isToday).toBe(true);
  });
});

describe('visitPrep checklist', () => {
  it('returns empty checklist when no clinical flags or logs are present', () => {
    expect(
      buildVisitPrepChecklist({
        treatments: [],
        supplements: [],
        scalpCheckins: [],
        screenerTriggers: [],
        sideEffects: [],
        photoSessions: [],
      })
    ).toEqual([]);
  });

  it('extracts exact guidance from evidence-database.json for finasteride PSA, biotin, scalp, screener, side effects, and photos', () => {
    const content = getContent();
    const expectedPsa = content.treatment_presets.presets
      .find((p) => p.id === 'finasteride')!
      .label_facts.find((f) => /PSA/i.test(f))!;
    const expectedBiotinTip = content.nutrition.supplements.find((s) => s.id === 'biotin')!.app_tip;
    const suddenReport = content.see_a_doctor_triggers.find((t) => t.id === 'sudden')!.user_reports;
    const scalpReport = content.see_a_doctor_triggers.find(
      (t) => t.id === 'scalp_symptoms'
    )!.user_reports;

    const items = buildVisitPrepChecklist(
      {
        treatments: [{ presetId: 'finasteride', paused: false, endedAt: null }],
        supplements: [{ name: 'Biotin' }],
        scalpCheckins: [
          {
            id: 's1',
            localDate: '2026-11-24',
            itch: 2,
            flaking: 0,
            oiliness: 1,
            tenderness: 0,
            sheddingVsUsual: 'same',
            sheddingOrBreakage: null,
          },
          {
            id: 's2',
            localDate: '2026-12-01',
            itch: 3,
            flaking: 1,
            oiliness: 1,
            tenderness: 0,
            sheddingVsUsual: 'same',
            sheddingOrBreakage: null,
          },
        ],
        screenerTriggers: ['sudden'],
        sideEffects: [
          { localDate: '2026-11-20', note: 'Mild dryness' },
          { localDate: '2026-12-03', note: 'Slight itch' },
        ],
        photoSessions: [{ localDate: '2026-12-01' }],
      },
      content
    );

    expect(items.map((i) => i.kind)).toEqual([
      'finasteride_psa',
      'biotin_lab',
      'persistent_scalp',
      'screener_triggers',
      'side_effects',
      'photo_sessions',
    ]);

    expect(items.find((i) => i.kind === 'finasteride_psa')?.evidenceText).toBe(expectedPsa);
    expect(items.find((i) => i.kind === 'biotin_lab')?.evidenceText).toBe(expectedBiotinTip);
    expect(items.find((i) => i.kind === 'persistent_scalp')?.reasons).toEqual([scalpReport]);
    expect(items.find((i) => i.kind === 'screener_triggers')?.reasons).toEqual([suddenReport]);
    expect(items.find((i) => i.kind === 'side_effects')).toMatchObject({
      count: 2,
      latestDate: '2026-12-03',
    });
    expect(items.find((i) => i.kind === 'photo_sessions')).toMatchObject({
      count: 1,
      latestDate: '2026-12-01',
    });

    // Zero numeric doses in any visit prep text
    const allTexts = items.flatMap((i) => [i.evidenceText ?? '', ...i.reasons]).join('\n');
    expect(findDoseLikeNumbers(allTexts).filter((m) => m.unit !== '%')).toEqual([]);
  });

  it('ignores paused or ended finasteride treatments', () => {
    const paused = buildVisitPrepChecklist({
      treatments: [{ presetId: 'finasteride', paused: true, endedAt: null }],
      supplements: [],
      scalpCheckins: [],
      screenerTriggers: [],
      sideEffects: [],
      photoSessions: [],
    });
    const ended = buildVisitPrepChecklist({
      treatments: [{ presetId: 'finasteride', paused: false, endedAt: 1700000000000 }],
      supplements: [],
      scalpCheckins: [],
      screenerTriggers: [],
      sideEffects: [],
      photoSessions: [],
    });
    expect(paused).toEqual([]);
    expect(ended).toEqual([]);
  });
});

describe('refillLogic', () => {
  it('exposes standard 30/60/90 cadence presets and computes due dates accurately', () => {
    expect(REFILL_CADENCE_PRESETS).toEqual([30, 60, 90]);

    const future = computeRefillStatus(
      { lastRestockedDate: '2026-11-15', cadenceDays: 30 },
      '2026-12-01'
    );
    expect(future).toEqual({
      nextDueDate: '2026-12-15',
      daysRemaining: 14,
      isDueOrOverdue: false,
    });

    const dueToday = computeRefillStatus(
      { lastRestockedDate: '2026-11-08', cadenceDays: 30 },
      '2026-12-08'
    );
    expect(dueToday).toEqual({
      nextDueDate: '2026-12-08',
      daysRemaining: 0,
      isDueOrOverdue: true,
    });

    const overdue = computeRefillStatus(
      { lastRestockedDate: '2026-10-01', cadenceDays: 60 },
      '2026-12-05'
    );
    expect(overdue).toEqual({
      nextDueDate: '2026-11-30',
      daysRemaining: -5,
      isDueOrOverdue: true,
    });
  });
});

describe('doctorExport HTML thumbnails and pdfShare', () => {
  it('renders optional thumbnails inside HTML while preserving plainText and hasBiotinLogged', () => {
    const baseInput = {
      generatedDate: '2026-12-08',
      hairProfile: { answers: { scalp: ['oily'] }, sex: 'male' as const },
      treatments: [],
      routineAdherence: [],
      supplements: [{ name: 'Biotin', schedule: { kind: 'daily' as const, times: ['09:00'] } }],
      sideEffects: [],
      lifeEvents: [],
      photoSessions: [
        {
          localDate: '2026-12-01',
          viewCount: 2,
          journalNote: 'Baseline',
        },
      ],
    };

    const withoutThumbs = buildDoctorExport(baseInput);
    const withThumbs = buildDoctorExport({
      ...baseInput,
      photoSessions: [
        {
          ...baseInput.photoSessions[0]!,
          thumbnails: [
            { viewId: 'hairline_front', dataUri: 'data:image/jpeg;base64,QUJD' },
            { viewId: 'crown_top', dataUri: 'data:image/png;base64,WFla' },
          ],
        },
      ],
    });

    expect(withThumbs.hasBiotinLogged).toBe(true);
    expect(withoutThumbs.hasBiotinLogged).toBe(true);
    expect(withThumbs.plainText).toBe(withoutThumbs.plainText);
    expect(withoutThumbs.html).not.toContain('<img');
    expect(withThumbs.html).toContain('<img src="data:image/jpeg;base64,QUJD" alt="hairline_front"');
    expect(withThumbs.html).toContain('<img src="data:image/png;base64,WFla" alt="crown_top"');
  });

  it('prints and shares PDF when Sharing is available', async () => {
    mockPrintToFileAsync.mockResolvedValueOnce({ uri: 'file:///tmp/doctor.pdf', numberOfPages: 1 });
    mockIsAvailableAsync.mockResolvedValueOnce(true);
    mockShareAsync.mockResolvedValueOnce(undefined);

    const res = await shareDoctorExportPdf('<html><body>Test</body></html>', 'Doctor export');

    expect(res).toEqual({ ok: true, uri: 'file:///tmp/doctor.pdf' });
    expect(mockPrintToFileAsync).toHaveBeenCalledWith({ html: '<html><body>Test</body></html>' });
    expect(mockShareAsync).toHaveBeenCalledWith('file:///tmp/doctor.pdf', {
      UTI: '.pdf',
      mimeType: 'application/pdf',
      dialogTitle: 'Doctor export',
    });
  });

  it('returns unavailable with uri when system sharing is unavailable', async () => {
    mockPrintToFileAsync.mockResolvedValueOnce({ uri: 'file:///tmp/doctor.pdf', numberOfPages: 1 });
    mockIsAvailableAsync.mockResolvedValueOnce(false);

    const res = await shareDoctorExportPdf('<html></html>', 'Doctor export');
    expect(res).toEqual({
      ok: false,
      reason: 'unavailable',
      uri: 'file:///tmp/doctor.pdf',
    });
    expect(mockShareAsync).not.toHaveBeenCalled();
  });

  it('returns error safely when Print or Sharing throws', async () => {
    mockPrintToFileAsync.mockRejectedValueOnce(new Error('print failed'));
    const res = await shareDoctorExportPdf('<html></html>', 'Doctor export');
    expect(res).toEqual({ ok: false, reason: 'error' });
  });
});

describe('MonthlyCalendarCard, VisitPrepCard, Treatments refills, and Progress PDF UI', () => {
  it('renders calm calendar card, shifts months, and inspects tapped day without red missed styling', async () => {
    useAppStore.getState().addLifeEvent('illness', 'Cold', '2026-12-04');
    useAppStore.getState().createPhotoSession(
      [{ viewId: 'crown_top', encryptedFilePath: 'app-private://p1.enc' }],
      null,
      '2026-12-04'
    );

    const view = await render(
      withSafeArea(createElement(MonthlyCalendarCard, { today: '2026-12-08' }))
    );
    expect(view.getByTestId('progress-calendar-card')).toBeTruthy();
    expect(view.getByTestId('calendar-month-label').props.children).toBe('December 2026');
    expect(view.getByTestId('calendar-dot-event-2026-12-04')).toBeTruthy();
    expect(view.getByTestId('calendar-dot-photo-2026-12-04')).toBeTruthy();

    await fireEvent.press(view.getByTestId('calendar-day-2026-12-04'));
    expect(view.getByText('Friday, December 4')).toBeTruthy();
    expect(view.getByText('Life events: 1')).toBeTruthy();
    expect(view.getByText('Photo sessions: 1')).toBeTruthy();
    const treeJson = JSON.stringify(view.toJSON());
    expect(treeJson).not.toContain(palettes.light.danger);
    expect(treeJson).not.toContain(palettes.dark.danger);

    await fireEvent.press(view.getByTestId('calendar-prev-month'));
    expect(view.getByTestId('calendar-month-label').props.children).toBe('November 2026');
  });

  it('renders VisitPrepCard items from store state', async () => {
    useAppStore.getState().setAgeConfirmed(true);
    useAppStore.getState().setHairProfile({ sex: 'male' });
    useAppStore.getState().addTreatment({
      presetId: 'finasteride',
      schedule: { kind: 'daily', times: ['09:00'] },
      gateConfirmed: true,
    });
    useAppStore.getState().addSupplement('Biotin', { kind: 'daily', times: ['09:00'] });

    await render(withSafeArea(createElement(VisitPrepCard)));
    expect(screen.getByTestId('progress-visit-prep-card')).toBeTruthy();
    expect(screen.getByTestId('visit-prep-finasteride_psa')).toBeTruthy();
    expect(screen.getByTestId('visit-prep-biotin_lab')).toBeTruthy();
  });

  it('manages supply/refill reminders on TreatmentsIndexScreen and schedules notifications', async () => {
    const scheduleRefillReminder = jest.fn(async () => {});
    const mockAdapter: NotificationAdapter = {
      ...noopNotificationAdapter,
      scheduleRefillReminder,
    };
    setNotificationAdapter(mockAdapter);

    await render(withSafeArea(createElement(TreatmentsIndexScreen)));

    await fireEvent.press(screen.getByTestId('refill-open-form'));
    await fireEvent.changeText(screen.getByTestId('refill-name-input'), 'Daily shampoo');
    await fireEvent.press(screen.getByTestId('refill-cadence-60'));
    await fireEvent.press(screen.getByTestId('refill-add-button'));

    const created = useAppStore.getState().refillReminders[0]!;
    expect(created.name).toBe('Daily shampoo');
    expect(created.cadenceDays).toBe(60);
    expect(scheduleRefillReminder).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByTestId(`refill-restock-${created.id}`));
    expect(screen.getByTestId('refill-restocked-notice')).toBeTruthy();
    expect(scheduleRefillReminder).toHaveBeenCalledTimes(2);

    await fireEvent.press(screen.getByTestId(`refill-delete-${created.id}`));
    expect(useAppStore.getState().refillReminders).toHaveLength(0);
  });

  it('collects decrypted photo thumbnails on ProgressScreen and shares PDF when paid + consented', async () => {
    const today = toLocalDate(new Date());
    const store = useAppStore.getState();
    store.setSubscriptionTier('paid');
    store.recordConsent('photo_storage', true);
    store.createPhotoSession(
      [{ viewId: 'crown_top', encryptedFilePath: 'app-private://enc-crown.bin' }],
      'Check-in',
      today
    );

    const readDecryptedPhotoDataUri = jest.fn(async () => 'data:image/jpeg;base64,TESTDATA');
    setPhotoStorageAdapter({
      ...localPhotoStorageAdapter,
      readDecryptedPhotoDataUri,
    });

    mockPrintToFileAsync.mockResolvedValueOnce({ uri: 'file:///tmp/visit.pdf', numberOfPages: 1 });
    mockIsAvailableAsync.mockResolvedValueOnce(true);
    mockShareAsync.mockResolvedValueOnce(undefined);

    await render(withSafeArea(createElement(ProgressScreen)));
    expect(screen.getByTestId('progress-calendar-card')).toBeTruthy();
    expect(screen.getByTestId('progress-visit-prep-card')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('doctor-export-share-pdf'));

    await waitFor(() => {
      expect(screen.getByTestId('doctor-export-pdf-status')).toBeTruthy();
    });

    expect(readDecryptedPhotoDataUri).toHaveBeenCalledWith('app-private://enc-crown.bin');
    expect(mockPrintToFileAsync).toHaveBeenCalledTimes(1);
    const printedHtml = (mockPrintToFileAsync.mock.calls[0]?.[0] as { html: string }).html;
    expect(printedHtml).toContain('data:image/jpeg;base64,TESTDATA');
    expect(screen.getByText('PDF summary prepared for sharing.')).toBeTruthy();
  });
});
