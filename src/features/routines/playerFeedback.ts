/**
 * Shared haptic, keep-awake, and voice-cue wrappers (Expo SDK 58).
 *
 * All native calls are wrapped in try/catch so unit tests, simulators,
 * and web targets never throw when native modules are unavailable.
 */
import * as Haptics from 'expo-haptics';
import * as KeepAwake from 'expo-keep-awake';
import * as Speech from 'expo-speech';

export async function triggerStepHaptic(enabled: boolean): Promise<void> {
  if (!enabled) return;
  try {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  } catch {
    // Non-fatal in simulators/tests
  }
}

export async function triggerPulseHaptic(enabled: boolean): Promise<void> {
  if (!enabled) return;
  try {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  } catch {
    // Non-fatal in simulators/tests
  }
}

export async function triggerCompletionHaptic(enabled: boolean): Promise<void> {
  if (!enabled) return;
  try {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  } catch {
    // Non-fatal in simulators/tests
  }
}

export function speakCue(text: string, enabled: boolean, language?: string): void {
  if (!enabled || !text.trim()) return;
  try {
    Speech.stop();
    Speech.speak(text, language ? { language } : undefined);
  } catch {
    // Non-fatal in simulators/tests
  }
}

export function stopSpeech(): void {
  try {
    Speech.stop();
  } catch {
    // Non-fatal in simulators/tests
  }
}

/** Requests per tag run in order: releasing a lock still being taken is an error. */
const keepAwakeQueue = new Map<string, Promise<void>>();

function queueKeepAwake(tag: string, action: () => Promise<void>): Promise<void> {
  const next = (keepAwakeQueue.get(tag) ?? Promise.resolve()).then(action).catch(() => {
    // Non-fatal in simulators/tests
  });
  keepAwakeQueue.set(tag, next);
  return next;
}

export function activateSessionKeepAwake(tag: string): Promise<void> {
  return queueKeepAwake(tag, () => KeepAwake.activateKeepAwakeAsync(tag));
}

export function deactivateSessionKeepAwake(tag: string): void {
  void queueKeepAwake(tag, () => KeepAwake.deactivateKeepAwake(tag));
}
