/**
 * Firebase JS SDK initialization (Auth, Firestore, Storage).
 *
 * Rules:
 * - Local-first: Firebase is completely optional. When `EXPO_PUBLIC_FIREBASE_*`
 *   vars are not set, `isFirebaseConfigured()` returns `false` and the app runs
 *   offline with zero errors.
 * - Privacy & App Store 5.1.3: NEVER import `firebase/analytics` or pass a
 *   `measurementId`. No advertising or behavioral tracking SDKs are included.
 * - Recommended region for Philippines launch: `asia-southeast1` (Singapore).
 */
import { getApp, getApps, initializeApp, type FirebaseApp, type FirebaseOptions } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { getStorage, type FirebaseStorage } from 'firebase/storage';

export interface FirebaseEnvConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

/**
 * Firebase stays disabled by default during local SQLite testing.
 * Set `EXPO_PUBLIC_ENABLE_FIREBASE=true` alongside Firebase credentials to
 * enable optional cloud backup and remote content updates.
 */
export function readFirebaseConfig(
  env: Readonly<Record<string, string | undefined>> = process.env
): FirebaseEnvConfig | null {
  if (env.EXPO_PUBLIC_ENABLE_FIREBASE?.trim().toLowerCase() !== 'true') {
    return null;
  }

  const apiKey = env.EXPO_PUBLIC_FIREBASE_API_KEY?.trim();
  const authDomain = env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim();
  const projectId = env.EXPO_PUBLIC_FIREBASE_PROJECT_ID?.trim();
  const storageBucket = env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim();
  const messagingSenderId = env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID?.trim();
  const appId = env.EXPO_PUBLIC_FIREBASE_APP_ID?.trim();

  if (!apiKey || !projectId || !appId) {
    return null;
  }

  return {
    apiKey,
    authDomain: authDomain || `${projectId}.firebaseapp.com`,
    projectId,
    storageBucket: storageBucket || `${projectId}.firebasestorage.app`,
    messagingSenderId: messagingSenderId || '',
    appId,
  };
}

export function isFirebaseConfigured(
  env: Readonly<Record<string, string | undefined>> = process.env
): boolean {
  return readFirebaseConfig(env) !== null;
}

export function getFirebaseApp(): FirebaseApp | null {
  if (getApps().length > 0) {
    return getApp();
  }
  const config = readFirebaseConfig();
  if (!config) return null;
  const options: FirebaseOptions = {
    apiKey: config.apiKey,
    authDomain: config.authDomain,
    projectId: config.projectId,
    storageBucket: config.storageBucket,
    messagingSenderId: config.messagingSenderId,
    appId: config.appId,
  };
  return initializeApp(options);
}

export function getFirebaseAuth(): Auth | null {
  const app = getFirebaseApp();
  return app ? getAuth(app) : null;
}

export function getFirebaseDb(): Firestore | null {
  const app = getFirebaseApp();
  return app ? getFirestore(app) : null;
}

export function getFirebaseStorage(): FirebaseStorage | null {
  const app = getFirebaseApp();
  return app ? getStorage(app) : null;
}
