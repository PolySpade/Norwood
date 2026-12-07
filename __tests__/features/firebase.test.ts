/**
 * @jest-environment node
 *
 * Tests for the Firebase backend integration:
 * - Config reader (analytics-free, safe when unconfigured)
 * - Client-side AES-256-GCM + PBKDF2 E2EE backup encryption/decryption
 * - Strict cloud backup opt-in gate (configured + signed in + RA 10173 consent + paid tier)
 * - Encrypted upload/restore/delete round trip (ciphertext-only persistence)
 * - Remote content delivery & review-flag overrides via Firestore transport
 */
import {
  clearContentOverride,
  getBundledContent,
  getContentVersion,
  isEntryHidden,
  setRemoteFlagOverrides,
} from '@/content';
import { initialAppSnapshot, useAppStore } from '@/data/appStore';
import { createEntitlements } from '@/features/entitlements/entitlements';
import {
  decryptBackupPayload,
  deleteAllCloudUserData,
  downloadAndDecryptBackup,
  encryptBackupPayload,
  evaluateCloudBackupGate,
  isFirebaseConfigured,
  readFirebaseConfig,
  syncRemoteContentAndFlags,
  uploadEncryptedBackup,
  type BackupPersistenceAdapter,
  type StoredBackupRecord,
} from '@/firebase';

beforeEach(() => {
  useAppStore.setState(initialAppSnapshot());
  clearContentOverride();
  setRemoteFlagOverrides({});
});

afterEach(() => {
  clearContentOverride();
  setRemoteFlagOverrides({});
});

describe('Firebase configuration', () => {
  it('stays disabled during testing phase unless EXPO_PUBLIC_ENABLE_FIREBASE=true', () => {
    expect(readFirebaseConfig({})).toBeNull();
    expect(isFirebaseConfigured({})).toBe(false);

    // Even when credentials exist, Firebase stays OFF until explicitly enabled.
    const credsOnly = {
      EXPO_PUBLIC_FIREBASE_API_KEY: 'key-123',
      EXPO_PUBLIC_FIREBASE_PROJECT_ID: 'norwood-app',
      EXPO_PUBLIC_FIREBASE_APP_ID: '1:123:web:abc',
    };
    expect(readFirebaseConfig(credsOnly)).toBeNull();
    expect(isFirebaseConfigured(credsOnly)).toBe(false);
  });

  it('reads required public config when enabled and never includes analytics measurementId', () => {
    const enabledEnv = {
      EXPO_PUBLIC_ENABLE_FIREBASE: 'true',
      EXPO_PUBLIC_FIREBASE_API_KEY: 'key-123',
      EXPO_PUBLIC_FIREBASE_PROJECT_ID: 'norwood-app',
      EXPO_PUBLIC_FIREBASE_APP_ID: '1:123:web:abc',
    };
    const cfg = readFirebaseConfig(enabledEnv);
    expect(cfg).toEqual({
      apiKey: 'key-123',
      authDomain: 'norwood-app.firebaseapp.com',
      projectId: 'norwood-app',
      storageBucket: 'norwood-app.firebasestorage.app',
      messagingSenderId: '',
      appId: '1:123:web:abc',
    });
    expect(isFirebaseConfigured(enabledEnv)).toBe(true);
  });
});

describe('Client-side E2EE backup crypto', () => {
  it('encrypts and decrypts payloads with AES-256-GCM and rejects wrong passphrase or tampering', async () => {
    const secretJson = JSON.stringify({ note: 'private scalp log', hair: 'oily' });
    const envelope = await encryptBackupPayload(secretJson, 'correct-horse-battery', 10_000);

    expect(envelope.v).toBe(1);
    expect(envelope.alg).toBe('AES-256-GCM');
    expect(envelope.ciphertext).not.toContain('private scalp log');

    const decrypted = await decryptBackupPayload(envelope, 'correct-horse-battery');
    expect(decrypted).toBe(secretJson);

    await expect(decryptBackupPayload(envelope, 'wrong-passphrase')).rejects.toThrow();

    const tampered = { ...envelope, ciphertext: `${envelope.ciphertext.slice(0, -4)}AAAA` };
    await expect(decryptBackupPayload(tampered, 'correct-horse-battery')).rejects.toThrow();
  });

  it('rejects passphrases shorter than 8 characters', async () => {
    await expect(encryptBackupPayload('{}', 'short')).rejects.toThrow(/8 characters/);
  });
});

describe('Cloud backup opt-in gate and encrypted sync round trip', () => {
  function createMemoryAdapter() {
    const store = new Map<string, StoredBackupRecord>();
    const adapter: BackupPersistenceAdapter = {
      async writeBackup(uid, record) {
        store.set(uid, record);
      },
      async readBackup(uid) {
        return store.get(uid) ?? null;
      },
      async deleteBackupAndPhotos(uid) {
        store.delete(uid);
      },
      async uploadEncryptedPhotoBlob(uid, sessionId, viewId) {
        return `users/${uid}/photos/${sessionId}/${viewId}.enc`;
      },
    };
    return { store, adapter };
  }

  it('blocks backup unless configured, signed in, consented, and on paid tier', () => {
    const paid = createEntitlements('paid');
    const free = createEntitlements('free');

    expect(
      evaluateCloudBackupGate({
        configured: false,
        uid: 'u1',
        cloudBackupConsentGranted: true,
        entitlements: paid,
      })
    ).toEqual({ allowed: false, reason: 'not_configured' });

    expect(
      evaluateCloudBackupGate({
        configured: true,
        uid: null,
        cloudBackupConsentGranted: true,
        entitlements: paid,
      })
    ).toEqual({ allowed: false, reason: 'not_signed_in' });

    expect(
      evaluateCloudBackupGate({
        configured: true,
        uid: 'u1',
        cloudBackupConsentGranted: false,
        entitlements: paid,
      })
    ).toEqual({ allowed: false, reason: 'consent_required' });

    expect(
      evaluateCloudBackupGate({
        configured: true,
        uid: 'u1',
        cloudBackupConsentGranted: true,
        entitlements: free,
      })
    ).toEqual({ allowed: false, reason: 'paid_plan_required' });

    expect(
      evaluateCloudBackupGate({
        configured: true,
        uid: 'u1',
        cloudBackupConsentGranted: true,
        entitlements: paid,
      })
    ).toEqual({ allowed: true });
  });

  it('uploads opaque ciphertext, restores snapshot into store, and deletes cloud data', async () => {
    const { store, adapter } = createMemoryAdapter();
    const gate = {
      configured: true,
      uid: 'user-42',
      cloudBackupConsentGranted: true,
      entitlements: createEntitlements('paid'),
    };

    useAppStore.getState().addSideEffect({ note: 'Mild scalp tingling' });
    const snapshot = useAppStore.getState().exportSnapshot();

    const uploaded = await uploadEncryptedBackup(gate, snapshot, 'my-secret-passphrase', adapter);
    expect(uploaded.ok).toBe(true);

    // Stored Firestore document must contain ciphertext only — never plaintext health notes
    const rawStored = JSON.stringify(store.get('user-42'));
    expect(rawStored).not.toContain('Mild scalp tingling');

    // Wipe local store and restore from encrypted Firebase backup
    useAppStore.getState().deleteAllUserData();
    expect(useAppStore.getState().sideEffects).toHaveLength(0);

    const restored = await downloadAndDecryptBackup(gate, 'my-secret-passphrase', adapter);
    expect(restored.ok).toBe(true);
    if (restored.ok) {
      useAppStore.getState().restoreSnapshot(restored.snapshot);
    }
    expect(useAppStore.getState().sideEffects[0]?.note).toBe('Mild scalp tingling');

    // RA 10173 cloud erasure removes stored backup
    const deleted = await deleteAllCloudUserData('user-42', adapter);
    expect(deleted.ok).toBe(true);
    expect(store.has('user-42')).toBe(false);
  });
});

describe('Firebase remote content delivery and review-flag overrides', () => {
  it('applies valid newer content and remote review-flag overrides from Firestore transport', async () => {
    const bundled = getBundledContent();
    const newerDoc = structuredClone(bundled);
    newerDoc.meta.version = '1.1.0';

    const tractionBefore = bundled.hair_loss_types.find((t) => t.id === 'traction')!;
    expect(isEntryHidden(tractionBefore)).toBe(true);

    const summary = await syncRemoteContentAndFlags({
      async fetchLatestContentDoc() {
        return newerDoc;
      },
      async fetchReviewFlagOverrides() {
        return { 'hair_loss_types:traction:needs_source': 'cleared' };
      },
    });

    expect(summary.content).toEqual({ accepted: true, version: '1.1.0' });
    expect(getContentVersion()).toBe('1.1.0');
    expect(summary.flagsApplied).toContain('hair_loss_types:traction:needs_source');
  });

  it('rejects malformed or older content and keeps bundled content intact when offline', async () => {
    const summary = await syncRemoteContentAndFlags({
      async fetchLatestContentDoc() {
        return { meta: { version: '0.1.0' } };
      },
      async fetchReviewFlagOverrides() {
        throw new Error('offline');
      },
    });
    expect(summary.content.accepted).toBe(false);
    expect(getContentVersion()).toBe(getBundledContent().meta.version);
    expect(summary.flagsApplied).toEqual([]);
  });
});
