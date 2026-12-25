/**
 * Local-first reactive application store (Zustand).
 *
 * Holds the user's on-device wellness data in-memory with a clean shape
 * matching `src/db/schema.ts`, completely resettable for tests and privacy
 * deletion (Philippine DPA RA 10173).
 *
 * No dose field exists on any treatment or supplement record.
 */
import { create } from 'zustand';

import { getContent } from '@/content';
import { newId, now, toLocalDate } from '@/db/helpers';
import { habitsToMarkDone, type HabitLink } from '@/features/habits/linkedHabits';
import type {
  DayOfWeek,
  HairProfileAnswers,
  HealthProvider,
  IntakeSchedule,
  LifeEventType,
  PatchCheckResult,
  Sex,
  SheddingOrBreakage,
  SheddingVsUsual,
} from '@/db/schema';
import {
  createCustomRoutineRecord,
  resolvePatchTestOutcome,
  type CustomRoutine,
  type CustomRoutineStep,
  type PatchTestRecord,
} from '@/features/careRoutines/careLogic';
import {
  createEntitlements,
  type Entitlements,
  type SubscriptionTier,
} from '@/features/entitlements/entitlements';
import {
  DEFAULT_WASH_DAY_SEQUENCE,
  moveWashDaySlot,
  type WashDaySlotId,
} from '@/features/habits/catalog';
import {
  DEFAULT_NOTIFICATION_SETTINGS,
  type NotificationSettings,
} from '@/features/habits/reminders';
import type { DailyHealthSummaryInput } from '@/features/health/providers';
import type { PhotoRecord, PhotoSessionRecord } from '@/features/photos/photoLogic';
import {
  readableTreatmentName,
  validateTreatmentCreation,
  type ValidationResult,
} from '@/features/treatments/treatmentLogic';
import type { ScalpCheckinRecord } from '@/features/calm/calmLogic';

export type GoalId = 'hair' | 'scalp' | 'stress' | 'sleep';
export type LanguagePreference = 'system' | 'en' | 'fil';

export interface RefillReminderItem {
  id: string;
  name: string;
  cadenceDays: number;
  lastRestockedDate: string;
  treatmentId: string | null;
  reminderEnabled: boolean;
  createdAt: number;
}

export type ConsentPurpose =
  | 'local_health_data'
  | 'photo_storage'
  | 'wearable_sync'
  | 'analytics';

export interface ConsentEntry {
  id: string;
  purpose: ConsentPurpose;
  granted: boolean;
  policyVersion: string;
  recordedAt: number;
  withdrawnAt: number | null;
}

export interface HabitItem {
  id: string;
  sourceKind: 'database' | 'user';
  sourceCollection: string | null;
  sourceId: string | null;
  name: string;
  daysOfWeek: DayOfWeek[];
  timeOfDay: string | null;
  reminderEnabled: boolean;
  timerSeconds: number | null;
  archived: boolean;
  sortOrder: number;
  createdAt: number;
}

export interface HabitLogEntry {
  id: string;
  habitId: string;
  localDate: string;
  status: 'done' | 'skipped';
  /** Neutral counter value for count habits (e.g. sugary drinks). */
  count: number;
  loggedAt: number;
}

export interface RoutineRunEntry {
  id: string;
  routineKind: 'massage' | 'care' | 'custom';
  routineId: string;
  localDate: string;
  status: 'in_progress' | 'completed' | 'abandoned' | 'skipped';
  regionId: string | null;
  durationSeconds: number;
  startedAt: number;
  completedAt: number | null;
  stressBefore: number | null;
  stressAfter: number | null;
}

export interface TreatmentItem {
  id: string;
  presetId: string;
  name: string;
  variant: string | null;
  strength: '1_otc' | '2_rx' | null;
  schedule: IntakeSchedule;
  reminderEnabled: boolean;
  gateConfirmedAt: number | null;
  courseStartDate: string | null;
  paused: boolean;
  endedAt: number | null;
  week4FlakingImproved: boolean | null;
  createdAt: number;
}

export interface TreatmentLogEntry {
  id: string;
  treatmentId: string;
  takenAt: number;
  localDate: string;
}

export interface SideEffectEntry {
  id: string;
  note: string;
  localDate: string;
  treatmentId: string | null;
  createdAt: number;
}

export interface SupplementEntry {
  id: string;
  name: string;
  schedule: IntakeSchedule;
  createdAt: number;
}

export interface MorningCheckinEntry {
  id: string;
  localDate: string;
  sleepQuality: number;
  wearableSleepMinutes: number | null;
  createdAt: number;
}

export interface EveningCheckinEntry {
  id: string;
  localDate: string;
  stress: number;
  tags: string[];
  createdAt: number;
}

export interface LifeEventEntry {
  id: string;
  type: LifeEventType;
  localDate: string;
  note: string | null;
  createdAt: number;
}

export interface BreathingSessionEntry {
  id: string;
  localDate: string;
  inhaleSeconds: number;
  holdSeconds: number;
  exhaleSeconds: number;
  plannedDurationSeconds: number;
  durationSeconds: number;
  startedAt: number;
  completedAt: number | null;
  stressBefore: number | null;
  stressAfter: number | null;
}

export interface HairProfileState {
  answers: HairProfileAnswers;
  quickPickId: string | null;
  sex: Sex | null;
  completedAt: number | null;
}

export interface OnboardingState {
  completed: boolean;
  isAdult: boolean;
  notMedicalDeviceAck: boolean;
  goals: GoalId[];
  screenerTriggers: string[];
  selectedTreatmentPresets: string[];
  selectedTemplateId: string | null;
  firstMassageAck: boolean;
}

export interface AppDataSnapshot {
  onboarding: OnboardingState;
  hairProfile: HairProfileState;
  consents: ConsentEntry[];
  habits: HabitItem[];
  habitLogs: HabitLogEntry[];
  washDayEnabled: boolean;
  washDayOrder: WashDaySlotId[];
  routineRuns: RoutineRunEntry[];
  customRoutines: CustomRoutine[];
  treatments: TreatmentItem[];
  treatmentLogs: TreatmentLogEntry[];
  sideEffects: SideEffectEntry[];
  patchTests: PatchTestRecord[];
  supplements: SupplementEntry[];
  morningCheckins: MorningCheckinEntry[];
  eveningCheckins: EveningCheckinEntry[];
  scalpCheckins: ScalpCheckinRecord[];
  lifeEvents: LifeEventEntry[];
  photoSessions: PhotoSessionRecord[];
  photos: PhotoRecord[];
  breathingSessions: BreathingSessionEntry[];
  healthSummaries: DailyHealthSummaryInput[];
  connectedHealthProvider: HealthProvider | null;
  notificationSettings: NotificationSettings;
  subscriptionTier: SubscriptionTier;
  refillReminders: RefillReminderItem[];
  biometricLockEnabled: boolean;
  language: LanguagePreference;
}

export interface AppStore extends AppDataSnapshot {
  entitlements(): Entitlements;
  // Onboarding & hair profile
  setAgeConfirmed(isAdult: boolean): void;
  setNotMedicalDeviceAck(ack: boolean): void;
  recordConsent(purpose: ConsentPurpose, granted: boolean, policyVersion?: string): void;
  withdrawConsent(purpose: ConsentPurpose): void;
  getConsentStatus(purpose: ConsentPurpose): boolean;
  setGoals(goals: GoalId[]): void;
  setHairProfile(patch: Partial<HairProfileState>): void;
  setScreenerTriggers(triggers: string[]): void;
  setSelectedTreatmentPresets(presetIds: string[]): void;
  applyRoutineTemplate(templateId: string): void;
  completeOnboarding(): void;
  acknowledgeFirstMassage(): void;

  // Habits & wash day
  addHabit(input: {
    sourceKind: 'database' | 'user';
    sourceCollection?: string | null;
    sourceId?: string | null;
    name: string;
    daysOfWeek?: DayOfWeek[];
    timeOfDay?: string | null;
    reminderEnabled?: boolean;
    timerSeconds?: number | null;
  }): HabitItem;
  removeHabit(id: string): void;
  /** Changes when a habit is due. Its history stays. */
  setHabitTime(id: string, timeOfDay: string): void;
  /** Takes a habit off the plan, or puts it back. Its history stays either way. */
  setHabitArchived(id: string, archived: boolean): void;
  toggleHabitDone(habitId: string, localDate?: string): void;
  incrementHabitCount(habitId: string, delta: number, localDate?: string): void;
  setWashDayEnabled(enabled: boolean): void;
  reorderWashDaySlot(index: number, direction: 'up' | 'down'): void;
  updateNotificationSettings(patch: Partial<NotificationSettings>): void;

  // Routines & patch tests
  logRoutineRun(input: Omit<RoutineRunEntry, 'id'>): RoutineRunEntry;
  addCustomRoutine(name: string, steps: readonly CustomRoutineStep[]): CustomRoutine;
  deleteCustomRoutine(id: string): void;
  startPatchTest(routineId: string, startedAt?: number): PatchTestRecord;
  recordPatchTestCheck(
    testId: string,
    checkpoint: '24h' | '48h',
    result: PatchCheckResult,
    at?: number
  ): void;

  // Treatments & side effects
  addTreatment(input: {
    presetId: string;
    name?: string | null;
    variant?: string | null;
    strength?: '1_otc' | '2_rx' | null;
    schedule: IntakeSchedule;
    reminderEnabled?: boolean;
    gateConfirmed: boolean;
    courseStartDate?: string | null;
  }): { result: ValidationResult; treatment?: TreatmentItem };
  logTreatmentTaken(treatmentId: string, takenAt?: number, localDate?: string): TreatmentLogEntry;
  /** Takes back a log made by mistake. */
  removeTreatmentLog(logId: string): void;
  /** Changes the times of day of a scheduled treatment, not how often it is due. */
  setTreatmentTimes(treatmentId: string, times: string[]): void;
  setTreatmentPaused(treatmentId: string, paused: boolean): void;
  setKetoconazoleWeek4Result(treatmentId: string, improved: boolean): void;
  stopTreatment(treatmentId: string): void;
  addSideEffect(input: { note: string; localDate?: string; treatmentId?: string | null }): SideEffectEntry;

  // Supply & refill reminders (name & cadence days only — no dose or brands!)
  addRefillReminder(input: {
    name: string;
    cadenceDays: number;
    lastRestockedDate?: string;
    treatmentId?: string | null;
    reminderEnabled?: boolean;
  }): RefillReminderItem;
  markRefillRestocked(id: string, localDate?: string): void;
  removeRefillReminder(id: string): void;

  // Supplements (name & schedule only — no dose!)
  addSupplement(name: string, schedule: IntakeSchedule): SupplementEntry;
  removeSupplement(id: string): void;

  // Check-ins, life events & breathing
  logMorningCheckin(sleepQuality: number, localDate?: string): MorningCheckinEntry;
  logEveningCheckin(stress: number, tags: string[], localDate?: string): EveningCheckinEntry;
  logScalpCheckin(input: {
    itch: number;
    flaking: number;
    oiliness: number;
    tenderness: number;
    sheddingVsUsual: SheddingVsUsual;
    sheddingOrBreakage: SheddingOrBreakage | null;
    localDate?: string;
  }): ScalpCheckinRecord;
  addLifeEvent(type: LifeEventType, note: string | null, localDate?: string): LifeEventEntry;
  logBreathingSession(input: Omit<BreathingSessionEntry, 'id'>): BreathingSessionEntry;
  /** Adds the rating given after a session has already been saved. */
  setBreathingStressAfter(sessionId: string, stressAfter: number): void;

  // Photos
  createPhotoSession(
    views: readonly { viewId: string; encryptedFilePath: string }[],
    journalNote: string | null,
    localDate?: string
  ): PhotoSessionRecord;
  updatePhotoSessionNote(sessionId: string, note: string | null): void;
  deletePhotoSession(sessionId: string): void;

  // Health wearable
  setConnectedHealthProvider(provider: HealthProvider | null): void;
  upsertHealthSummaries(summaries: readonly DailyHealthSummaryInput[]): void;
  disconnectAndDeleteHealthData(): void;

  // Entitlements, security, localization & privacy controls
  setSubscriptionTier(tier: SubscriptionTier): void;
  setBiometricLockEnabled(enabled: boolean): void;
  setLanguage(language: LanguagePreference): void;
  exportSnapshot(): AppDataSnapshot;
  restoreSnapshot(snapshot: Partial<AppDataSnapshot>): void;
  exportAllDataJson(): string;
  deleteAllUserData(): void;
}

const DEFAULT_POLICY_VERSION = '1.0.0';
const ALL_WEEKDAYS: DayOfWeek[] = [0, 1, 2, 3, 4, 5, 6];

export function initialAppSnapshot(): AppDataSnapshot {
  return {
    onboarding: {
      completed: false,
      isAdult: false,
      notMedicalDeviceAck: false,
      goals: [],
      screenerTriggers: [],
      selectedTreatmentPresets: [],
      selectedTemplateId: null,
      firstMassageAck: false,
    },
    hairProfile: {
      answers: {},
      quickPickId: null,
      sex: null,
      completedAt: null,
    },
    consents: [],
    habits: [],
    habitLogs: [],
    washDayEnabled: false,
    washDayOrder: [...DEFAULT_WASH_DAY_SEQUENCE],
    routineRuns: [],
    customRoutines: [],
    treatments: [],
    treatmentLogs: [],
    sideEffects: [],
    patchTests: [],
    supplements: [],
    morningCheckins: [],
    eveningCheckins: [],
    scalpCheckins: [],
    lifeEvents: [],
    photoSessions: [],
    photos: [],
    breathingSessions: [],
    healthSummaries: [],
    connectedHealthProvider: null,
    notificationSettings: { ...DEFAULT_NOTIFICATION_SETTINGS },
    subscriptionTier: 'free',
    refillReminders: [],
    biometricLockEnabled: false,
    language: 'system',
  };
}

function templateWhenToSchedule(when: string): { daysOfWeek: DayOfWeek[]; timeOfDay: string | null } {
  switch (when) {
    case 'morning':
      return { daysOfWeek: [...ALL_WEEKDAYS], timeOfDay: '08:00' };
    case 'midday':
      return { daysOfWeek: [...ALL_WEEKDAYS], timeOfDay: '13:00' };
    case 'evening':
      return { daysOfWeek: [...ALL_WEEKDAYS], timeOfDay: '20:30' };
    case 'before_bed':
      return { daysOfWeek: [...ALL_WEEKDAYS], timeOfDay: '21:30' };
    case 'twice_weekly_evening':
      return { daysOfWeek: [2, 5], timeOfDay: '20:30' };
    case 'weekly':
      return { daysOfWeek: [0], timeOfDay: '10:00' };
    case 'monthly':
      return { daysOfWeek: [0], timeOfDay: '10:00' };
    default:
      return { daysOfWeek: [...ALL_WEEKDAYS], timeOfDay: '09:00' };
  }
}

/** Habit logs with a done entry added for every habit linked to what was just logged. */
function withLinkedHabitsDone(
  state: Pick<AppDataSnapshot, 'habits' | 'habitLogs'>,
  link: HabitLink,
  localDate: string
): HabitLogEntry[] {
  const ids = habitsToMarkDone(state.habits, state.habitLogs, link, localDate);
  if (ids.length === 0) return state.habitLogs;
  return [
    ...state.habitLogs,
    ...ids.map(
      (habitId): HabitLogEntry => ({
        id: newId(),
        habitId,
        localDate,
        status: 'done',
        count: 1,
        loggedAt: now(),
      })
    ),
  ];
}

export const useAppStore = create<AppStore>((set, get) => ({
  ...initialAppSnapshot(),

  entitlements() {
    return createEntitlements(get().subscriptionTier);
  },

  setAgeConfirmed(isAdult) {
    set((s) => ({ onboarding: { ...s.onboarding, isAdult } }));
  },

  setNotMedicalDeviceAck(ack) {
    set((s) => ({ onboarding: { ...s.onboarding, notMedicalDeviceAck: ack } }));
  },

  recordConsent(purpose, granted, policyVersion = DEFAULT_POLICY_VERSION) {
    const entry: ConsentEntry = {
      id: newId(),
      purpose,
      granted,
      policyVersion,
      recordedAt: now(),
      withdrawnAt: null,
    };
    set((s) => ({ consents: [...s.consents, entry] }));
  },

  withdrawConsent(purpose) {
    const ts = now();
    set((s) => {
      const updated = s.consents.map((c) =>
        c.purpose === purpose && c.granted && c.withdrawnAt === null
          ? { ...c, withdrawnAt: ts }
          : c
      );
      updated.push({
        id: newId(),
        purpose,
        granted: false,
        policyVersion: DEFAULT_POLICY_VERSION,
        recordedAt: ts,
        withdrawnAt: ts,
      });
      return { consents: updated };
    });
  },

  getConsentStatus(purpose) {
    const matching = get().consents.filter((c) => c.purpose === purpose);
    if (matching.length === 0) return false;
    const latest = matching[matching.length - 1]!;
    return latest.granted && latest.withdrawnAt === null;
  },

  setGoals(goals) {
    set((s) => ({ onboarding: { ...s.onboarding, goals: [...goals] } }));
  },

  setHairProfile(patch) {
    set((s) => ({
      hairProfile: {
        ...s.hairProfile,
        ...patch,
        answers: patch.answers ? { ...patch.answers } : s.hairProfile.answers,
      },
    }));
  },

  setScreenerTriggers(triggers) {
    set((s) => ({ onboarding: { ...s.onboarding, screenerTriggers: [...triggers] } }));
  },

  setSelectedTreatmentPresets(presetIds) {
    set((s) => ({
      onboarding: { ...s.onboarding, selectedTreatmentPresets: [...presetIds] },
    }));
  },

  applyRoutineTemplate(templateId) {
    const doc = getContent();
    const template = doc.routine_templates.find((t) => t.id === templateId);
    if (!template) return;

    const createdHabits: HabitItem[] = template.items.map((item, idx) => {
      const schedule = templateWhenToSchedule(item.when);
      const massageName = item.massage_routine
        ? doc.massage.routines.find((r) => r.id === item.massage_routine)?.name
        : undefined;
      const toolName = doc.stress_and_recovery_tools.find((t) => t.id === item.habit)?.name;
      const sysName = doc.system_habits.find((h) => h.id === item.habit)?.name;
      const intName = doc.interventions.find((i) => i.id === item.habit)?.name;

      return {
        id: newId(),
        sourceKind: 'database',
        sourceCollection: item.massage_routine ? 'massage' : 'routine_templates',
        sourceId: item.massage_routine ?? item.habit,
        name: massageName ?? toolName ?? sysName ?? intName ?? item.habit,
        daysOfWeek: schedule.daysOfWeek,
        timeOfDay: schedule.timeOfDay,
        reminderEnabled: true,
        timerSeconds: item.minutes ? item.minutes * 60 : null,
        archived: false,
        sortOrder: idx,
        createdAt: now(),
      };
    });

    set((s) => ({
      onboarding: { ...s.onboarding, selectedTemplateId: templateId },
      habits: createdHabits,
    }));
  },

  completeOnboarding() {
    set((s) => ({
      onboarding: { ...s.onboarding, completed: true },
      hairProfile: { ...s.hairProfile, completedAt: s.hairProfile.completedAt ?? now() },
    }));
  },

  acknowledgeFirstMassage() {
    set((s) => ({ onboarding: { ...s.onboarding, firstMassageAck: true } }));
  },

  addHabit(input) {
    const item: HabitItem = {
      id: newId(),
      sourceKind: input.sourceKind,
      sourceCollection: input.sourceCollection ?? null,
      sourceId: input.sourceId ?? null,
      name: input.name.trim(),
      daysOfWeek: input.daysOfWeek ? [...input.daysOfWeek] : [...ALL_WEEKDAYS],
      timeOfDay: input.timeOfDay ?? '09:00',
      reminderEnabled: input.reminderEnabled ?? false,
      timerSeconds: input.timerSeconds ?? null,
      archived: false,
      sortOrder: get().habits.length,
      createdAt: now(),
    };
    set((s) => ({ habits: [...s.habits, item] }));
    return item;
  },

  removeHabit(id) {
    set((s) => ({ habits: s.habits.filter((h) => h.id !== id) }));
  },

  setHabitTime(id, timeOfDay) {
    set((s) => ({ habits: s.habits.map((h) => (h.id === id ? { ...h, timeOfDay } : h)) }));
  },

  setHabitArchived(id, archived) {
    set((s) => ({
      habits: s.habits.map((h) =>
        h.id === id ? { ...h, archived, reminderEnabled: !archived } : h
      ),
    }));
  },

  toggleHabitDone(habitId, localDate = toLocalDate(new Date())) {
    set((s) => {
      const existing = s.habitLogs.find(
        (l) => l.habitId === habitId && l.localDate === localDate && l.status === 'done'
      );
      if (existing) {
        return { habitLogs: s.habitLogs.filter((l) => l.id !== existing.id) };
      }
      const next: HabitLogEntry = {
        id: newId(),
        habitId,
        localDate,
        status: 'done',
        count: 1,
        loggedAt: now(),
      };
      return { habitLogs: [...s.habitLogs, next] };
    });
  },

  incrementHabitCount(habitId, delta, localDate = toLocalDate(new Date())) {
    set((s) => {
      const existing = s.habitLogs.find((l) => l.habitId === habitId && l.localDate === localDate);
      if (existing) {
        const nextCount = Math.max(0, existing.count + delta);
        return {
          habitLogs: s.habitLogs.map((l) =>
            l.id === existing.id ? { ...l, count: nextCount, loggedAt: now() } : l
          ),
        };
      }
      if (delta <= 0) return s;
      return {
        habitLogs: [
          ...s.habitLogs,
          {
            id: newId(),
            habitId,
            localDate,
            status: 'done',
            count: delta,
            loggedAt: now(),
          },
        ],
      };
    });
  },

  setWashDayEnabled(enabled) {
    set({ washDayEnabled: enabled });
  },

  reorderWashDaySlot(index, direction) {
    set((s) => ({ washDayOrder: moveWashDaySlot(s.washDayOrder, index, direction) }));
  },

  updateNotificationSettings(patch) {
    set((s) => ({ notificationSettings: { ...s.notificationSettings, ...patch } }));
  },

  logRoutineRun(input) {
    const entry: RoutineRunEntry = { id: newId(), ...input };
    set((s) => ({
      routineRuns: [...s.routineRuns, entry],
      ...(entry.routineKind === 'massage' && entry.status === 'completed'
        ? {
            habitLogs: withLinkedHabitsDone(
              s,
              { kind: 'massage', routineId: entry.routineId },
              entry.localDate
            ),
          }
        : null),
    }));
    return entry;
  },

  addCustomRoutine(name, steps) {
    const record = createCustomRoutineRecord(newId(), name, steps, now());
    set((s) => ({ customRoutines: [...s.customRoutines, record] }));
    return record;
  },

  deleteCustomRoutine(id) {
    set((s) => ({ customRoutines: s.customRoutines.filter((r) => r.id !== id) }));
  },

  startPatchTest(routineId, startedAt = now()) {
    const record: PatchTestRecord = {
      id: newId(),
      routineId,
      startedAt,
      check24hResult: null,
      check24hAt: null,
      check48hResult: null,
      check48hAt: null,
      outcome: 'pending',
    };
    set((s) => ({ patchTests: [...s.patchTests, record] }));
    return record;
  },

  recordPatchTestCheck(testId, checkpoint, result, at = now()) {
    set((s) => ({
      patchTests: s.patchTests.map((t) => {
        if (t.id !== testId) return t;
        const check24hResult = checkpoint === '24h' ? result : t.check24hResult;
        const check24hAt = checkpoint === '24h' ? at : t.check24hAt;
        const check48hResult = checkpoint === '48h' ? result : t.check48hResult;
        const check48hAt = checkpoint === '48h' ? at : t.check48hAt;
        return {
          ...t,
          check24hResult,
          check24hAt,
          check48hResult,
          check48hAt,
          outcome: resolvePatchTestOutcome(check24hResult, check48hResult),
        };
      }),
    }));
  },

  addTreatment(input) {
    const state = get();
    const validation = validateTreatmentCreation({
      presetId: input.presetId,
      user: {
        isAdult: state.onboarding.isAdult,
        sex: state.hairProfile.sex,
      },
      gateConfirmed: input.gateConfirmed,
      strength: input.strength,
      schedule: input.schedule,
      name: input.name,
    });

    if (!validation.ok) {
      return { result: validation };
    }

    const doc = getContent();
    const preset = doc.treatment_presets.presets.find((p) => p.id === input.presetId);
    const displayName = readableTreatmentName(input.name?.trim() || preset?.name, input.presetId);

    const item: TreatmentItem = {
      id: newId(),
      presetId: input.presetId,
      name: displayName,
      variant: input.variant ?? null,
      strength: input.strength ?? null,
      schedule: input.schedule,
      reminderEnabled: input.reminderEnabled ?? true,
      gateConfirmedAt: input.gateConfirmed ? now() : null,
      courseStartDate: input.courseStartDate ?? toLocalDate(new Date()),
      paused: false,
      endedAt: null,
      week4FlakingImproved: null,
      createdAt: now(),
    };
    set((s) => ({ treatments: [...s.treatments, item] }));
    return { result: validation, treatment: item };
  },

  logTreatmentTaken(treatmentId, takenAt = now(), localDate = toLocalDate(new Date(takenAt))) {
    const entry: TreatmentLogEntry = {
      id: newId(),
      treatmentId,
      takenAt,
      localDate,
    };
    set((s) => ({ treatmentLogs: [...s.treatmentLogs, entry] }));
    return entry;
  },

  removeTreatmentLog(logId) {
    set((s) => ({ treatmentLogs: s.treatmentLogs.filter((l) => l.id !== logId) }));
  },

  setTreatmentTimes(treatmentId, times) {
    set((s) => ({
      treatments: s.treatments.map((t) =>
        t.id === treatmentId && t.schedule.kind !== 'as_directed'
          ? { ...t, schedule: { ...t.schedule, times: [...times].sort() } }
          : t
      ),
    }));
  },

  setTreatmentPaused(treatmentId, paused) {
    set((s) => ({
      treatments: s.treatments.map((t) =>
        t.id === treatmentId ? { ...t, paused, reminderEnabled: paused ? false : t.reminderEnabled } : t
      ),
    }));
  },

  setKetoconazoleWeek4Result(treatmentId, improved) {
    set((s) => ({
      treatments: s.treatments.map((t) =>
        t.id === treatmentId ? { ...t, week4FlakingImproved: improved } : t
      ),
    }));
  },

  stopTreatment(treatmentId) {
    set((s) => ({
      treatments: s.treatments.map((t) =>
        t.id === treatmentId ? { ...t, endedAt: now(), reminderEnabled: false } : t
      ),
    }));
  },

  addSideEffect(input) {
    const entry: SideEffectEntry = {
      id: newId(),
      note: input.note.trim(),
      localDate: input.localDate ?? toLocalDate(new Date()),
      treatmentId: input.treatmentId ?? null,
      createdAt: now(),
    };
    set((s) => ({ sideEffects: [entry, ...s.sideEffects] }));
    return entry;
  },

  addSupplement(name, schedule) {
    const entry: SupplementEntry = {
      id: newId(),
      name: name.trim(),
      schedule,
      createdAt: now(),
    };
    set((s) => ({ supplements: [...s.supplements, entry] }));
    return entry;
  },

  removeSupplement(id) {
    set((s) => ({ supplements: s.supplements.filter((sup) => sup.id !== id) }));
  },

  logMorningCheckin(sleepQuality, localDate = toLocalDate(new Date())) {
    const clamped = Math.max(1, Math.min(5, Math.round(sleepQuality)));
    const summary = get().healthSummaries.find((h) => h.localDate === localDate);
    const entry: MorningCheckinEntry = {
      id: newId(),
      localDate,
      sleepQuality: clamped,
      wearableSleepMinutes: summary?.sleepMinutes ?? null,
      createdAt: now(),
    };
    set((s) => ({
      morningCheckins: [...s.morningCheckins.filter((c) => c.localDate !== localDate), entry],
      habitLogs: withLinkedHabitsDone(s, { kind: 'sleep_checkin' }, localDate),
    }));
    return entry;
  },

  logEveningCheckin(stress, tags, localDate = toLocalDate(new Date())) {
    const clamped = Math.max(1, Math.min(5, Math.round(stress)));
    const entry: EveningCheckinEntry = {
      id: newId(),
      localDate,
      stress: clamped,
      tags: [...tags],
      createdAt: now(),
    };
    set((s) => ({
      eveningCheckins: [...s.eveningCheckins.filter((c) => c.localDate !== localDate), entry],
      habitLogs: withLinkedHabitsDone(s, { kind: 'stress_checkin' }, localDate),
    }));
    return entry;
  },

  logScalpCheckin(input) {
    const entry: ScalpCheckinRecord = {
      id: newId(),
      localDate: input.localDate ?? toLocalDate(new Date()),
      itch: Math.max(0, Math.min(3, Math.round(input.itch))),
      flaking: Math.max(0, Math.min(3, Math.round(input.flaking))),
      oiliness: Math.max(0, Math.min(3, Math.round(input.oiliness))),
      tenderness: Math.max(0, Math.min(3, Math.round(input.tenderness))),
      sheddingVsUsual: input.sheddingVsUsual,
      sheddingOrBreakage: input.sheddingOrBreakage,
    };
    set((s) => ({ scalpCheckins: [...s.scalpCheckins, entry] }));
    return entry;
  },

  addLifeEvent(type, note, localDate = toLocalDate(new Date())) {
    const entry: LifeEventEntry = {
      id: newId(),
      type,
      localDate,
      note: note && note.trim() ? note.trim() : null,
      createdAt: now(),
    };
    set((s) => ({ lifeEvents: [entry, ...s.lifeEvents] }));
    return entry;
  },

  logBreathingSession(input) {
    const entry: BreathingSessionEntry = { id: newId(), ...input };
    set((s) => ({
      breathingSessions: [...s.breathingSessions, entry],
      ...(entry.completedAt !== null
        ? { habitLogs: withLinkedHabitsDone(s, { kind: 'breathing' }, entry.localDate) }
        : null),
    }));
    return entry;
  },

  setBreathingStressAfter(sessionId, stressAfter) {
    set((s) => ({
      breathingSessions: s.breathingSessions.map((b) =>
        b.id === sessionId ? { ...b, stressAfter } : b
      ),
    }));
  },

  createPhotoSession(views, journalNote, localDate = toLocalDate(new Date())) {
    const ts = now();
    const session: PhotoSessionRecord = {
      id: newId(),
      localDate,
      journalNote: journalNote && journalNote.trim() ? journalNote.trim() : null,
      createdAt: ts,
    };
    const photoRows: PhotoRecord[] = views.map((v) => ({
      id: newId(),
      sessionId: session.id,
      viewId: v.viewId,
      encryptedFilePath: v.encryptedFilePath,
      capturedAt: ts,
    }));
    set((s) => ({
      photoSessions: [session, ...s.photoSessions],
      photos: [...s.photos, ...photoRows],
      habitLogs: withLinkedHabitsDone(s, { kind: 'photos' }, localDate),
    }));
    return session;
  },

  updatePhotoSessionNote(sessionId, note) {
    set((s) => ({
      photoSessions: s.photoSessions.map((ps) =>
        ps.id === sessionId ? { ...ps, journalNote: note && note.trim() ? note.trim() : null } : ps
      ),
    }));
  },

  deletePhotoSession(sessionId) {
    set((s) => ({
      photoSessions: s.photoSessions.filter((ps) => ps.id !== sessionId),
      photos: s.photos.filter((p) => p.sessionId !== sessionId),
    }));
  },

  setConnectedHealthProvider(provider) {
    set({ connectedHealthProvider: provider });
  },

  upsertHealthSummaries(summaries) {
    set((s) => {
      const map = new Map(s.healthSummaries.map((h) => [`${h.provider}:${h.localDate}`, h]));
      for (const item of summaries) {
        map.set(`${item.provider}:${item.localDate}`, item);
      }
      return { healthSummaries: [...map.values()] };
    });
  },

  disconnectAndDeleteHealthData() {
    set({ connectedHealthProvider: null, healthSummaries: [] });
  },

  addRefillReminder(input) {
    const entry: RefillReminderItem = {
      id: newId(),
      name: input.name.trim(),
      cadenceDays: Math.max(1, Math.round(input.cadenceDays)),
      lastRestockedDate: input.lastRestockedDate ?? toLocalDate(new Date()),
      treatmentId: input.treatmentId ?? null,
      reminderEnabled: input.reminderEnabled ?? true,
      createdAt: now(),
    };
    set((s) => ({ refillReminders: [...s.refillReminders, entry] }));
    return entry;
  },

  markRefillRestocked(id, localDate = toLocalDate(new Date())) {
    set((s) => ({
      refillReminders: s.refillReminders.map((r) =>
        r.id === id ? { ...r, lastRestockedDate: localDate } : r
      ),
    }));
  },

  removeRefillReminder(id) {
    set((s) => ({ refillReminders: s.refillReminders.filter((r) => r.id !== id) }));
  },

  setSubscriptionTier(tier) {
    set({ subscriptionTier: tier });
  },

  setBiometricLockEnabled(enabled) {
    set({ biometricLockEnabled: enabled });
  },

  setLanguage(language) {
    set({ language });
  },

  exportSnapshot() {
    const state = get();
    return {
      onboarding: state.onboarding,
      hairProfile: state.hairProfile,
      consents: state.consents,
      habits: state.habits,
      habitLogs: state.habitLogs,
      washDayEnabled: state.washDayEnabled,
      washDayOrder: state.washDayOrder,
      routineRuns: state.routineRuns,
      customRoutines: state.customRoutines,
      treatments: state.treatments,
      treatmentLogs: state.treatmentLogs,
      sideEffects: state.sideEffects,
      patchTests: state.patchTests,
      supplements: state.supplements,
      morningCheckins: state.morningCheckins,
      eveningCheckins: state.eveningCheckins,
      scalpCheckins: state.scalpCheckins,
      lifeEvents: state.lifeEvents,
      photoSessions: state.photoSessions,
      photos: state.photos,
      breathingSessions: state.breathingSessions,
      healthSummaries: state.healthSummaries,
      connectedHealthProvider: state.connectedHealthProvider,
      notificationSettings: state.notificationSettings,
      subscriptionTier: state.subscriptionTier,
      refillReminders: state.refillReminders,
      biometricLockEnabled: state.biometricLockEnabled,
      language: state.language,
    };
  },

  restoreSnapshot(snapshot) {
    const base = initialAppSnapshot();
    set({
      ...base,
      ...snapshot,
      onboarding: { ...base.onboarding, ...(snapshot.onboarding ?? {}) },
      hairProfile: { ...base.hairProfile, ...(snapshot.hairProfile ?? {}) },
      notificationSettings: {
        ...base.notificationSettings,
        ...(snapshot.notificationSettings ?? {}),
      },
      refillReminders: snapshot.refillReminders ?? base.refillReminders,
      biometricLockEnabled: snapshot.biometricLockEnabled ?? base.biometricLockEnabled,
      language: snapshot.language ?? base.language,
    });
  },

  exportAllDataJson() {
    return JSON.stringify(get().exportSnapshot(), null, 2);
  },

  deleteAllUserData() {
    set(initialAppSnapshot());
  },
}));
