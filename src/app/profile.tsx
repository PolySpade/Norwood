import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, TextInput, View } from 'react-native';
import { useStore } from 'zustand';

import {
  getContent,
  getContentVersion,
  listReviewFlags,
  reviewFlagStore,
  setRemoteFlagOverrides,
  visible,
} from '@/content';
import { useAppStore, type ConsentPurpose, type LanguagePreference } from '@/data/appStore';
import { getDatabaseEncryptionStatus } from '@/db/encryption';
import { toLocalDate } from '@/db/helpers';
import { galleryStrings } from '@/dev/gallery-strings';
import { createEntitlements } from '@/features/entitlements/entitlements';
import {
  ensureNotificationPermissions,
  syncAppNotifications,
} from '@/features/habits/expoNotifications';
import { getNotificationAdapter } from '@/features/habits/reminders';
import { evaluateHairProfileEffects } from '@/features/hairProfile/hairProfileEffects';
import {
  appleHealthKitProvider,
  buildSampleHealthSummaries,
  healthConnectProvider,
} from '@/features/health/providers';
import { getPhotoStorageAdapter } from '@/features/photos/photoLogic';
import {
  authenticateWithBiometrics,
  checkBiometricSupport,
} from '@/features/privacy/biometricLock';
import { applyLanguagePreference } from '@/i18n';
import {
  deleteAllCloudUserData,
  deleteCurrentFirebaseAccount,
  downloadAndDecryptBackup,
  isFirebaseConfigured,
  signInWithEmail,
  signOutAccount,
  signUpWithEmail,
  subscribeFirebaseAuth,
  syncRemoteContentAndFlags,
  uploadEncryptedBackup,
  type AuthAccount,
} from '@/firebase';
import {
  Badge,
  CautionCard,
  Chip,
  ListRow,
  NotMedicalAdviceFooter,
  PillButton,
  Screen,
  SectionCard,
  Text,
} from '@/ui/components';
import { Bell, Download, Globe, HeartPulse, Shield, ShieldCheck, Trash2, User } from '@/ui/icons';
import { useTheme } from '@/ui/theme';

/** Development builds only: the way into the Style gallery. */
function DevGalleryLink() {
  const router = useRouter();
  return (
    <PillButton
      testID="open-style-gallery"
      variant="secondary"
      label={galleryStrings.openGallery}
      onPress={() => router.push('/dev/gallery')}
    />
  );
}

const CONSENT_PURPOSES: { id: ConsentPurpose; key: 'local' | 'photo' | 'wearable' | 'cloud' }[] = [
  { id: 'local_health_data', key: 'local' },
  { id: 'photo_storage', key: 'photo' },
  { id: 'wearable_sync', key: 'wearable' },
  { id: 'cloud_backup', key: 'cloud' },
];

const LANGUAGE_OPTIONS: { id: LanguagePreference; labelKey: 'system' | 'en' | 'fil' }[] = [
  { id: 'system', labelKey: 'system' },
  { id: 'en', labelKey: 'en' },
  { id: 'fil', labelKey: 'fil' },
];

/** Opened from the Today header. The root stack supplies the back button. */
export default function ProfileScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { t } = useTranslation();
  const content = getContent();

  const hairProfile = useAppStore((s) => s.hairProfile);
  const setHairProfile = useAppStore((s) => s.setHairProfile);
  const habits = useAppStore((s) => s.habits);
  const treatments = useAppStore((s) => s.treatments);
  const refillReminders = useAppStore((s) => s.refillReminders);
  const notificationSettings = useAppStore((s) => s.notificationSettings);
  const updateNotificationSettings = useAppStore((s) => s.updateNotificationSettings);
  const connectedHealthProvider = useAppStore((s) => s.connectedHealthProvider);
  const setConnectedHealthProvider = useAppStore((s) => s.setConnectedHealthProvider);
  const upsertHealthSummaries = useAppStore((s) => s.upsertHealthSummaries);
  const disconnectAndDeleteHealthData = useAppStore((s) => s.disconnectAndDeleteHealthData);
  const subscriptionTier = useAppStore((s) => s.subscriptionTier);
  const setSubscriptionTier = useAppStore((s) => s.setSubscriptionTier);
  const biometricLockEnabled = useAppStore((s) => s.biometricLockEnabled);
  const setBiometricLockEnabled = useAppStore((s) => s.setBiometricLockEnabled);
  const language = useAppStore((s) => s.language);
  const setLanguage = useAppStore((s) => s.setLanguage);
  const consents = useAppStore((s) => s.consents);
  const getConsentStatus = useAppStore((s) => s.getConsentStatus);
  const recordConsent = useAppStore((s) => s.recordConsent);
  const withdrawConsent = useAppStore((s) => s.withdrawConsent);
  const exportSnapshot = useAppStore((s) => s.exportSnapshot);
  const restoreSnapshot = useAppStore((s) => s.restoreSnapshot);
  const exportAllDataJson = useAppStore((s) => s.exportAllDataJson);
  const deleteAllUserData = useAppStore((s) => s.deleteAllUserData);

  const flagOverrides = useStore(reviewFlagStore, (s) => s.overrides);
  const reviewFlags = listReviewFlags();
  const encryptionStatus = getDatabaseEncryptionStatus();

  const entitlements = useMemo(() => createEntitlements(subscriptionTier), [subscriptionTier]);
  const firebaseReady = isFirebaseConfigured();

  const [editingHair, setEditingHair] = useState(false);
  const [exportBytes, setExportBytes] = useState<number | null>(null);
  const [deletedNotice, setDeletedNotice] = useState(false);
  const [biometricMessage, setBiometricMessage] = useState<string | null>(null);
  const [notificationNotice, setNotificationNotice] = useState<string | null>(null);
  const [sampleLoadedNotice, setSampleLoadedNotice] = useState(false);

  // Optional Firebase account & E2EE backup state
  const [account, setAccount] = useState<AuthAccount | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [cloudStatus, setCloudStatus] = useState<string | null>(null);
  const [contentStatus, setContentStatus] = useState<string | null>(null);

  useEffect(() => subscribeFirebaseAuth(setAccount), []);

  const profileEffects = useMemo(
    () => evaluateHairProfileEffects(hairProfile.answers),
    [hairProfile.answers]
  );
  const questions = visible(content.hair_profile.questions);

  const cloudConsentGranted = useMemo(() => {
    void consents;
    return getConsentStatus('cloud_backup');
  }, [consents, getConsentStatus]);

  const inputStyle = {
    backgroundColor: theme.colors.bgCardRaised,
    color: theme.colors.textPrimary,
    padding: theme.spacing.s12,
    borderRadius: theme.radius.inner,
    minHeight: theme.minTouchTarget,
  };

  const toggleHairOption = (questionId: string, option: string, multi?: boolean) => {
    const current = hairProfile.answers[questionId];
    if (!multi) {
      setHairProfile({ answers: { ...hairProfile.answers, [questionId]: option } });
      return;
    }
    const arr = Array.isArray(current) ? current : current ? [current] : [];
    const next = arr.includes(option) ? arr.filter((x) => x !== option) : [...arr, option];
    setHairProfile({ answers: { ...hairProfile.answers, [questionId]: next } });
  };

  const consentTitle = (key: 'local' | 'photo' | 'wearable' | 'cloud') => {
    if (key === 'local') return t('onboarding.consent.localTitle');
    if (key === 'photo') return t('onboarding.consent.photoTitle');
    if (key === 'wearable') return t('onboarding.consent.wearableTitle');
    return t('profile.cloud.consentLabel');
  };

  const handleSignIn = async () => {
    setCloudStatus(null);
    const res = await signInWithEmail(email, password);
    if (!res.ok) setCloudStatus(res.message);
    else setPassword('');
  };

  const handleSignUp = async () => {
    setCloudStatus(null);
    const res = await signUpWithEmail(email, password);
    if (!res.ok) setCloudStatus(res.message);
    else setPassword('');
  };

  const handleBackupNow = async () => {
    setCloudStatus(null);
    const res = await uploadEncryptedBackup(
      {
        configured: firebaseReady,
        uid: account?.uid ?? null,
        cloudBackupConsentGranted: cloudConsentGranted,
        entitlements,
      },
      exportSnapshot(),
      passphrase
    );
    setCloudStatus(res.ok ? t('profile.cloud.backupSuccess') : res.message);
  };

  const handleRestoreNow = async () => {
    setCloudStatus(null);
    const res = await downloadAndDecryptBackup(
      {
        configured: firebaseReady,
        uid: account?.uid ?? null,
        cloudBackupConsentGranted: cloudConsentGranted,
        entitlements,
      },
      passphrase
    );
    if (res.ok) {
      restoreSnapshot(res.snapshot);
      setCloudStatus(t('profile.cloud.restoreSuccess'));
    } else {
      setCloudStatus(res.message);
    }
  };

  const handleDeleteCloudAndAccount = async () => {
    setCloudStatus(null);
    if (account) {
      await deleteAllCloudUserData(account.uid);
      await deleteCurrentFirebaseAccount();
    }
    withdrawConsent('cloud_backup');
    setCloudStatus(t('profile.cloud.cloudDeleted'));
  };

  const handleCheckContentUpdates = async () => {
    const summary = await syncRemoteContentAndFlags();
    if (summary.content.accepted) {
      setContentStatus(t('profile.cloud.contentUpdated', { version: summary.content.version }));
    } else {
      setContentStatus(t('profile.cloud.contentUpToDate'));
    }
  };

  const handleToggleBiometrics = async () => {
    setBiometricMessage(null);
    if (biometricLockEnabled) {
      setBiometricLockEnabled(false);
      return;
    }
    const supported = await checkBiometricSupport();
    if (!supported) {
      setBiometricMessage(t('profile.security.biometricUnavailable'));
      return;
    }
    const verified = await authenticateWithBiometrics(
      t('lock.authPrompt'),
      t('lock.cancelLabel')
    );
    if (verified) {
      setBiometricLockEnabled(true);
    } else {
      setBiometricMessage(t('lock.failed'));
    }
  };

  const handleSyncNotifications = async () => {
    setNotificationNotice(null);
    const granted = await ensureNotificationPermissions();
    if (!granted) {
      setNotificationNotice(t('profile.notifications.permissionDenied'));
      return;
    }
    const count = await syncAppNotifications({
      habits,
      treatments,
      refillReminders,
      notificationSettings,
    });
    setNotificationNotice(t('profile.notifications.syncedNotice', { count }));
  };

  return (
    <Screen testID="profile-screen" edges={['left', 'right', 'bottom']}>
      <Text variant="title">{t('screens.profile.title')}</Text>

      {/* My Hair Profile (4.1) */}
      <SectionCard testID="profile-my-hair" title={t('profile.myHairTitle')}>
        {Object.keys(hairProfile.answers).length === 0 ? (
          <Text tone="secondary">{t('profile.myHairEmpty')}</Text>
        ) : (
          <View style={{ gap: theme.spacing.s4 }}>
            {Object.entries(hairProfile.answers).map(([k, v]) => (
              <Text key={k} variant="caption">
                {k}: {Array.isArray(v) ? v.join(', ') : v}
              </Text>
            ))}
            {profileEffects.hasActiveEffects ? (
              <Badge label={t('common.basedOnHairProfile')} />
            ) : null}
          </View>
        )}

        <PillButton
          testID="profile-edit-hair"
          variant="secondary"
          leadingIcon={User}
          label={editingHair ? t('common.done') : t('common.edit')}
          onPress={() => setEditingHair((v) => !v)}
        />

        {editingHair ? (
          <View style={{ gap: theme.spacing.s12 }}>
            {questions.map((q) => {
              const current = hairProfile.answers[q.id];
              return (
                <View key={q.id} style={{ gap: theme.spacing.s8 }}>
                  <Text variant="label">{q.label}</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.s8 }}>
                    {q.options.map((opt) => {
                      const selected = Array.isArray(current)
                        ? current.includes(opt)
                        : current === opt;
                      return (
                        <Chip
                          key={opt}
                          label={opt.replace(/_/g, ' ')}
                          selected={selected}
                          onPress={() => toggleHairOption(q.id, opt, q.multi)}
                        />
                      );
                    })}
                  </View>
                </View>
              );
            })}
            <Text variant="label">{t('onboarding.hairProfile.sexTitle')}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.s8 }}>
              <Chip
                label={t('onboarding.hairProfile.sexFemale')}
                selected={hairProfile.sex === 'female'}
                onPress={() => setHairProfile({ sex: 'female' })}
              />
              <Chip
                label={t('onboarding.hairProfile.sexMale')}
                selected={hairProfile.sex === 'male'}
                onPress={() => setHairProfile({ sex: 'male' })}
              />
              <Chip
                label={t('onboarding.hairProfile.sexPreferNot')}
                selected={hairProfile.sex === 'prefer_not_to_say'}
                onPress={() => setHairProfile({ sex: 'prefer_not_to_say' })}
              />
            </View>
          </View>
        ) : null}
      </SectionCard>

      {/* Reminders & Quiet Hours (5.1) */}
      <SectionCard testID="profile-reminders" title={t('profile.remindersTitle')}>
        <ListRow
          icon={Bell}
          title={t('profile.quietHours', {
            start: notificationSettings.quietHoursStart,
            end: notificationSettings.quietHoursEnd,
          })}
        />
        <Chip
          testID="profile-daily-digest-toggle"
          label={t('profile.dailyDigest')}
          selected={notificationSettings.dailyDigestEnabled}
          onPress={() =>
            updateNotificationSettings({
              dailyDigestEnabled: !notificationSettings.dailyDigestEnabled,
            })
          }
        />
        <PillButton
          testID="profile-sync-notifications"
          variant="secondary"
          leadingIcon={Bell}
          label={t('profile.notifications.enableAndSync')}
          onPress={() => void handleSyncNotifications()}
        />
        {notificationNotice ? (
          <Text variant="caption" tone="accent">
            {notificationNotice}
          </Text>
        ) : null}
      </SectionCard>

      {/* Language (English / Filipino) */}
      <SectionCard testID="profile-language" title={t('profile.language.title')}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s8 }}>
          <Globe size={18} color={theme.colors.textSecondary} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.s8, flex: 1 }}>
            {LANGUAGE_OPTIONS.map((opt) => (
              <Chip
                key={opt.id}
                testID={`profile-language-${opt.id}`}
                label={
                  opt.labelKey === 'system'
                    ? t('profile.language.system')
                    : opt.labelKey === 'en'
                      ? t('profile.language.en')
                      : t('profile.language.fil')
                }
                selected={language === opt.id}
                onPress={() => {
                  setLanguage(opt.id);
                  applyLanguagePreference(opt.id);
                }}
              />
            ))}
          </View>
        </View>
      </SectionCard>

      {/* App Security & Storage */}
      <SectionCard testID="profile-security" title={t('profile.security.title')}>
        <ListRow
          icon={ShieldCheck}
          title={t('profile.security.biometricToggle')}
          caption={t('profile.security.biometricSubtitle')}
        />
        <Chip
          testID="profile-biometric-toggle"
          label={t('profile.security.biometricToggle')}
          selected={biometricLockEnabled}
          onPress={() => void handleToggleBiometrics()}
        />
        {biometricMessage ? (
          <Text variant="caption" tone="caution">
            {biometricMessage}
          </Text>
        ) : null}
        <Badge
          testID="profile-encryption-badge"
          tone={encryptionStatus.encrypted ? 'accent' : 'neutral'}
          label={
            encryptionStatus.encrypted && encryptionStatus.cipherVersion
              ? t('profile.security.encryptionActive', { version: encryptionStatus.cipherVersion })
              : t('profile.security.encryptionDevFallback')
          }
        />
      </SectionCard>

      {/* Wearable Connection (Section 8) */}
      <SectionCard testID="profile-wearable" title={t('profile.wearableTitle')}>
        <Text tone="secondary">
          {connectedHealthProvider
            ? t('profile.wearableConnected', { provider: connectedHealthProvider })
            : t('profile.wearableDisconnected')}
        </Text>
        <PillButton
          variant="secondary"
          leadingIcon={HeartPulse}
          label={t('profile.connectHealthKit')}
          onPress={async () => {
            await appleHealthKitProvider.requestReadPermissions();
            setConnectedHealthProvider('apple_healthkit');
          }}
        />
        <PillButton
          variant="secondary"
          leadingIcon={HeartPulse}
          label={t('profile.connectHealthConnect')}
          onPress={async () => {
            await healthConnectProvider.requestReadPermissions();
            setConnectedHealthProvider('health_connect');
          }}
        />
        {connectedHealthProvider ? (
          <PillButton
            testID="profile-disconnect-wearable"
            variant="secondary"
            leadingIcon={Trash2}
            label={t('profile.disconnectWearable')}
            onPress={disconnectAndDeleteHealthData}
          />
        ) : null}
      </SectionCard>

      {/* Optional Firebase Account & Encrypted Cloud Backup (Phase 12) */}
      <SectionCard testID="profile-firebase" title={t('profile.cloud.title')}>
        <Text tone="secondary">{t('profile.cloud.subtitle')}</Text>
        {!firebaseReady ? (
          <Text variant="caption" tone="secondary">
            {t('profile.cloud.notConfigured')}
          </Text>
        ) : account ? (
          <View style={{ gap: theme.spacing.s8 }}>
            <Badge label={t('profile.cloud.signedInAs', { email: account.email ?? account.uid })} />
            <Chip
              testID="profile-cloud-consent-toggle"
              label={t('profile.cloud.consentLabel')}
              selected={cloudConsentGranted}
              onPress={() =>
                cloudConsentGranted
                  ? withdrawConsent('cloud_backup')
                  : recordConsent('cloud_backup', true)
              }
            />
            <TextInput
              testID="profile-cloud-passphrase"
              value={passphrase}
              onChangeText={setPassphrase}
              secureTextEntry
              placeholder={t('profile.cloud.passphrasePlaceholder')}
              placeholderTextColor={theme.colors.textSecondary}
              style={inputStyle}
            />
            <PillButton
              testID="profile-cloud-backup"
              variant="secondary"
              label={t('profile.cloud.backupNow')}
              onPress={() => void handleBackupNow()}
            />
            <PillButton
              testID="profile-cloud-restore"
              variant="secondary"
              label={t('profile.cloud.restoreNow')}
              onPress={() => void handleRestoreNow()}
            />
            <PillButton
              variant="secondary"
              label={t('profile.cloud.signOut')}
              onPress={() => void signOutAccount()}
            />
            <PillButton
              testID="profile-cloud-delete"
              variant="secondary"
              leadingIcon={Trash2}
              label={t('profile.cloud.deleteCloudAndAccount')}
              onPress={() => void handleDeleteCloudAndAccount()}
            />
          </View>
        ) : (
          <View style={{ gap: theme.spacing.s8 }}>
            <TextInput
              testID="profile-auth-email"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              placeholder={t('profile.cloud.emailPlaceholder')}
              placeholderTextColor={theme.colors.textSecondary}
              style={inputStyle}
            />
            <TextInput
              testID="profile-auth-password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              placeholder={t('profile.cloud.passwordPlaceholder')}
              placeholderTextColor={theme.colors.textSecondary}
              style={inputStyle}
            />
            <PillButton
              testID="profile-auth-signin"
              variant="secondary"
              label={t('profile.cloud.signIn')}
              onPress={() => void handleSignIn()}
            />
            <PillButton
              testID="profile-auth-signup"
              variant="secondary"
              label={t('profile.cloud.createAccount')}
              onPress={() => void handleSignUp()}
            />
          </View>
        )}
        {cloudStatus ? (
          <Text variant="caption" tone="accent">
            {cloudStatus}
          </Text>
        ) : null}

        <Text variant="label" tone="secondary">
          {t('profile.cloud.contentTitle')}
        </Text>
        <Text variant="caption" tone="secondary">
          {t('profile.cloud.contentVersion', { version: getContentVersion() })}
        </Text>
        {firebaseReady ? (
          <PillButton
            testID="profile-check-content-updates"
            variant="secondary"
            label={t('profile.cloud.checkUpdates')}
            onPress={() => void handleCheckContentUpdates()}
          />
        ) : null}
        {contentStatus ? (
          <Text variant="caption" tone="secondary">
            {contentStatus}
          </Text>
        ) : null}
      </SectionCard>

      {/* Plan & Entitlements (Section 10) */}
      <SectionCard testID="profile-plan" title={t('profile.planTitle')}>
        <Text variant="bodyStrong">
          {subscriptionTier === 'paid' ? t('profile.tierPaid') : t('profile.tierFree')}
        </Text>
        <PillButton
          testID="profile-toggle-tier"
          variant="secondary"
          label={t('profile.switchTierDemo')}
          onPress={() => setSubscriptionTier(subscriptionTier === 'paid' ? 'free' : 'paid')}
        />
      </SectionCard>

      {/* Privacy & Data Controls — Philippine DPA RA 10173 (Section 9) */}
      <SectionCard testID="profile-privacy" title={t('profile.privacyTitle')}>
        <Text variant="label" tone="secondary">
          {t('profile.consentsTitle')}
        </Text>
        {CONSENT_PURPOSES.map((item) => {
          const granted = getConsentStatus(item.id);
          return (
            <ListRow
              key={item.id}
              icon={Shield}
              title={consentTitle(item.key)}
              caption={granted ? t('profile.withdraw') : t('profile.grant')}
              onPress={() =>
                granted ? withdrawConsent(item.id) : recordConsent(item.id, true)
              }
            />
          );
        })}

        <PillButton
          testID="profile-export-json"
          variant="secondary"
          leadingIcon={Download}
          label={t('profile.exportData')}
          onPress={() => {
            const json = exportAllDataJson();
            setExportBytes(json.length);
          }}
        />
        {exportBytes !== null ? (
          <Text variant="caption" tone="accent">
            {t('profile.exportDone', { bytes: exportBytes })}
          </Text>
        ) : null}

        <PillButton
          testID="profile-delete-all"
          variant="secondary"
          leadingIcon={Trash2}
          label={t('profile.deleteAll')}
          onPress={() => {
            deleteAllUserData();
            void getPhotoStorageAdapter().deleteAllPhotos();
            void getNotificationAdapter().cancelAll();
            setDeletedNotice(true);
          }}
        />
        {deletedNotice ? (
          <CautionCard
            title={t('profile.privacyTitle')}
            body={t('profile.deleteConfirm')}
          />
        ) : null}

        <PillButton
          testID="profile-rerun-onboarding"
          variant="secondary"
          label={t('profile.rerunOnboarding')}
          onPress={() => router.push('/(onboarding)')}
        />
      </SectionCard>

      {__DEV__ ? (
        <SectionCard testID="profile-dev-tools" title={t('profile.dev.title')}>
          <Text variant="label" tone="secondary">
            {t('profile.dev.reviewFlagsTitle')}
          </Text>
          <Text variant="caption" tone="secondary">
            {t('profile.dev.reviewFlagsHint')}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.s8 }}>
            {reviewFlags.map((hit) => {
              const isCleared = flagOverrides[hit.key] === 'cleared' || hit.status === 'cleared';
              return (
                <Chip
                  key={hit.key}
                  testID={`profile-dev-flag-${hit.key}`}
                  label={`${hit.key} (${
                    isCleared ? t('profile.dev.flagCleared') : t('profile.dev.flagHidden')
                  })`}
                  selected={isCleared}
                  onPress={() => {
                    setRemoteFlagOverrides({
                      ...flagOverrides,
                      [hit.key]: isCleared ? 'hidden' : 'cleared',
                    });
                  }}
                />
              );
            })}
          </View>
          <PillButton
            testID="profile-dev-reset-flags"
            variant="secondary"
            label={t('profile.dev.resetAllFlags')}
            onPress={() => setRemoteFlagOverrides({})}
          />

          <Text variant="label" tone="secondary">
            {t('profile.dev.wearableSampleTitle')}
          </Text>
          <PillButton
            testID="profile-dev-load-wearable"
            variant="secondary"
            leadingIcon={HeartPulse}
            label={t('profile.dev.loadSampleWearable')}
            onPress={() => {
              const provider = Platform.OS === 'ios' ? 'apple_healthkit' : 'health_connect';
              setConnectedHealthProvider(provider);
              upsertHealthSummaries(buildSampleHealthSummaries(provider, toLocalDate(new Date())));
              setSampleLoadedNotice(true);
            }}
          />
          {sampleLoadedNotice ? (
            <Text variant="caption" tone="accent">
              {t('profile.dev.sampleLoaded')}
            </Text>
          ) : null}

          <DevGalleryLink />
        </SectionCard>
      ) : null}
      <NotMedicalAdviceFooter />
    </Screen>
  );
}
