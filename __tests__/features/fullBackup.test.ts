/**
 * Encrypted full backup: create, move to a new phone, and refuse bad files
 * without touching current data.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { File, Paths } from 'expo-file-system';
import { createElement } from 'react';

import '@/i18n';
import { initialAppSnapshot, useAppStore } from '@/data/appStore';
import {
  expoEncryptedPhotoStorageAdapter,
  readPhotoBytes,
  writePhotoBytes,
} from '@/features/photos/encryptedPhotoStorage';
import {
  BACKUP_CODE_STORAGE_KEY,
  createFullBackup,
  formatRecoveryCode,
  getOrCreateRecoveryCode,
  normalizeRecoveryCode,
  restoreFullBackup,
} from '@/features/privacy/fullBackup';
import { FullBackupControls, useFullBackupRun } from '@/features/privacy/FullBackupControls';

type MockKey = { raw: Buffer; encoded(e: 'hex'): Promise<string> };

const mockSecure = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 6,
  getItemAsync: async (key: string) => mockSecure.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => void mockSecure.set(key, value),
  deleteItemAsync: async (key: string) => void mockSecure.delete(key),
}));

const mockShareAsync = jest.fn(async (_uri: string) => undefined);
jest.mock('expo-sharing', () => ({
  isAvailableAsync: async () => true,
  shareAsync: (uri: string) => mockShareAsync(uri),
}));

const mockFiles = new Map<string, Uint8Array>();
const mockPick = jest.fn();
let mockFailWritesTo: string | null = null;
jest.mock('expo-file-system', () => {
  const join = (parts: unknown[]) =>
    parts.map((p) => (typeof p === 'string' ? p : (p as { uri: string }).uri)).join('/');
  class MockFile {
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = join(parts);
    }
    get exists() {
      return mockFiles.has(this.uri);
    }
    create() {
      mockFiles.set(this.uri, new Uint8Array());
    }
    async write(bytes: Uint8Array) {
      if (mockFailWritesTo && this.uri.includes(mockFailWritesTo)) throw new Error('disk full');
      mockFiles.set(this.uri, new Uint8Array(bytes));
    }
    async bytes() {
      return mockFiles.get(this.uri)!;
    }
    delete() {
      mockFiles.delete(this.uri);
    }
    async copy(target: MockFile) {
      mockFiles.set(target.uri, mockFiles.get(this.uri)!);
    }
    open() {
      const { uri } = this;
      let offset = 0;
      return {
        async readBytes(length: number) {
          const out = mockFiles.get(uri)!.slice(offset, offset + length);
          offset += out.length;
          return out;
        },
        async writeBytes(bytes: Uint8Array) {
          mockFiles.set(uri, new Uint8Array([...mockFiles.get(uri)!, ...bytes]));
        },
        close() {},
      };
    }
    static pickFileAsync() {
      return mockPick();
    }
  }
  class MockDirectory {
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = join(parts);
    }
    private paths() {
      return [...mockFiles.keys()].filter((k) => k.startsWith(`${this.uri}/`));
    }
    get exists() {
      return this.paths().length > 0;
    }
    create() {}
    list() {
      return this.paths().map((path) => new MockFile(path));
    }
    delete() {
      this.paths().forEach((path) => mockFiles.delete(path));
    }
  }
  return {
    File: MockFile,
    Directory: MockDirectory,
    FileMode: { ReadOnly: 'r', WriteOnly: 'w' },
    Paths: { cache: 'file:///cache', document: 'file:///documents' },
  };
});

jest.mock('expo-crypto', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const node = require('node:crypto');
  const toKey = (raw: Buffer): MockKey => ({ raw, encoded: async (e) => raw.toString(e) });
  const seal = (data: Uint8Array) => ({ data, combined: async () => data });
  return {
    CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
    getRandomBytes: (n: number) => new Uint8Array(node.randomBytes(n)),
    digestStringAsync: async (_a: string, s: string) =>
      node.createHash('sha256').update(s).digest('hex'),
    AESEncryptionKey: {
      generate: async () => toKey(node.randomBytes(32)),
      import: async (hex: string) => toKey(Buffer.from(hex, 'hex')),
    },
    AESSealedData: { fromCombined: seal },
    aesEncryptAsync: async (
      plain: Uint8Array,
      key: MockKey,
      options?: { additionalData?: Uint8Array }
    ) => {
      const iv = node.randomBytes(12);
      const cipher = node.createCipheriv('aes-256-gcm', key.raw, iv);
      if (options?.additionalData) cipher.setAAD(options.additionalData);
      const body = Buffer.concat([cipher.update(plain), cipher.final()]);
      return seal(new Uint8Array(Buffer.concat([iv, body, cipher.getAuthTag()])));
    },
    aesDecryptAsync: async (
      sealed: { data: Uint8Array },
      key: MockKey,
      options?: { additionalData?: Uint8Array }
    ) => {
      const all = Buffer.from(sealed.data);
      const decipher = node.createDecipheriv('aes-256-gcm', key.raw, all.subarray(0, 12));
      if (options?.additionalData) decipher.setAAD(options.additionalData);
      decipher.setAuthTag(all.subarray(-16));
      return new Uint8Array(
        Buffer.concat([decipher.update(all.subarray(12, -16)), decipher.final()])
      );
    },
  };
});

const PHOTO_A = new Uint8Array([0xff, 0xd8, 1, 2, 3]);
const PHOTO_B = new Uint8Array([0xff, 0xd8, 9, 8, 7]);
const store = () => useAppStore.getState();

/** Two real photos, one placeholder and a note; returns the backup and its code. */
async function seedAndBackUp() {
  store().addSideEffect({ note: 'From old phone' });
  store().createPhotoSession(
    [
      { viewId: 'hairline_front', encryptedFilePath: await writePhotoBytes('a', PHOTO_A) },
      { viewId: 'crown_top', encryptedFilePath: await writePhotoBytes('b', PHOTO_B) },
      { viewId: 'part_line', encryptedFilePath: 'app-private://x.enc' },
    ],
    'Baseline',
    '2026-12-01'
  );
  const result = await createFullBackup('2026-12-25', 'Backup');
  const uri = mockShareAsync.mock.calls.at(-1)?.[0] ?? '';
  return { result, bytes: mockFiles.get(uri)!, code: await getOrCreateRecoveryCode() };
}

/** A different phone: its own empty storage, plus one entry and one photo. */
async function switchToNewPhone(backup: Uint8Array) {
  mockFiles.clear();
  mockSecure.clear();
  useAppStore.setState({ ...initialAppSnapshot(), biometricLockEnabled: true });
  store().addSideEffect({ note: 'On new phone' });
  const ownPhoto = await writePhotoBytes('own', PHOTO_B);
  mockFiles.set('content://drive/backup', backup);
  return { file: new File('content://drive/backup'), ownPhoto };
}

const photoBytes = (viewId: string) =>
  readPhotoBytes(store().photos.find((p) => p.viewId === viewId)!.encryptedFilePath);

beforeEach(() => {
  mockFiles.clear();
  mockSecure.clear();
  mockFailWritesTo = null;
  jest.clearAllMocks();
  useAppStore.setState(initialAppSnapshot());
  useFullBackupRun.setState({ busy: false, progress: null, outcome: null });
});

describe('recovery code', () => {
  it('is stable on one phone and forgiving to type', async () => {
    const code = await getOrCreateRecoveryCode();
    expect(await getOrCreateRecoveryCode()).toBe(code);
    expect(formatRecoveryCode(code)).toMatch(/^([0-9A-HJKMNP-TV-Z]{5}-){4}[0-9A-HJKMNP-TV-Z]{5}$/);
    expect(normalizeRecoveryCode(` ${formatRecoveryCode(code).toLowerCase()} `)).toBe(code);
    expect(normalizeRecoveryCode('oil00-00000-00000-00000-00000')).toBe(`011${'0'.repeat(22)}`);
    expect(normalizeRecoveryCode('ABC')).toBeNull();
    expect(normalizeRecoveryCode('U'.repeat(25))).toBeNull();
  });
});

describe('full backup', () => {
  it('moves data and photos to a new phone', async () => {
    const { result, bytes, code } = await seedAndBackUp();
    expect(result).toEqual({ ok: true, shared: true, photos: 2, missingPhotos: 0 });
    expect(Buffer.from(bytes).includes('From old phone')).toBe(false);
    expect(Buffer.from(bytes).includes(Buffer.from(PHOTO_A))).toBe(false);

    const { file, ownPhoto } = await switchToNewPhone(bytes);
    expect(await restoreFullBackup(file, formatRecoveryCode(code))).toEqual({
      ok: true,
      photos: 2,
      missingPhotos: 0,
    });
    expect(store().sideEffects.map((s) => s.note)).toEqual(['From old phone']);
    expect(store().photoSessions[0]?.journalNote).toBe('Baseline');
    expect(await photoBytes('hairline_front')).toEqual(PHOTO_A);
    expect(await photoBytes('crown_top')).toEqual(PHOTO_B);
    // The replaced photo is gone; this phone's app lock is unchanged.
    expect(await readPhotoBytes(ownPhoto)).toBeNull();
    expect(store().biometricLockEnabled).toBe(true);
    // The next backup keeps using the code the user already saved.
    expect(mockSecure.get(BACKUP_CODE_STORAGE_KEY)).toBe(code);
  });

  it('reports photos it could not read', async () => {
    await seedAndBackUp();
    const lost = store().photos.find((p) => p.viewId === 'crown_top')!;
    await expoEncryptedPhotoStorageAdapter.deletePhotoFile?.(lost.encryptedFilePath);
    const again = await createFullBackup('2026-12-25', 'Backup');
    expect(again).toMatchObject({ ok: true, photos: 1, missingPhotos: 1 });

    const file = new File(mockShareAsync.mock.calls.at(-1)![0]);
    expect(await restoreFullBackup(file, await getOrCreateRecoveryCode())).toEqual({
      ok: true,
      photos: 1,
      missingPhotos: 1,
    });
  });

  it('changes nothing for a wrong code, a damaged file or a full disk', async () => {
    const { bytes, code } = await seedAndBackUp();
    const flipped = new Uint8Array(bytes);
    flipped[flipped.length - 1]! ^= 0xff;
    const wrongCode = code.startsWith('0') ? `1${code.slice(1)}` : `0${code.slice(1)}`;

    const cases: [Uint8Array, string, string, string | null][] = [
      [bytes, 'too-short', 'invalid_code', null],
      [bytes, wrongCode, 'wrong_code', null],
      [bytes.slice(0, -10), code, 'damaged', null],
      [flipped, code, 'damaged', null],
      [new TextEncoder().encode('{"habits":[]}'), code, 'not_a_backup', null],
      // Fails on the second photo, after the first was written.
      [bytes, code, 'error', '_1.enc'],
    ];
    for (const [content, typed, reason, failWrites] of cases) {
      const { file, ownPhoto } = await switchToNewPhone(content);
      mockFailWritesTo = failWrites;
      expect(await restoreFullBackup(file, typed)).toEqual({ ok: false, reason });
      mockFailWritesTo = null;
      expect(store().sideEffects.map((s) => s.note)).toEqual(['On new phone']);
      expect(await readPhotoBytes(ownPhoto)).toEqual(PHOTO_B);
      expect([...mockFiles.keys()].filter((k) => k.includes('restored-') && mockFiles.get(k)!.length > 0)).toEqual([]);
    }
  });

  it('puts the old data back when saving the restored data fails', async () => {
    const { bytes, code } = await seedAndBackUp();
    const { file, ownPhoto } = await switchToNewPhone(bytes);
    let calls = 0;
    const unsubscribe = useAppStore.subscribe(() => {
      calls += 1;
      if (calls === 1) throw new Error('database error');
    });
    try {
      expect(await restoreFullBackup(file, code)).toEqual({ ok: false, reason: 'error' });
    } finally {
      unsubscribe();
    }
    expect(store().sideEffects.map((s) => s.note)).toEqual(['On new phone']);
    expect(await readPhotoBytes(ownPhoto)).toEqual(PHOTO_B);
  });
});

it('finds photos after iOS moves the app folder', async () => {
  const uri = await writePhotoBytes('a', PHOTO_A);
  const oldPath = uri.replace(String(Paths.document), 'file:///old-container/Documents');
  expect(oldPath).not.toBe(uri);
  expect(await expoEncryptedPhotoStorageAdapter.readDecryptedPhotoDataUri(oldPath)).not.toBeNull();
});

describe('FullBackupControls', () => {
  it('asks for the code to be saved before making a backup', async () => {
    await render(createElement(FullBackupControls));
    await fireEvent.press(screen.getByTestId('full-backup-open-create'));
    await waitFor(() => expect(screen.getByTestId('full-backup-code')).toBeTruthy());

    await fireEvent.press(screen.getByTestId('full-backup-create'));
    expect(mockShareAsync).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('full-backup-code-saved'));
    await fireEvent.press(screen.getByTestId('full-backup-create'));
    await waitFor(() => expect(screen.getByTestId('full-backup-status')).toBeTruthy());
    expect(mockShareAsync).toHaveBeenCalledTimes(1);
  });

  it('restores the picked file, and still shows the result if the screen was closed', async () => {
    const { bytes, code } = await seedAndBackUp();
    const { file } = await switchToNewPhone(bytes);
    let finishPicking: (value: unknown) => void = () => {};
    mockPick.mockReturnValue(new Promise((resolve) => (finishPicking = resolve)));

    const first = await render(createElement(FullBackupControls));
    await fireEvent.press(screen.getByTestId('full-backup-open-restore'));
    await fireEvent.changeText(screen.getByTestId('full-backup-code-input'), code);
    await fireEvent.press(screen.getByTestId('full-backup-restore'));
    await first.unmount();

    finishPicking({ canceled: false, result: file });
    await waitFor(() => expect(useFullBackupRun.getState().busy).toBe(false));
    await render(createElement(FullBackupControls));
    expect(screen.getByTestId('full-backup-status')).toBeTruthy();
    expect(store().sideEffects.map((s) => s.note)).toEqual(['From old phone']);
  });
});
