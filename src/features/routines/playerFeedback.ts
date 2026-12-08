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

export async function activateSessionKeepAwake(tag: string): Promise<void> {
  try {
    await KeepAwake.activateKeepAwakeAsync(tag);
  } catch {
    // Non-fatal in simulators/tests
  }
}

export function deactivateSessionKeepAwake(tag: string): void {
  try {
    KeepAwake.deactivateKeepAwake(tag);
  } catch {
    // Non-fatal in simulators/tests
  }
}
