/**
 * Device biometric / passcode lock helpers using `expo-local-authentication`.
 */
import * as LocalAuthentication from 'expo-local-authentication';

/** Returns true when biometric hardware exists and at least one credential is enrolled. */
export async function checkBiometricSupport(): Promise<boolean> {
  try {
    const [hasHardware, isEnrolled] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
    ]);
    return Boolean(hasHardware && isEnrolled);
  } catch {
    return false;
  }
}

/**
 * Prompts the user for biometric authentication (with device passcode fallback).
 * Returns `false` if canceled, failed, or unavailable.
 */
export async function authenticateWithBiometrics(
  promptMessage: string,
  cancelLabel: string
): Promise<boolean> {
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: promptMessage || 'Unlock',
      cancelLabel: cancelLabel || 'Cancel',
      disableDeviceFallback: false,
    });
    return Boolean(result?.success);
  } catch {
    return false;
  }
}
