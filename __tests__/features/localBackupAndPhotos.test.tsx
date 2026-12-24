/**
 * Tests for local-first UX & backup improvements:
 * - JSON export/share & import/restore (`src/features/privacy/localBackup.ts`)
 * - ProfileScreen delete confirmation dialog, export, and paste-JSON restore
 * - PhotosScreen session detail (edit note, delete session), any-two-date compare,
 *   and slider split adjustment
 * - SQLite soft-deletion reconciliation for `deletePhotoSession`
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { createElement, type ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import '@/i18n';
import PhotosScreen from '@/app/photos/index';
import ProfileScreen from '@/app/profile';
import { initialAppSnapshot, useAppStore } from '@/data/appStore';
import {
  connectStoreToSqlite,
  loadSnapshotFromSqlite,
  type SyncSqliteDb,
} from '@/data/sqliteRepository';
import { createTestDatabase } from '@/db/test-utils';
import {
  clampSliderPercent,
  localPhotoStorageAdapter,
  resolveComparisonPairSelection,
  setPhotoStorageAdapter,
} from '@/features/photos/photoLogic';
import {
  exportAndShareJsonBackup,
  parseBackupSnapshotJson,
  pickJsonBackupFileText,
} from '@/features/privacy/localBackup';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => ({}),
}));

const mockShareAsync = jest.fn(async (_uri: string, _opts?: unknown) => undefined);
const mockIsSharingAvailableAsync = jest.fn(async () => true);

jest.mock('expo-sharing', () => ({
  isAvailableAsync: () => mockIsSharingAvailableAsync(),
  shareAsync: (uri: string, opts?: unknown) => mockShareAsync(uri, opts),
}));

const mockPickFileAsync = jest.fn();

jest.mock('expo-file-system', () => {
  const files = new Map<string, string>();
  class MockFile {
    uri: string;
    constructor(...parts: unknown[]) {
      const joined = parts
        .map((p) => {
          if (typeof p === 'string') return p;
          if (p && typeof p === 'object' && 'uri' in p) return String((p as { uri: string }).uri);
          return String(p);
        })
        .join('/')
        .replace(/\/+/g, '/');
      this.uri = joined.startsWith('file://') ? joined : `file:///${joined}`;
    }
    get exists() {
      return files.has(this.uri);
    }
    create() {
      if (!files.has(this.uri)) files.set(this.uri, '');
    }
    async write(content: string) {
      files.set(this.uri, content);
    }
    async text() {
      return files.get(this.uri) ?? '';
    }
    delete() {
      files.delete(this.uri);
    }
    static pickFileAsync(options?: unknown) {
      return mockPickFileAsync(options);
    }
  }
  return {
    File: MockFile,
    Directory: class MockDirectory {
      uri = 'file:///mock/documents/private_photos';
      exists = false;
      create() {
        this.exists = true;
      }
      delete() {
        this.exists = false;
      }
    },
    Paths: {
      cache: 'file:///mock/cache',
      document: 'file:///mock/documents',
    },
  };
});

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function withSafeArea(element: ReactElement) {
  return createElement(SafeAreaProvider, { initialMetrics: METRICS }, element);
}

beforeEach(() => {
  useAppStore.setState(initialAppSnapshot());
  setPhotoStorageAdapter(localPhotoStorageAdapter);
  jest.clearAllMocks();
  mockIsSharingAvailableAsync.mockResolvedValue(true);
});

describe('localBackup helpers', () => {
  it('validates JSON backups, strips unknown keys, and rejects invalid shapes', () => {
    expect(parseBackupSnapshotJson('   ')).toEqual({ ok: false, reason: 'empty' });
    expect(parseBackupSnapshotJson('{bad json')).toEqual({ ok: false, reason: 'invalid_json' });
    expect(parseBackupSnapshotJson('[]')).toEqual({ ok: false, reason: 'invalid_shape' });
    expect(parseBackupSnapshotJson(JSON.stringify({ unrelated: 1 }))).toEqual({
      ok: false,
      reason: 'invalid_shape',
    });
    expect(parseBackupSnapshotJson(JSON.stringify({ sideEffects: 'not-an-array' }))).toEqual({
      ok: false,
      reason: 'invalid_shape',
    });

    const valid = parseBackupSnapshotJson(
      JSON.stringify({
        sideEffects: [{ id: 's1', note: 'Mild itch', localDate: '2026-12-20', treatmentId: null, createdAt: 1 }],
        subscriptionTier: 'paid',
        injectedUnknownKey: { dangerous: true },
      })
    );
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.snapshot.sideEffects).toHaveLength(1);
      // An edited backup must not unlock the paid plan.
      expect('subscriptionTier' in valid.snapshot).toBe(false);
      expect('injectedUnknownKey' in valid.snapshot).toBe(false);
    }
  });

  it('writes and shares JSON backup via Expo Sharing and falls back cleanly when unavailable', async () => {
    const res = await exportAndShareJsonBackup('{"hello":"world"}', '2026-12-20', 'Export');
    expect(res).toEqual({
      ok: true,
      bytes: '{"hello":"world"}'.length,
      shared: true,
      uri: expect.stringContaining('norwood-backup-2026-12-20.json'),
    });
    expect(mockShareAsync).toHaveBeenCalledTimes(1);

    mockIsSharingAvailableAsync.mockResolvedValueOnce(false);
    const localOnly = await exportAndShareJsonBackup('{}', '2026-12-20', 'Export');
    expect(localOnly).toMatchObject({ ok: true, bytes: 2, shared: false });
  });

  it('picks JSON backup text via File.pickFileAsync and handles cancel/errors', async () => {
    mockPickFileAsync.mockResolvedValueOnce({ canceled: true, result: null });
    expect(await pickJsonBackupFileText()).toEqual({ ok: false, reason: 'canceled' });

    mockPickFileAsync.mockResolvedValueOnce({
      canceled: false,
      result: { text: async () => '{"subscriptionTier":"paid"}' },
    });
    expect(await pickJsonBackupFileText()).toEqual({
      ok: true,
      text: '{"subscriptionTier":"paid"}',
    });

    mockPickFileAsync.mockRejectedValueOnce(new Error('not supported'));
    expect(await pickJsonBackupFileText()).toEqual({ ok: false, reason: 'unavailable' });
  });
});

describe('ProfileScreen export, import, and delete confirmation', () => {
  it('requires confirmation before deleting local data and supports cancel', async () => {
    useAppStore.getState().addSideEffect({ note: 'Keep me' });

    await render(withSafeArea(createElement(ProfileScreen)));

    // Open confirm card and cancel — data must remain intact
    await fireEvent.press(screen.getByTestId('profile-delete-all'));
    expect(screen.getByTestId('profile-delete-confirm-card')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('profile-delete-cancel'));
    expect(screen.queryByTestId('profile-delete-confirm-card')).toBeNull();
    expect(useAppStore.getState().sideEffects).toHaveLength(1);

    // Open again and confirm — data is wiped
    await fireEvent.press(screen.getByTestId('profile-delete-all'));
    await fireEvent.press(screen.getByTestId('profile-delete-confirm'));
    expect(useAppStore.getState().sideEffects).toHaveLength(0);
    expect(screen.getByTestId('profile-delete-done-card')).toBeTruthy();
  });

  it('exports JSON backup and restores pasted backup JSON', async () => {
    const seeded = useAppStore.getState();
    seeded.addSideEffect({ note: 'Saved note' });
    const exportedJson = useAppStore.getState().exportAllDataJson();
    useAppStore.setState({ ...initialAppSnapshot(), subscriptionTier: 'paid' });

    await render(withSafeArea(createElement(ProfileScreen)));
    expect(screen.getByTestId('profile-export-photos-note')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('profile-export-json'));
    await waitFor(() => {
      expect(mockShareAsync).toHaveBeenCalledTimes(1);
    });

    await fireEvent.press(screen.getByTestId('profile-import-json'));
    await fireEvent.changeText(screen.getByTestId('profile-import-paste-input'), exportedJson);
    await fireEvent.press(screen.getByTestId('profile-import-paste-apply'));

    expect(screen.getByTestId('profile-import-status').props.children).toBe(
      'Local backup restored to this device.'
    );
    expect(useAppStore.getState().sideEffects[0]?.note).toBe('Saved note');
    // The backup was made on the free plan; restoring it keeps the current plan.
    expect(useAppStore.getState().subscriptionTier).toBe('paid');
  });

  it('offers the free plan switch in development builds only', async () => {
    const dev = await render(withSafeArea(createElement(ProfileScreen)));
    expect(screen.getByTestId('profile-toggle-tier')).toBeTruthy();
    await dev.unmount();

    const globals = globalThis as unknown as { __DEV__: boolean };
    globals.__DEV__ = false;
    try {
      await render(withSafeArea(createElement(ProfileScreen)));
      expect(screen.queryByTestId('profile-toggle-tier')).toBeNull();
      expect(screen.getByTestId('profile-billing-unavailable')).toBeTruthy();
    } finally {
      globals.__DEV__ = true;
    }
  });
});

describe('photoLogic helpers and PhotosScreen enhancements', () => {
  it('clamps slider percentages and resolves distinct comparison pairs', () => {
    expect(clampSliderPercent(-5)).toBe(10);
    expect(clampSliderPercent(44.6)).toBe(45);
    expect(clampSliderPercent(99)).toBe(90);
    expect(clampSliderPercent(Number.NaN)).toBe(50);

    const sessions = [
      { id: 'c', localDate: '2026-12-01', journalNote: null, createdAt: 3 },
      { id: 'b', localDate: '2026-11-01', journalNote: null, createdAt: 2 },
      { id: 'a', localDate: '2026-10-01', journalNote: null, createdAt: 1 },
    ];
    expect(resolveComparisonPairSelection(sessions, null, null)).toEqual({
      earlierSession: sessions[2],
      laterSession: sessions[0],
    });
    expect(resolveComparisonPairSelection(sessions, 'b', 'b')).toEqual({
      earlierSession: sessions[1],
      laterSession: sessions[0],
    });
    expect(resolveComparisonPairSelection(sessions, 'a', 'b')).toEqual({
      earlierSession: sessions[2],
      laterSession: sessions[1],
    });
  });

  it('edits note, deletes session (calling deletePhotoFile), picks any two dates, and adjusts slider', async () => {
    const deletePhotoFile = jest.fn(async () => undefined);
    setPhotoStorageAdapter({
      ...localPhotoStorageAdapter,
      deletePhotoFile,
    });

    const store = useAppStore.getState();
    store.setSubscriptionTier('paid');
    const s1 = store.createPhotoSession(
      [{ viewId: 'hairline_front', encryptedFilePath: 'file:///p1.enc' }],
      'First note',
      '2026-10-01'
    );
    const s2 = store.createPhotoSession(
      [{ viewId: 'hairline_front', encryptedFilePath: 'file:///p2.enc' }],
      'Second note',
      '2026-11-01'
    );
    store.createPhotoSession(
      [{ viewId: 'hairline_front', encryptedFilePath: 'file:///p3.enc' }],
      'Third note',
      '2026-12-01'
    );

    await render(withSafeArea(createElement(PhotosScreen)));

    // Open session detail for s1, edit note, save
    await fireEvent.press(screen.getByTestId(`photo-session-row-${s1.id}`));
    expect(screen.getByTestId('photo-session-detail')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('photo-detail-note-input'), 'Updated baseline');
    await fireEvent.press(screen.getByTestId('photo-detail-save-note'));
    expect(screen.getByTestId('photo-detail-note-saved')).toBeTruthy();
    expect(
      useAppStore.getState().photoSessions.find((s) => s.id === s1.id)?.journalNote
    ).toBe('Updated baseline');
    await fireEvent.press(screen.getByTestId('photo-detail-close'));

    // Compare tab: pick s1 and s2 out of 3 sessions, switch to slider and adjust
    await fireEvent.press(screen.getByTestId('photos-mode-tabs-compare'));
    await fireEvent.press(screen.getByTestId(`photos-compare-pick-earlier-${s1.id}`));
    await fireEvent.press(screen.getByTestId(`photos-compare-pick-later-${s2.id}`));
    expect(screen.getByText('Earlier: 2026-10-01')).toBeTruthy();
    expect(screen.getByText('Later: 2026-11-01')).toBeTruthy();

    await fireEvent.press(screen.getByText('Slider'));
    expect(screen.getByTestId('photos-slider-track')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('photos-slider-plus'));
    expect(screen.getByText('Comparison split: 60%')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('photos-slider-minus'));
    expect(screen.getByText('Comparison split: 50%')).toBeTruthy();

    // Delete s1 via detail modal confirmation
    await fireEvent.press(screen.getByTestId('photos-mode-tabs-sessions'));
    await fireEvent.press(screen.getByTestId(`photo-session-row-${s1.id}`));
    await fireEvent.press(screen.getByTestId('photo-detail-delete'));
    await fireEvent.press(screen.getByTestId('photo-detail-delete-confirm'));

    expect(deletePhotoFile).toHaveBeenCalledWith('file:///p1.enc');
    expect(useAppStore.getState().photoSessions.map((s) => s.id)).not.toContain(s1.id);
    expect(useAppStore.getState().photos.filter((p) => p.sessionId === s1.id)).toHaveLength(0);
  });

  it('soft-deletes deleted photo session and photos in SQLite repository', () => {
    const db = createTestDatabase();
    const unsubscribe = connectStoreToSqlite(db as unknown as SyncSqliteDb);
    try {
      const s = useAppStore
        .getState()
        .createPhotoSession(
          [{ viewId: 'hairline_front', encryptedFilePath: 'app-private://a.enc' }],
          'To delete',
          '2026-12-01'
        );
      expect(loadSnapshotFromSqlite(db as unknown as SyncSqliteDb).photoSessions).toHaveLength(1);

      useAppStore.getState().deletePhotoSession(s.id);
      const reloaded = loadSnapshotFromSqlite(db as unknown as SyncSqliteDb);
      expect(reloaded.photoSessions).toHaveLength(0);
      expect(reloaded.photos).toHaveLength(0);
    } finally {
      unsubscribe();
      db.$client.close();
    }
  });
});
