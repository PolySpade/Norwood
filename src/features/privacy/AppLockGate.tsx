/**
 * Biometric app lock gate.
 *
 * When `biometricLockEnabled` is active in `useAppStore`, masks all child screens
 * behind a calm lock screen on launch and whenever the app moves to the background.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, View } from 'react-native';

import { useAppStore } from '@/data/appStore';
import { PillButton, Screen, SectionCard, Text } from '@/ui/components';
import { Lock, ShieldCheck } from '@/ui/icons';
import { useTheme } from '@/ui/theme';

import { authenticateWithBiometrics } from './biometricLock';

export interface AppLockGateProps {
  children: ReactNode;
}

export function AppLockGate({ children }: AppLockGateProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const biometricLockEnabled = useAppStore((s) => s.biometricLockEnabled);

  const [locked, setLocked] = useState(true);
  const [authFailed, setAuthFailed] = useState(false);
  const [authenticating, setAuthenticating] = useState(false);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background') {
        setLocked(true);
        setAuthFailed(false);
      }
    });
    return () => {
      subscription.remove();
    };
  }, []);

  const isLocked = biometricLockEnabled && locked;

  const handleUnlock = async () => {
    if (authenticating) return;
    setAuthenticating(true);
    setAuthFailed(false);
    try {
      const ok = await authenticateWithBiometrics(t('lock.authPrompt'), t('lock.cancelLabel'));
      if (ok) {
        setLocked(false);
        setAuthFailed(false);
      } else {
        setAuthFailed(true);
      }
    } finally {
      setAuthenticating(false);
    }
  };

  if (!isLocked) {
    return children;
  }

  return (
    <Screen
      testID="app-lock-screen"
      scroll={false}
      edges={['top', 'left', 'right', 'bottom']}
      contentStyle={{ justifyContent: 'center' }}>
      <SectionCard>
        <View style={{ alignItems: 'center', gap: theme.spacing.s16 }}>
          <View
            style={{
              width: 64,
              height: 64,
              borderRadius: theme.radius.pill,
              backgroundColor: theme.colors.accentSoft,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <ShieldCheck size={32} strokeWidth={1.75} color={theme.colors.accentText} />
          </View>
          <Text variant="title" style={{ textAlign: 'center' }}>
            {t('lock.title')}
          </Text>
          <Text tone="secondary" style={{ textAlign: 'center' }}>
            {t('lock.subtitle')}
          </Text>
          {authFailed ? (
            <Text testID="app-lock-error" variant="caption" tone="caution" style={{ textAlign: 'center' }}>
              {t('lock.failed')}
            </Text>
          ) : null}
        </View>

        <PillButton
          testID="app-lock-unlock"
          leadingIcon={Lock}
          label={t('lock.unlockButton')}
          busy={authenticating}
          onPress={() => void handleUnlock()}
        />
      </SectionCard>
    </Screen>
  );
}
