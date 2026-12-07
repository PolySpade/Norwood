/**
 * Optional Firebase Authentication (master prompt section 10 & 12).
 *
 * The app is local-first and fully usable with no account. An optional account
 * enables opt-in end-to-end encrypted cloud backup and subscription restore.
 * In-app account deletion supports Philippine DPA (RA 10173).
 */
import {
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth';

import { getFirebaseAuth } from './config';

export interface AuthAccount {
  uid: string;
  email: string | null;
}

export type AuthActionResult =
  | { ok: true; account: AuthAccount }
  | { ok: false; reason: 'not_configured' | 'invalid_input' | 'auth_error'; message: string };

function toAccount(user: User): AuthAccount {
  return { uid: user.uid, email: user.email };
}

export function getCurrentFirebaseAccount(): AuthAccount | null {
  const auth = getFirebaseAuth();
  if (!auth?.currentUser) return null;
  return toAccount(auth.currentUser);
}

export function subscribeFirebaseAuth(listener: (account: AuthAccount | null) => void): () => void {
  const auth = getFirebaseAuth();
  if (!auth) {
    listener(null);
    return () => {};
  }
  return onAuthStateChanged(auth, (user) => {
    listener(user ? toAccount(user) : null);
  });
}

export async function signUpWithEmail(email: string, password: string): Promise<AuthActionResult> {
  const auth = getFirebaseAuth();
  if (!auth) {
    return {
      ok: false,
      reason: 'not_configured',
      message: 'Firebase is not configured in this build.',
    };
  }
  const cleanEmail = email.trim();
  if (!cleanEmail || password.length < 8) {
    return {
      ok: false,
      reason: 'invalid_input',
      message: 'Enter an email address and a password of at least 8 characters.',
    };
  }
  try {
    const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
    return { ok: true, account: toAccount(cred.user) };
  } catch (err) {
    return {
      ok: false,
      reason: 'auth_error',
      message: err instanceof Error ? err.message : 'Sign-up failed.',
    };
  }
}

export async function signInWithEmail(email: string, password: string): Promise<AuthActionResult> {
  const auth = getFirebaseAuth();
  if (!auth) {
    return {
      ok: false,
      reason: 'not_configured',
      message: 'Firebase is not configured in this build.',
    };
  }
  const cleanEmail = email.trim();
  if (!cleanEmail || !password) {
    return {
      ok: false,
      reason: 'invalid_input',
      message: 'Enter your email address and password.',
    };
  }
  try {
    const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
    return { ok: true, account: toAccount(cred.user) };
  } catch (err) {
    return {
      ok: false,
      reason: 'auth_error',
      message: err instanceof Error ? err.message : 'Sign-in failed.',
    };
  }
}

export async function signOutAccount(): Promise<void> {
  const auth = getFirebaseAuth();
  if (!auth) return;
  await signOut(auth);
}

/** Delete the currently signed-in Firebase Auth account (RA 10173 right to erasure). */
export async function deleteCurrentFirebaseAccount(): Promise<{ ok: boolean; message?: string }> {
  const auth = getFirebaseAuth();
  if (!auth?.currentUser) {
    return { ok: true };
  }
  try {
    await deleteUser(auth.currentUser);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Could not delete account.',
    };
  }
}
