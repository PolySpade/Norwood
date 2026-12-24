/** Profile controls for the encrypted full backup (all data plus photos). */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, TextInput, View } from 'react-native';
import { create } from 'zustand';

import { toLocalDate } from '@/db/helpers';
import { CautionCard, Chip, PillButton, Text } from '@/ui/components';
import { Download, ShieldCheck } from '@/ui/icons';
import { useTheme } from '@/ui/theme';

import {
  createFullBackup,
  formatRecoveryCode,
  getOrCreateRecoveryCode,
  pickAndRestoreFullBackup,
  type CreateFullBackupResult,
  type RestoreFullBackupResult,
} from './fullBackup';

type Outcome =
  | { kind: 'create'; result: CreateFullBackupResult }
  | { kind: 'restore'; result: RestoreFullBackupResult };

/**
 * Kept outside the component: the file picker sends the app to the background,
 * where the app lock unmounts every screen while the restore keeps running.
 */
export const useFullBackupRun = create<{
  busy: boolean;
  progress: { done: number; total: number } | null;
  outcome: Outcome | null;
}>(() => ({ busy: false, progress: null, outcome: null }));

async function run(task: () => Promise<Outcome>): Promise<void> {
  if (useFullBackupRun.getState().busy) return;
  useFullBackupRun.setState({ busy: true, progress: null, outcome: null });
  let outcome: Outcome | null = null;
  try {
    outcome = await task();
  } finally {
    useFullBackupRun.setState({ busy: false, progress: null, outcome });
  }
}

const onProgress = (done: number, total: number) =>
  useFullBackupRun.setState({ progress: { done, total } });

export function FullBackupControls() {
  const theme = useTheme();
  const { t } = useTranslation();
  const { busy, progress, outcome } = useFullBackupRun();
  const [panel, setPanel] = useState<'create' | 'restore' | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [codeSaved, setCodeSaved] = useState(false);
  const [codeError, setCodeError] = useState(false);
  const [codeInput, setCodeInput] = useState('');

  // Needs the native file system and secure storage.
  if (Platform.OS === 'web') return null;

  const openPanel = (next: 'create' | 'restore') => {
    const target = panel === next ? null : next;
    setPanel(target);
    setCodeSaved(false);
    setCodeError(false);
    useFullBackupRun.setState({ outcome: null });
    if (target !== 'create') return;
    getOrCreateRecoveryCode().then(setCode, () => setCodeError(true));
  };

  const outcomeMessage = (): { text: string; good: boolean } | null => {
    if (!outcome) return null;
    const { result } = outcome;
    if (!result.ok) {
      switch (result.reason) {
        case 'canceled':
          return null;
        case 'invalid_code':
          return { text: t('profile.fullBackup.invalidCode'), good: false };
        case 'wrong_code':
          return { text: t('profile.fullBackup.wrongCode'), good: false };
        case 'not_a_backup':
          return { text: t('profile.fullBackup.notABackup'), good: false };
        case 'damaged':
          return { text: t('profile.fullBackup.damaged'), good: false };
        default:
          return {
            text:
              outcome.kind === 'create'
                ? t('profile.fullBackup.createFailed')
                : t('profile.fullBackup.restoreFailed'),
            good: false,
          };
      }
    }
    if (outcome.kind === 'create' && outcome.result.ok && !outcome.result.shared) {
      return { text: t('profile.fullBackup.shareUnavailable'), good: false };
    }
    const done =
      outcome.kind === 'create'
        ? t('profile.fullBackup.created', { photos: result.photos })
        : t('profile.fullBackup.restored', { photos: result.photos });
    return result.missingPhotos > 0
      ? {
          text: `${done} ${t('profile.fullBackup.missingPhotos', { missing: result.missingPhotos })}`,
          good: false,
        }
      : { text: done, good: true };
  };
  const message = outcomeMessage();

  const panelStyle = {
    gap: theme.spacing.s8,
    padding: theme.spacing.s12,
    borderRadius: theme.radius.inner,
    backgroundColor: theme.colors.bgCardRaised,
  };

  return (
    <View testID="full-backup" style={{ gap: theme.spacing.s8 }}>
      <Text variant="label" tone="secondary">
        {t('profile.fullBackup.title')}
      </Text>
      <Text variant="caption" tone="secondary">
        {t('profile.fullBackup.body')}
      </Text>

      <PillButton
        testID="full-backup-open-create"
        variant="secondary"
        leadingIcon={ShieldCheck}
        label={t('profile.fullBackup.openCreate')}
        disabled={busy}
        onPress={() => openPanel('create')}
      />
      {panel === 'create' ? (
        <View style={panelStyle}>
          {codeError ? (
            <Text variant="caption" tone="caution">
              {t('profile.fullBackup.createFailed')}
            </Text>
          ) : null}
          {code ? (
            <>
              <Text variant="label" tone="secondary">
                {t('profile.fullBackup.codeLabel')}
              </Text>
              <Text testID="full-backup-code" variant="bodyStrong" selectable>
                {formatRecoveryCode(code)}
              </Text>
              <Text variant="caption" tone="caution">
                {t('profile.fullBackup.codeWarning')}
              </Text>
              <Chip
                testID="full-backup-code-saved"
                label={t('profile.fullBackup.codeSaved')}
                selected={codeSaved}
                onPress={() => setCodeSaved((saved) => !saved)}
              />
              <PillButton
                testID="full-backup-create"
                label={t('profile.fullBackup.create')}
                disabled={!codeSaved}
                busy={busy}
                onPress={() =>
                  void run(async () => ({
                    kind: 'create',
                    result: await createFullBackup(
                      toLocalDate(new Date()),
                      t('profile.fullBackup.title'),
                      onProgress
                    ),
                  }))
                }
              />
            </>
          ) : null}
        </View>
      ) : null}

      <PillButton
        testID="full-backup-open-restore"
        variant="secondary"
        leadingIcon={Download}
        label={t('profile.fullBackup.openRestore')}
        disabled={busy}
        onPress={() => openPanel('restore')}
      />
      {panel === 'restore' ? (
        <View style={panelStyle}>
          <CautionCard
            title={t('profile.fullBackup.replaceTitle')}
            body={t('profile.fullBackup.replaceBody')}
          />
          <TextInput
            testID="full-backup-code-input"
            value={codeInput}
            onChangeText={setCodeInput}
            autoCapitalize="characters"
            autoCorrect={false}
            autoComplete="off"
            accessibilityLabel={t('profile.fullBackup.codeLabel')}
            placeholder={t('profile.fullBackup.codeLabel')}
            placeholderTextColor={theme.colors.textSecondary}
            style={{
              backgroundColor: theme.colors.bgBase,
              color: theme.colors.textPrimary,
              padding: theme.spacing.s12,
              borderRadius: theme.radius.inner,
              minHeight: theme.minTouchTarget,
            }}
          />
          <PillButton
            testID="full-backup-restore"
            label={t('profile.fullBackup.restore')}
            disabled={codeInput.trim() === ''}
            busy={busy}
            onPress={() =>
              void run(async () => ({
                kind: 'restore',
                result: await pickAndRestoreFullBackup(codeInput, onProgress),
              }))
            }
          />
        </View>
      ) : null}

      {busy ? (
        <Text testID="full-backup-progress" variant="caption" tone="secondary">
          {progress
            ? t('profile.fullBackup.progress', {
                current: progress.done + 1,
                total: progress.total,
              })
            : t('profile.fullBackup.working')}
        </Text>
      ) : null}
      {message ? (
        <Text
          testID="full-backup-status"
          variant="caption"
          tone={message.good ? 'accent' : 'caution'}>
          {message.text}
        </Text>
      ) : null}
    </View>
  );
}
