/**
 * Tests for phase-7 local privacy & cryptography:
 * - SQLCipher key generation/persistence & PRAGMA verification (`src/db/encryption.ts`)
 * - Biometric support, authentication & AppLockGate (`src/features/privacy/*`)
 * - AES-256-GCM encrypted photo storage using Expo SDK 58 File/Directory/Crypto APIs
 * - GuidedCameraModal & PhotosScreen encrypted capture/ghost overlay/preview integration
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Directory, File, Paths } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import { createElement, type ReactElement } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import '@/i18n';
import PhotosScreen from '@/app/photos/index';
import { initialAppSnapshot, useAppStore } from '@/data/appStore';
import {
  applySqlCipherKey,
  bytesToHex,
  DATABASE_KEY_STORAGE_KEY,
  getOrCreateDatabaseKeyHex,
  isValidHexKey,
} from '@/db/encryption';
import {
  expoEncryptedPhotoStorageAdapter,
  PHOTO_KEY_STORAGE_KEY,
  PRIVATE_PHOTOS_DIR,
} from '@/features/photos/encryptedPhotoStorage';
import { GuidedCameraModal } from '@/features/photos/GuidedCameraModal';
import { getPhotoStorageAdapter, setPhotoStorageAdapter } from '@/features/photos/photoLogic';
import { AppLockGate } from '@/features/privacy/AppLockGate';
import {
  authenticateWithBiometrics,
  checkBiometricSupport,
} from '@/features/privacy/biometricLock';
import { Text } from '@/ui/components';

const mockSecureStoreMap = new Map<string, { value: string; options?: unknown }>();

jest.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 1,
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 6,
  getItem: jest.fn((key: string) => mockSecureStoreMap.get(key)?.value ?? null),
  setItem: jest.fn((key: string, value: string, options?: unknown) => {
    mockSecureStoreMap.set(key, { value, options });
  }),
  getItemAsync: jest.fn(async (key: string) => mockSecureStoreMap.get(key)?.value ?? null),
  setItemAsync: jest.fn(async (key: string, value: string, options?: unknown) => {
    mockSecureStoreMap.set(key, { value, options });
  }),
  deleteItemAsync: jest.fn(async (key: string) => {
    mockSecureStoreMap.delete(key);
  }),
}));

jest.mock('expo-crypto', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const nodeCrypto = require('node:crypto');
  const IV_LEN = 12;
  const TAG_LEN = 16;

  class MockAESEncryptionKey {
    readonly raw: Buffer;
    constructor(raw: Buffer) {
      this.raw = raw;
    }
    static async generate(): Promise<MockAESEncryptionKey> {
      return new MockAESEncryptionKey(nodeCrypto.randomBytes(32));
    }
    static async import(
      input: string | Uint8Array,
      encoding?: 'hex' | 'base64'
    ): Promise<MockAESEncryptionKey> {
      const buf =
        typeof input === 'string'
          ? Buffer.from(input, encoding === 'base64' ? 'base64' : 'hex')
          : Buffer.from(input);
      return new MockAESEncryptionKey(buf);
    }
    async bytes(): Promise<Uint8Array> {
      return new Uint8Array(this.raw);
    }
    async encoded(encoding: 'hex' | 'base64'): Promise<string> {
      return this.raw.toString(encoding);
    }
  }

  class MockAESSealedData {
    private readonly data: Uint8Array;
    constructor(data: Uint8Array) {
      this.data = data;
    }
    static fromCombined(combined: Uint8Array | string): MockAESSealedData {
      const bytes =
        typeof combined === 'string'
          ? new Uint8Array(Buffer.from(combined, 'base64'))
          : new Uint8Array(combined);
      return new MockAESSealedData(bytes);
    }
    async combined(encoding?: 'bytes' | 'base64'): Promise<Uint8Array | string> {
      if (encoding === 'base64') {
        return Buffer.from(this.data).toString('base64');
      }
      return new Uint8Array(this.data);
    }
  }

  return {
    getRandomBytes: (count: number) => new Uint8Array(nodeCrypto.randomBytes(count)),
    AESEncryptionKey: MockAESEncryptionKey,
    AESSealedData: MockAESSealedData,
    aesEncryptAsync: async (plaintext: Uint8Array | string, key: MockAESEncryptionKey) => {
      const iv = nodeCrypto.randomBytes(IV_LEN);
      const cipher = nodeCrypto.createCipheriv('aes-256-gcm', key.raw, iv);
      const plainBuf =
        typeof plaintext === 'string' ? Buffer.from(plaintext, 'base64') : Buffer.from(plaintext);
      const encrypted = Buffer.concat([cipher.update(plainBuf), cipher.final()]);
      const tag = cipher.getAuthTag();
      return new MockAESSealedData(new Uint8Array(Buffer.concat([iv, encrypted, tag])));
    },
    aesDecryptAsync: async (
      sealed: MockAESSealedData,
      key: MockAESEncryptionKey,
      options?: { output?: 'bytes' | 'base64' }
    ) => {
      const combined = Buffer.from((await sealed.combined()) as Uint8Array);
      const iv = combined.subarray(0, IV_LEN);
      const tag = combined.subarray(combined.length - TAG_LEN);
      const ciphertext = combined.subarray(IV_LEN, combined.length - TAG_LEN);
      const decipher = nodeCrypto.createDecipheriv('aes-256-gcm', key.raw, iv);
      decipher.setAuthTag(tag);
      const plain = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
      if (options?.output === 'base64') {
        return plain.toString('base64');
      }
      return new Uint8Array(plain);
    },
  };
});

const mockHasHardwareAsync = jest.fn(async () => true);
const mockIsEnrolledAsync = jest.fn(async () => true);
const mockAuthenticateAsync = jest.fn(
  async (_opts?: unknown): Promise<{ success: boolean; error?: string }> => ({ success: true })
);

jest.mock('expo-local-authentication', () => ({
  hasHardwareAsync: () => mockHasHardwareAsync(),
  isEnrolledAsync: () => mockIsEnrolledAsync(),
  authenticateAsync: (opts?: unknown) => mockAuthenticateAsync(opts),
}));

let mockCameraPermissionGranted = false;
const mockRequestCameraPermission = jest.fn(async () => {
  mockCameraPermissionGranted = true;
  return { granted: true, status: 'granted', canAskAgain: true, expires: 'never' };
});
const mockTakePictureAsync = jest.fn(async () => ({
  uri: 'file:///mock/cache/temp-camera.jpg',
  width: 640,
  height: 480,
  format: 'jpg',
}));

jest.mock('expo-camera', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const React = require('react');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  const CameraView = React.forwardRef(function MockCameraView(
    props: { testID?: string; facing?: string },
    ref: unknown
  ) {
    React.useImperativeHandle(ref, () => ({
      takePictureAsync: mockTakePictureAsync,
    }));
    return React.createElement(View, { testID: props.testID, accessibilityLabel: props.facing });
  });
  return {
    CameraView,
    useCameraPermissions: () => {
      const [granted, setGranted] = React.useState(mockCameraPermissionGranted);
      const request = React.useCallback(async () => {
        const res = await mockRequestCameraPermission();
        setGranted(Boolean(res?.granted));
        return res;
      }, []);
      return [
        {
          granted,
          status: granted ? 'granted' : 'denied',
          canAskAgain: true,
          expires: 'never',
        },
        request,
        jest.fn(),
      ];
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
  mockSecureStoreMap.clear();
  const privateDir = new Directory(Paths.document, PRIVATE_PHOTOS_DIR);
  if (privateDir.exists) {
    privateDir.delete();
  }
  for (const name of ['temp-camera.jpg', 'prev-front.jpg']) {
    const f = new File(Paths.cache, name);
    if (f.exists) f.delete();
  }
  setPhotoStorageAdapter(expoEncryptedPhotoStorageAdapter);
  mockCameraPermissionGranted = false;
  jest.clearAllMocks();
  mockHasHardwareAsync.mockResolvedValue(true);
  mockIsEnrolledAsync.mockResolvedValue(true);
  mockAuthenticateAsync.mockResolvedValue({ success: true });
});

describe('SQLCipher key management and PRAGMA verification', () => {
  it('converts bytes to hex and validates 256-bit hex keys', () => {
    expect(bytesToHex(new Uint8Array([0x00, 0x0a, 0x10, 0xff]))).toBe('000a10ff');
    const valid = 'ab'.repeat(32);
    expect(isValidHexKey(valid)).toBe(true);
    expect(isValidHexKey(valid.toUpperCase())).toBe(true);
    expect(isValidHexKey('ab'.repeat(31))).toBe(false);
    expect(isValidHexKey(`zz${'ab'.repeat(31)}`)).toBe(false);
  });

  it('persists and reuses a 64-hex key in SecureStore', () => {
    const first = getOrCreateDatabaseKeyHex();
    expect(first).not.toBeNull();
    expect(isValidHexKey(first!)).toBe(true);
    expect(SecureStore.setItem).toHaveBeenCalledWith(DATABASE_KEY_STORAGE_KEY, first, {
      keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
    });

    const second = getOrCreateDatabaseKeyHex();
    expect(second).toBe(first);
    expect(SecureStore.setItem).toHaveBeenCalledTimes(1);
  });

  it('returns null gracefully if SecureStore fails', () => {
    (SecureStore.getItem as jest.Mock).mockImplementationOnce(() => {
      throw new Error('keystore unavailable');
    });
    expect(getOrCreateDatabaseKeyHex()).toBeNull();
  });

  it('executes PRAGMA key before PRAGMA cipher_version and detects SQLCipher', () => {
    const calls: string[] = [];
    const keyHex = '0f'.repeat(32);
    const sqlite = {
      execSync: jest.fn((sql: string) => {
        calls.push(sql);
      }),
      getFirstSync: jest.fn((sql: string) => {
        calls.push(sql);
        return { cipher_version: '4.6.1 community' };
      }),
    };

    const status = applySqlCipherKey(
      sqlite as { execSync(sql: string): void; getFirstSync<T>(sql: string): T | null },
      keyHex,
      false
    );
    expect(status).toEqual({ encrypted: true, cipherVersion: '4.6.1 community' });
    expect(calls).toEqual([`PRAGMA key = "x'${keyHex}'"`, 'PRAGMA cipher_version']);
  });

  it('throws in production builds when SQLCipher cipher_version is missing, but falls back in dev', () => {
    const keyHex = '1a'.repeat(32);
    const plainSqlite = {
      execSync: jest.fn(),
      getFirstSync: jest.fn(() => null),
    };

    expect(applySqlCipherKey(plainSqlite, keyHex, true)).toEqual({
      encrypted: false,
      cipherVersion: null,
    });

    expect(() => applySqlCipherKey(plainSqlite, keyHex, false)).toThrow(
      'SQLCipher is required in production builds'
    );
  });
});

describe('Biometric lock helpers and AppLockGate', () => {
  it('checks biometric hardware and enrollment safely', async () => {
    expect(await checkBiometricSupport()).toBe(true);

    mockIsEnrolledAsync.mockResolvedValueOnce(false);
    expect(await checkBiometricSupport()).toBe(false);

    mockHasHardwareAsync.mockRejectedValueOnce(new Error('native error'));
    expect(await checkBiometricSupport()).toBe(false);
  });

  it('authenticates with biometrics and handles cancel/errors cleanly', async () => {
    expect(await authenticateWithBiometrics('Unlock', 'Cancel')).toBe(true);
    expect(mockAuthenticateAsync).toHaveBeenCalledWith({
      promptMessage: 'Unlock',
      cancelLabel: 'Cancel',
      disableDeviceFallback: false,
    });

    mockAuthenticateAsync.mockResolvedValueOnce({ success: false, error: 'user_cancel' });
    expect(await authenticateWithBiometrics('Unlock', 'Cancel')).toBe(false);

    mockAuthenticateAsync.mockRejectedValueOnce(new Error('auth crashed'));
    expect(await authenticateWithBiometrics('Unlock', 'Cancel')).toBe(false);
  });

  it('bypasses lock when biometricLockEnabled is false', async () => {
    await render(
      withSafeArea(
        createElement(
          AppLockGate,
          null,
          createElement(Text, { testID: 'protected-child' }, 'Private Content')
        )
      )
    );

    expect(screen.getByTestId('protected-child')).toBeTruthy();
    expect(screen.queryByTestId('app-lock-screen')).toBeNull();
  });

  it('locks on launch, shows error on failure, unlocks on success, and re-locks on background', async () => {
    let appStateListener: ((state: AppStateStatus) => void) | undefined;
    const addListenerSpy = jest
      .spyOn(AppState, 'addEventListener')
      .mockImplementation((_type, handler) => {
        appStateListener = handler;
        return { remove: jest.fn() };
      });

    useAppStore.getState().setBiometricLockEnabled(true);

    await render(
      withSafeArea(
        createElement(
          AppLockGate,
          null,
          createElement(Text, { testID: 'protected-child' }, 'Private Content')
        )
      )
    );

    expect(screen.getByTestId('app-lock-screen')).toBeTruthy();
    expect(screen.queryByTestId('protected-child')).toBeNull();

    // Failed biometric attempt stays locked and surfaces error message
    mockAuthenticateAsync.mockResolvedValueOnce({ success: false, error: 'user_cancel' });
    await fireEvent.press(screen.getByTestId('app-lock-unlock'));
    await waitFor(() => {
      expect(screen.getByTestId('app-lock-error')).toBeTruthy();
    });
    expect(screen.queryByTestId('protected-child')).toBeNull();

    // Successful biometric attempt unlocks children
    mockAuthenticateAsync.mockResolvedValueOnce({ success: true });
    await fireEvent.press(screen.getByTestId('app-lock-unlock'));
    await waitFor(() => {
      expect(screen.getByTestId('protected-child')).toBeTruthy();
    });
    expect(screen.queryByTestId('app-lock-screen')).toBeNull();

    // Backgrounding re-locks immediately
    await act(async () => {
      appStateListener?.('background');
    });
    expect(screen.getByTestId('app-lock-screen')).toBeTruthy();
    expect(screen.queryByTestId('protected-child')).toBeNull();

    addListenerSpy.mockRestore();
  });
});

describe('AES-256-GCM encrypted photo storage adapter', () => {
  it('delegates camera:// simulator uris to localPhotoStorageAdapter', async () => {
    const path = await expoEncryptedPhotoStorageAdapter.saveEncryptedPhoto(
      'draft-1',
      'hairline_front',
      'camera://hairline_front'
    );
    expect(path).toBe('app-private://encrypted-photos/draft-1/hairline_front.enc');
    expect(await expoEncryptedPhotoStorageAdapter.readDecryptedPhotoDataUri(path)).toBeNull();
  });

  it('encrypts source photo bytes on disk, deletes plaintext source, decrypts back to JPEG data URI, and wipes directory', async () => {
    const plainBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6]);
    const tempPhoto = new File(Paths.cache, 'temp-camera.jpg');
    tempPhoto.create({ overwrite: true });
    await tempPhoto.write(plainBytes);
    expect(tempPhoto.exists).toBe(true);

    const encryptedUri = await expoEncryptedPhotoStorageAdapter.saveEncryptedPhoto(
      'session:2026/12',
      'hairline_front',
      tempPhoto.uri
    );

    // Source temp file removed and encrypted file exists inside private_photos
    expect(tempPhoto.exists).toBe(false);
    expect(encryptedUri).toContain('private_photos/session_2026_12_hairline_front.enc');

    const storedKey = mockSecureStoreMap.get(PHOTO_KEY_STORAGE_KEY);
    expect(storedKey).toBeDefined();
    expect(isValidHexKey(storedKey!.value)).toBe(true);
    expect(storedKey!.options).toEqual({
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });

    const encryptedFile = new File(encryptedUri);
    expect(encryptedFile.exists).toBe(true);
    const cipherBytes = await encryptedFile.bytes();
    expect(Buffer.from(cipherBytes).equals(Buffer.from(plainBytes))).toBe(false);

    // Decrypts cleanly back to exact JPEG data URI
    const dataUri = await expoEncryptedPhotoStorageAdapter.readDecryptedPhotoDataUri(encryptedUri);
    const expectedBase64 = Buffer.from(plainBytes).toString('base64');
    expect(dataUri).toBe(`data:image/jpeg;base64,${expectedBase64}`);

    // Tampered ciphertext returns null rather than throwing
    const tampered = new Uint8Array(cipherBytes);
    const lastIdx = tampered.length - 1;
    tampered[lastIdx] = (tampered[lastIdx] ?? 0) ^ 0xff;
    await encryptedFile.write(tampered);
    expect(
      await expoEncryptedPhotoStorageAdapter.readDecryptedPhotoDataUri(encryptedUri)
    ).toBeNull();

    // Missing key returns null
    mockSecureStoreMap.delete(PHOTO_KEY_STORAGE_KEY);
    expect(
      await expoEncryptedPhotoStorageAdapter.readDecryptedPhotoDataUri(encryptedUri)
    ).toBeNull();

    // deleteAllPhotos removes the private_photos directory
    await expoEncryptedPhotoStorageAdapter.deleteAllPhotos();
    const privateDir = new Directory(Paths.document, 'private_photos');
    expect(privateDir.exists).toBe(false);
  });

  it('falls back safely when native crypto or file reads fail', async () => {
    const missingUri = 'file:///mock/cache/does-not-exist.jpg';
    const fallback = await expoEncryptedPhotoStorageAdapter.saveEncryptedPhoto(
      'draft-fallback',
      'crown_top',
      missingUri
    );
    expect(fallback).toBe('app-private://encrypted-photos/draft-fallback/crown_top.enc');
    expect(
      await expoEncryptedPhotoStorageAdapter.readDecryptedPhotoDataUri('file:///mock/missing.enc')
    ).toBeNull();
    expect(await expoEncryptedPhotoStorageAdapter.readDecryptedPhotoDataUri('')).toBeNull();
  });
});

describe('GuidedCameraModal and PhotosScreen integration', () => {
  it('mounts CameraView only when visible and permission is granted, supports ghost toggle, flip, and capture', async () => {
    const onCapture = jest.fn();
    const onClose = jest.fn();

    // When visible=false, neither permission card nor CameraView mounts
    const closedView = await render(
      withSafeArea(
        createElement(GuidedCameraModal, {
          visible: false,
          viewLabel: 'Front hairline',
          ghostUri: null,
          onCapture,
          onClose,
        })
      )
    );
    expect(closedView.queryByTestId('camera-preview')).toBeNull();
    expect(closedView.queryByTestId('camera-permission-card')).toBeNull();
    await closedView.unmount();

    // When visible=true and permission denied, shows permission card + fallback
    await render(
      withSafeArea(
        createElement(GuidedCameraModal, {
          visible: true,
          viewId: 'hairline_front',
          viewLabel: 'Front hairline',
          ghostUri: 'data:image/jpeg;base64,AAAA',
          onCapture,
          onClose,
        })
      )
    );
    expect(screen.getByTestId('camera-permission-card')).toBeTruthy();
    expect(screen.queryByTestId('camera-preview')).toBeNull();

    // Simulator fallback works even when camera permission is denied
    await fireEvent.press(screen.getByTestId('camera-simulator-fallback'));
    expect(onCapture).toHaveBeenCalledWith('camera://hairline_front');

    // Grant permission -> CameraView mounts with ghost overlay
    await fireEvent.press(screen.getByTestId('camera-grant-permission'));
    await waitFor(() => {
      expect(screen.getByTestId('camera-preview')).toBeTruthy();
    });
    expect(screen.getByTestId('camera-ghost-overlay')).toBeTruthy();

    // Toggle ghost overlay off and back on
    await fireEvent.press(screen.getByTestId('camera-ghost-toggle'));
    expect(screen.queryByTestId('camera-ghost-overlay')).toBeNull();
    await fireEvent.press(screen.getByTestId('camera-ghost-toggle'));
    expect(screen.getByTestId('camera-ghost-overlay')).toBeTruthy();

    // Flip camera facing
    expect(screen.getByTestId('camera-preview').props.accessibilityLabel).toBe('back');
    await fireEvent.press(screen.getByTestId('camera-flip'));
    expect(screen.getByTestId('camera-preview').props.accessibilityLabel).toBe('front');

    // Capture live photo
    await fireEvent.press(screen.getByTestId('camera-capture'));
    await waitFor(() => {
      expect(onCapture).toHaveBeenCalledWith('file:///mock/cache/temp-camera.jpg');
    });

    await fireEvent.press(screen.getByTestId('camera-close'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('wires encrypted photo storage, ghost overlay loading, and decrypted Image previews in PhotosScreen', async () => {
    expect(getPhotoStorageAdapter()).toBe(expoEncryptedPhotoStorageAdapter);

    // Seed an earlier encrypted photo on disk and in the store
    const prevTemp = new File(Paths.cache, 'prev-front.jpg');
    prevTemp.create({ overwrite: true });
    await prevTemp.write(new Uint8Array([10, 20, 30, 40]));
    const prevEncUri = await expoEncryptedPhotoStorageAdapter.saveEncryptedPhoto(
      'prev-session',
      'hairline_front',
      prevTemp.uri
    );
    useAppStore
      .getState()
      .createPhotoSession(
        [{ viewId: 'hairline_front', encryptedFilePath: prevEncUri }],
        'Earlier baseline',
        '2026-11-01'
      );

    // Prepare a fresh camera temp photo for live capture
    mockCameraPermissionGranted = true;
    const nextTemp = new File(Paths.cache, 'temp-camera.jpg');
    nextTemp.create({ overwrite: true });
    await nextTemp.write(new Uint8Array([50, 60, 70, 80]));

    await render(withSafeArea(createElement(PhotosScreen)));
    expect(screen.getByText(/^Encrypted on this device/)).toBeTruthy();

    // Switch to capture tab and open live camera for hairline_front
    await fireEvent.press(screen.getByTestId('photos-mode-tabs-capture'));
    await fireEvent.press(screen.getByTestId('photo-open-camera-hairline_front'));

    // Ghost overlay from previous session decrypts and renders
    await waitFor(() => {
      expect(screen.getByTestId('camera-ghost-overlay')).toBeTruthy();
    });
    expect(screen.getByTestId('camera-ghost-overlay').props.source.uri).toMatch(
      /^data:image\/jpeg;base64,/
    );

    // Capture new photo -> closes modal, encrypts file, and renders decrypted Image preview
    await fireEvent.press(screen.getByTestId('camera-capture'));
    await waitFor(() => {
      expect(screen.queryByTestId('camera-preview')).toBeNull();
    });
    await waitFor(() => {
      const preview = screen.getByTestId('photo-preview-hairline_front');
      expect(preview.props.source?.uri).toMatch(/^data:image\/jpeg;base64,/);
    });

    // Save session and verify comparison preview also decrypts both earlier & later photos
    await fireEvent.press(screen.getByTestId('photo-save-session'));
    await fireEvent.press(screen.getByTestId('photos-mode-tabs-compare'));
    await waitFor(() => {
      expect(screen.getByTestId('photos-compare-earlier').props.source?.uri).toMatch(
        /^data:image\/jpeg;base64,/
      );
      expect(screen.getByTestId('photos-compare-later').props.source?.uri).toMatch(
        /^data:image\/jpeg;base64,/
      );
    });
  });
});
