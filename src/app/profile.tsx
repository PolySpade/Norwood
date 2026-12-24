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
import { AssessmentStageSvg } from '@/features/assessment/HairlineDiagramSvg';
import {
  ASSESSMENT_ANSWER_KEYS,
  formatAssessmentStageLabel,
  formatPatternCode,
  readSavedAssessment,
} from '@/features/assessment/norwoodAssessment';
import {
  getBillingAdapter,
  type BillingProduct,
} from '@/features/entitlements/entitlements';
import { syncSubscriptionTier } from '@/features/entitlements/subscriptionSync';
import {
  ensureNotificationPermissions,
  syncAppNotifications,
} from '@/features/habits/expoNotifications';
import { getNotificationAdapter } from '@/features/habits/reminders';
import { addDays } from '@/features/habits/streaks';
import { evaluateHairProfileEffects } from '@/features/hairProfile/hairProfileEffects';
import {
  appleHealthKitProvider,
  buildSampleHealthSummaries,
  getHealthProvider,
  healthConnectProvider,
  type HealthDataProvider,
} from '@/features/health/providers';
import { getPhotoStorageAdapter } from '@/features/photos/photoLogic';
import {
  authenticateWithBiometrics,
  checkBiometricSupport,
} from '@/features/privacy/biometricLock';
import { forgetRecoveryCode } from '@/features/privacy/fullBackup';
import { FullBackupControls } from '@/features/privacy/FullBackupControls';
import {
  exportAndShareJsonBackup,
  parseBackupSnapshotJson,
  pickJsonBackupFileText,
} from '@/features/privacy/localBackup';
import { applyLanguagePreference } from '@/i18n';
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
import {
  Bell,
  ClipboardCheck,
  Download,
  Globe,
  HeartPulse,
  Shield,
  ShieldCheck,
  Trash2,
  User,
} from '@/ui/icons';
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

const CONSENT_PURPOSES: { id: ConsentPurpose; key: 'local' | 'photo' | 'wearable' }[] = [
  { id: 'local_health_data', key: 'local' },
  { id: 'photo_storage', key: 'photo' },
  { id: 'wearable_sync', key: 'wearable' },
];

const LANGUAGE_OPTIONS: { id: LanguagePreference; labelKey: 'system' | 'en' | 'fil' }[] = [
  { id: 'system', labelKey: 'system' },
  { id: 'en', labelKey: 'en' },
  { id: 'fil', labelKey: 'fil' },
];

/** Opened from the Today header. The root stack supplies the back button. */
const QUIET_START_OPTIONS = ['20:00', '21:00', '22:00', '23:00'] as const;
const QUIET_END_OPTIONS = ['05:00', '06:00', '07:00', '08:00'] as const;

export default function ProfileScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { t } = useTranslation();
  const content = getContent();

  const hairProfile = useAppStore((s) => s.hairProfile);
  const setHairProfile = useAppStore((s) => s.setHairProfile);
  const habits = useAppStore((s) => s.habits);
  const treatments = useAppStore((s) => s.treatments);
  const treatmentLogs = useAppStore((s) => s.treatmentLogs);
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
  const getConsentStatus = useAppStore((s) => s.getConsentStatus);
  const recordConsent = useAppStore((s) => s.recordConsent);
  const withdrawConsent = useAppStore((s) => s.withdrawConsent);
  const exportAllDataJson = useAppStore((s) => s.exportAllDataJson);
  const restoreSnapshot = useAppStore((s) => s.restoreSnapshot);
  const deleteAllUserData = useAppStore((s) => s.deleteAllUserData);

  const flagOverrides = useStore(reviewFlagStore, (s) => s.overrides);
  const reviewFlags = listReviewFlags();
  const encryptionStatus = getDatabaseEncryptionStatus();

  const [editingHair, setEditingHair] = useState(false);
  const [exportStatus, setExportStatus] = useState<{ bytes: number; shared: boolean } | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importPasteText, setImportPasteText] = useState('');
  const [importStatus, setImportStatus] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletedNotice, setDeletedNotice] = useState(false);
  const [biometricMessage, setBiometricMessage] = useState<string | null>(null);
  const [notificationNotice, setNotificationNotice] = useState<string | null>(null);
  const [sampleLoadedNotice, setSampleLoadedNotice] = useState(false);
  const [wearableNotice, setWearableNotice] = useState<string | null>(null);
  const [billingAvailable, setBillingAvailable] = useState(false);
  const [billingProducts, setBillingProducts] = useState<BillingProduct[]>([]);
  const [billingNotice, setBillingNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const adapter = getBillingAdapter();
    void adapter
      .isAvailable()
      .then(async (available) => {
        if (!available || cancelled) return;
        void syncSubscriptionTier();
        const products = await adapter.getProducts();
        if (cancelled) return;
        setBillingAvailable(true);
        setBillingProducts(products);
      })
      .catch(() => {
        // Billing stays marked unavailable when the store is unreachable.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleConnectWearable = async (provider: HealthDataProvider) => {
    setWearableNotice(null);
    const status = await provider.requestReadPermissions();
    if (!status.ok) {
      if (status.reason === 'requires_dev_build') {
        setWearableNotice(t('profile.wearableRequiresDevBuild'));
      } else if (status.reason === 'denied') {
        setWearableNotice(t('profile.wearableDenied'));
      } else {
        setWearableNotice(t('profile.wearableUnavailable'));
      }
      return;
    }
    recordConsent('wearable_sync', true);
    setConnectedHealthProvider(provider.id);
    const today = toLocalDate(new Date());
    const summaries = await provider.fetchDailySummaries(addDays(today, -13), today);
    if (summaries.length > 0) {
      upsertHealthSummaries(summaries);
    }
    setWearableNotice(t('profile.wearableSynced', { count: summaries.length }));
  };

  const handleSyncWearable = async () => {
    if (!connectedHealthProvider) return;
    setWearableNotice(null);
    const provider = getHealthProvider(connectedHealthProvider);
    const today = toLocalDate(new Date());
    const summaries = await provider.fetchDailySummaries(addDays(today, -13), today);
    if (summaries.length > 0) {
      upsertHealthSummaries(summaries);
    }
    setWearableNotice(t('profile.wearableSynced', { count: summaries.length }));
  };

  const handleDisconnectWearable = async () => {
    setWearableNotice(null);
    if (connectedHealthProvider) {
      await getHealthProvider(connectedHealthProvider).disconnect();
    }
    disconnectAndDeleteHealthData();
  };

  const handlePurchaseProduct = async (productId: string) => {
    setBillingNotice(null);
    const res = await getBillingAdapter().purchase(productId);
    if (res.ok) {
      setSubscriptionTier(res.tier);
      setBillingNotice(
        res.tier === 'paid' ? t('profile.billingUpdatedPaid') : t('profile.billingUpdatedFree')
      );
      return;
    }
    if (res.reason === 'cancelled') {
      setBillingNotice(t('profile.billingCancelled'));
      return;
    }
    setBillingNotice(t('profile.billingError'));
  };

  const handleRestorePurchases = async () => {
    setBillingNotice(null);
    const res = await getBillingAdapter().restorePurchases();
    if (res.ok) {
      setSubscriptionTier(res.tier);
      setBillingNotice(
        res.tier === 'paid' ? t('profile.billingUpdatedPaid') : t('profile.billingUpdatedFree')
      );
      return;
    }
    setBillingNotice(t('profile.billingError'));
  };

  const profileEffects = useMemo(
    () => evaluateHairProfileEffects(hairProfile.answers),
    [hairProfile.answers]
  );
  const savedAssessment = useMemo(
    () => readSavedAssessment(hairProfile.answers),
    [hairProfile.answers]
  );
  const questions = visible(content.hair_profile.questions);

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

  const consentTitle = (key: 'local' | 'photo' | 'wearable') => {
    if (key === 'local') return t('onboarding.consent.localTitle');
    if (key === 'photo') return t('onboarding.consent.photoTitle');
    return t('onboarding.consent.wearableTitle');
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
      treatmentLogs,
      refillReminders,
      notificationSettings,
      missionNudgeTitle: t('missions.reminder.notification'),
    });
    setNotificationNotice(t('profile.notifications.syncedNotice', { count }));
  };

  const visibleHairAnswerEntries = useMemo(
    () =>
      Object.entries(hairProfile.answers).filter(
        ([k]) => !ASSESSMENT_ANSWER_KEYS.has(k)
      ),
    [hairProfile.answers]
  );

  const handleExportJson = async () => {
    const res = await exportAndShareJsonBackup(
      exportAllDataJson(),
      toLocalDate(new Date()),
      t('profile.exportData')
    );
    if (res.ok) {
      setExportStatus({ bytes: res.bytes, shared: res.shared });
    }
  };

  const applyImportedJson = (rawText: string) => {
    const parsed = parseBackupSnapshotJson(rawText);
    if (!parsed.ok) {
      setImportStatus({
        kind: 'error',
        message:
          parsed.reason === 'empty'
            ? t('profile.importEmpty')
            : t('profile.importInvalid'),
      });
      return;
    }
    // The plan belongs to the store account, so a backup never changes it.
    restoreSnapshot({ ...parsed.snapshot, subscriptionTier });
    setImportPasteText('');
    setImportStatus({ kind: 'success', message: t('profile.importSuccess') });
  };

  const handlePickImportFile = async () => {
    setImportStatus(null);
    const picked = await pickJsonBackupFileText();
    if (!picked.ok) {
      if (picked.reason === 'canceled') return;
      setImportStatus({
        kind: 'error',
        message: t('profile.importUnavailable'),
      });
      return;
    }
    applyImportedJson(picked.text);
  };

  return (
    <Screen testID="profile-screen" edges={['left', 'right', 'bottom']}>
      <Text variant="title">{t('screens.profile.title')}</Text>

      {/* Hairline & Norwood Assessment summary */}
      <SectionCard testID="profile-assessment" title={t('assessment.title')}>
        {savedAssessment ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s12 }}>
            <AssessmentStageSvg assessment={savedAssessment} size={68} selected />
            <View style={{ flex: 1, gap: theme.spacing.s4 }}>
              <Text variant="bodyStrong">
                {t('assessment.cardSummaryWithScale', {
                  pattern: formatPatternCode(savedAssessment.pattern),
                  stageLabel: formatAssessmentStageLabel(savedAssessment),
                })}
              </Text>
              {savedAssessment.assessedAt ? (
                <Text variant="caption" tone="secondary">
                  {t('assessment.assessedOn', { date: savedAssessment.assessedAt })}
                </Text>
              ) : null}
            </View>
          </View>
        ) : (
          <Text tone="secondary">{t('assessment.notAssessedYet')}</Text>
        )}
        <PillButton
          testID="profile-open-assessment"
          variant="secondary"
          leadingIcon={ClipboardCheck}
          label={
            savedAssessment ? t('assessment.updateAssessment') : t('assessment.startAssessment')
          }
          onPress={() => router.push('/assessment')}
        />
      </SectionCard>

      {/* My Hair Profile (4.1) */}
      <SectionCard testID="profile-my-hair" title={t('profile.myHairTitle')}>
        {visibleHairAnswerEntries.length === 0 ? (
          <Text tone="secondary">{t('profile.myHairEmpty')}</Text>
        ) : (
          <View style={{ gap: theme.spacing.s4 }}>
            {visibleHairAnswerEntries.map(([k, v]) => (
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
        <Text variant="label" tone="secondary">
          {t('profile.quietHoursStartLabel')}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.s8 }}>
          {QUIET_START_OPTIONS.map((time) => (
            <Chip
              key={time}
              testID={`profile-quiet-start-${time}`}
              label={time}
              selected={notificationSettings.quietHoursStart === time}
              onPress={() => updateNotificationSettings({ quietHoursStart: time })}
            />
          ))}
        </View>
        <Text variant="label" tone="secondary">
          {t('profile.quietHoursEndLabel')}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.s8 }}>
          {QUIET_END_OPTIONS.map((time) => (
            <Chip
              key={time}
              testID={`profile-quiet-end-${time}`}
              label={time}
              selected={notificationSettings.quietHoursEnd === time}
              onPress={() => updateNotificationSettings({ quietHoursEnd: time })}
            />
          ))}
        </View>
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
        <Text variant="caption" tone="secondary">
          {t('profile.wearableDisclosure')}
        </Text>
        <Text tone="secondary">
          {connectedHealthProvider
            ? t('profile.wearableConnected', { provider: connectedHealthProvider })
            : t('profile.wearableDisconnected')}
        </Text>
        <PillButton
          testID="profile-connect-healthkit"
          variant="secondary"
          leadingIcon={HeartPulse}
          label={t('profile.connectHealthKit')}
          onPress={() => void handleConnectWearable(appleHealthKitProvider)}
        />
        <PillButton
          testID="profile-connect-healthconnect"
          variant="secondary"
          leadingIcon={HeartPulse}
          label={t('profile.connectHealthConnect')}
          onPress={() => void handleConnectWearable(healthConnectProvider)}
        />
        {connectedHealthProvider ? (
          <>
            <PillButton
              testID="profile-sync-wearable"
              variant="secondary"
              leadingIcon={HeartPulse}
              label={t('profile.syncWearableNow')}
              onPress={() => void handleSyncWearable()}
            />
            <PillButton
              testID="profile-disconnect-wearable"
              variant="secondary"
              leadingIcon={Trash2}
              label={t('profile.disconnectWearable')}
              onPress={() => void handleDisconnectWearable()}
            />
          </>
        ) : null}
        {wearableNotice ? (
          <Text testID="profile-wearable-notice" variant="caption" tone="secondary">
            {wearableNotice}
          </Text>
        ) : null}
      </SectionCard>

      {/* Local Storage & Bundled Content Version */}
      <SectionCard testID="profile-storage" title={t('profile.storage.title')}>
        <Text tone="secondary">{t('profile.storage.subtitle')}</Text>
        <Text variant="label" tone="secondary">
          {t('profile.storage.contentTitle')}
        </Text>
        <Text variant="caption" tone="secondary">
          {t('profile.storage.contentVersion', { version: getContentVersion() })}
        </Text>
      </SectionCard>

      {/* Plan & Entitlements (Section 10) */}
      <SectionCard testID="profile-plan" title={t('profile.planTitle')}>
        <Text variant="bodyStrong">
          {subscriptionTier === 'paid' ? t('profile.tierPaid') : t('profile.tierFree')}
        </Text>
        {billingAvailable ? (
          <>
            {billingProducts.map((product) => (
              <PillButton
                key={product.id}
                testID={`profile-buy-${product.id}`}
                variant="secondary"
                label={t('profile.billingPurchaseButton', {
                  title: product.title,
                  price: product.localizedPrice,
                })}
                onPress={() => void handlePurchaseProduct(product.id)}
              />
            ))}
            <PillButton
              testID="profile-restore-purchases"
              variant="secondary"
              label={t('profile.billingRestore')}
              onPress={() => void handleRestorePurchases()}
            />
          </>
        ) : __DEV__ ? (
          <PillButton
            testID="profile-toggle-tier"
            variant="secondary"
            label={t('profile.switchTierDemo')}
            onPress={() => setSubscriptionTier(subscriptionTier === 'paid' ? 'free' : 'paid')}
          />
        ) : (
          <Text testID="profile-billing-unavailable" variant="caption" tone="secondary">
            {t('profile.billingUnavailable')}
          </Text>
        )}
        {billingNotice ? (
          <Text testID="profile-billing-notice" variant="caption" tone="secondary">
            {billingNotice}
          </Text>
        ) : null}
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

        <FullBackupControls />

        <PillButton
          testID="profile-export-json"
          variant="secondary"
          leadingIcon={Download}
          label={t('profile.exportData')}
          onPress={() => void handleExportJson()}
        />
        <Text testID="profile-export-photos-note" variant="caption" tone="secondary">
          {t('profile.exportPhotosNote')}
        </Text>
        {exportStatus !== null ? (
          <Text variant="caption" tone="accent">
            {exportStatus.shared
              ? t('profile.exportShared', { bytes: exportStatus.bytes })
              : t('profile.exportDone', { bytes: exportStatus.bytes })}
          </Text>
        ) : null}

        <PillButton
          testID="profile-import-json"
          variant="secondary"
          leadingIcon={Download}
          label={t('profile.importData')}
          onPress={() => {
            setImportOpen((open) => !open);
            setImportStatus(null);
          }}
        />
        {importOpen ? (
          <View
            testID="profile-import-panel"
            style={{
              gap: theme.spacing.s8,
              padding: theme.spacing.s12,
              borderRadius: theme.radius.inner,
              backgroundColor: theme.colors.bgCardRaised,
            }}>
            <Text variant="caption" tone="secondary">
              {t('profile.importHint')}
            </Text>
            <PillButton
              testID="profile-import-pick-file"
              variant="secondary"
              label={t('profile.importPickFile')}
              onPress={() => void handlePickImportFile()}
            />
            <TextInput
              testID="profile-import-paste-input"
              value={importPasteText}
              onChangeText={setImportPasteText}
              multiline
              placeholder={t('profile.importPastePlaceholder')}
              placeholderTextColor={theme.colors.textSecondary}
              style={{
                backgroundColor: theme.colors.bgBase,
                color: theme.colors.textPrimary,
                padding: theme.spacing.s12,
                borderRadius: theme.radius.inner,
                minHeight: 84,
              }}
            />
            <PillButton
              testID="profile-import-paste-apply"
              label={t('profile.importRestorePaste')}
              onPress={() => applyImportedJson(importPasteText)}
            />
            {importStatus ? (
              <Text
                testID="profile-import-status"
                variant="caption"
                tone={importStatus.kind === 'success' ? 'accent' : 'caution'}>
                {importStatus.message}
              </Text>
            ) : null}
          </View>
        ) : null}

        <PillButton
          testID="profile-delete-all"
          variant="secondary"
          leadingIcon={Trash2}
          label={t('profile.deleteAll')}
          onPress={() => {
            setConfirmDeleteOpen(true);
            setDeletedNotice(false);
          }}
        />
        {confirmDeleteOpen ? (
          <CautionCard
            testID="profile-delete-confirm-card"
            title={t('profile.deleteConfirmTitle')}
            body={t('profile.deleteConfirmBody')}>
            <View style={{ gap: theme.spacing.s8 }}>
              <PillButton
                testID="profile-delete-confirm"
                label={t('profile.deleteConfirmAction')}
                onPress={() => {
                  deleteAllUserData();
                  void getPhotoStorageAdapter().deleteAllPhotos();
                  void forgetRecoveryCode();
                  void getNotificationAdapter().cancelAll();
                  setConfirmDeleteOpen(false);
                  setDeletedNotice(true);
                }}
              />
              <PillButton
                testID="profile-delete-cancel"
                variant="secondary"
                label={t('common.cancel')}
                onPress={() => setConfirmDeleteOpen(false)}
              />
            </View>
          </CautionCard>
        ) : null}
        {deletedNotice ? (
          <CautionCard
            testID="profile-delete-done-card"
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
