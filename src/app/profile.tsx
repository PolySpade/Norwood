import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TextInput, View } from 'react-native';

import { getContent, getContentVersion, visible } from '@/content';
import { useAppStore, type ConsentPurpose } from '@/data/appStore';
import { galleryStrings } from '@/dev/gallery-strings';
import { createEntitlements } from '@/features/entitlements/entitlements';
import { evaluateHairProfileEffects } from '@/features/hairProfile/hairProfileEffects';
import { appleHealthKitProvider, healthConnectProvider } from '@/features/health/providers';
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
import { Bell, Download, HeartPulse, Shield, Trash2, User } from '@/ui/icons';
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

/** Opened from the Today header. The root stack supplies the back button. */
export default function ProfileScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { t } = useTranslation();
  const content = getContent();

  const hairProfile = useAppStore((s) => s.hairProfile);
  const setHairProfile = useAppStore((s) => s.setHairProfile);
  const notificationSettings = useAppStore((s) => s.notificationSettings);
  const updateNotificationSettings = useAppStore((s) => s.updateNotificationSettings);
  const connectedHealthProvider = useAppStore((s) => s.connectedHealthProvider);
  const setConnectedHealthProvider = useAppStore((s) => s.setConnectedHealthProvider);
  const disconnectAndDeleteHealthData = useAppStore((s) => s.disconnectAndDeleteHealthData);
  const subscriptionTier = useAppStore((s) => s.subscriptionTier);
  const setSubscriptionTier = useAppStore((s) => s.setSubscriptionTier);
  const consents = useAppStore((s) => s.consents);
  const getConsentStatus = useAppStore((s) => s.getConsentStatus);
  const recordConsent = useAppStore((s) => s.recordConsent);
  const withdrawConsent = useAppStore((s) => s.withdrawConsent);
  const exportSnapshot = useAppStore((s) => s.exportSnapshot);
  const restoreSnapshot = useAppStore((s) => s.restoreSnapshot);
  const exportAllDataJson = useAppStore((s) => s.exportAllDataJson);
  const deleteAllUserData = useAppStore((s) => s.deleteAllUserData);

  const entitlements = useMemo(() => createEntitlements(subscriptionTier), [subscriptionTier]);
  const firebaseReady = isFirebaseConfigured();

  const [editingHair, setEditingHair] = useState(false);
  const [exportBytes, setExportBytes] = useState<number | null>(null);
  const [deletedNotice, setDeletedNotice] = useState(false);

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

      {__DEV__ ? <DevGalleryLink /> : null}
      <NotMedicalAdviceFooter />
    </Screen>
  );
}
