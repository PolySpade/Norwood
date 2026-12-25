import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useAppStore, type RefillReminderItem } from '@/data/appStore';
import { toLocalDate } from '@/db/helpers';
import { getNotificationAdapter } from '@/features/habits/reminders';
import { useScheduleText } from '@/features/treatments/scheduleText';
import {
  computeRefillStatus,
  REFILL_CADENCE_PRESETS,
  type RefillCadencePreset,
} from '@/features/treatments/refillLogic';
import {
  Chip,
  IconButton,
  ListRow,
  NotMedicalAdviceFooter,
  PillButton,
  Screen,
  SectionCard,
  Text,
  TextField,
} from '@/ui/components';
import { useFormat } from '@/ui/format';
import { Check, FileText, Package, Pill, Plus, Trash2 } from '@/ui/icons';
import { useTheme } from '@/ui/theme';

export default function TreatmentsIndexScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { t } = useTranslation();
  const format = useFormat();
  const scheduleText = useScheduleText();
  const today = toLocalDate(new Date());

  const treatments = useAppStore((s) => s.treatments).filter((tr) => tr.endedAt === null);
  const sideEffectsCount = useAppStore((s) => s.sideEffects.length);
  const refillReminders = useAppStore((s) => s.refillReminders);
  const addRefillReminder = useAppStore((s) => s.addRefillReminder);
  const markRefillRestocked = useAppStore((s) => s.markRefillRestocked);
  const removeRefillReminder = useAppStore((s) => s.removeRefillReminder);

  const [refillName, setRefillName] = useState('');
  const [cadenceDays, setCadenceDays] = useState<RefillCadencePreset>(30);
  const [refillFormOpen, setRefillFormOpen] = useState(false);
  const [restockedNotice, setRestockedNotice] = useState(false);

  const handleAddRefill = () => {
    const trimmed = refillName.trim();
    if (!trimmed) return;
    const item = addRefillReminder({
      name: trimmed,
      cadenceDays,
      lastRestockedDate: today,
    });
    const status = computeRefillStatus(item, today);
    void getNotificationAdapter().scheduleRefillReminder(item.id, item.name, status.nextDueDate);
    setRefillName('');
    setRefillFormOpen(false);
    setRestockedNotice(false);
  };

  const handleMarkRestocked = (item: RefillReminderItem) => {
    markRefillRestocked(item.id, today);
    const nextStatus = computeRefillStatus(
      { lastRestockedDate: today, cadenceDays: item.cadenceDays },
      today
    );
    void getNotificationAdapter().scheduleRefillReminder(item.id, item.name, nextStatus.nextDueDate);
    setRestockedNotice(true);
  };

  return (
    <Screen testID="treatments-index-screen" edges={['left', 'right', 'bottom']}>
      <Text variant="title">{t('treatments.title')}</Text>

      <SectionCard title={t('treatments.activeTitle')}>
        {treatments.length === 0 ? (
          <Text tone="secondary">{t('treatments.empty')}</Text>
        ) : (
          <View style={{ gap: theme.spacing.s8 }}>
            {treatments.map((tr) => (
              <ListRow
                key={tr.id}
                testID={`treatment-row-${tr.id}`}
                icon={Pill}
                title={tr.name}
                caption={
                  tr.paused
                    ? t('treatments.pausedLabel', { schedule: scheduleText(tr.schedule) })
                    : scheduleText(tr.schedule)
                }
                onPress={() =>
                  router.push({ pathname: '/treatments/[id]', params: { id: tr.id } })
                }
              />
            ))}
          </View>
        )}
        <PillButton
          testID="treatments-add-button"
          leadingIcon={Plus}
          label={t('treatments.addTitle')}
          onPress={() => router.push('/treatments/add')}
        />
      </SectionCard>

      <SectionCard testID="treatments-refills-card" title={t('treatments.refills.title')}>
        {restockedNotice ? (
          <Text testID="refill-restocked-notice" variant="caption" tone="accent">
            {t('treatments.refills.restockedToday')}
          </Text>
        ) : null}

        {refillReminders.length === 0 ? (
          <Text tone="secondary">{t('treatments.refills.empty')}</Text>
        ) : (
          <View style={{ gap: theme.spacing.s12 }}>
            {refillReminders.map((item) => {
              const status = computeRefillStatus(item, today);
              const statusLabel =
                status.daysRemaining === 0
                  ? t('treatments.refills.dueToday')
                  : status.daysRemaining < 0
                    ? t('treatments.refills.overdueDays', {
                        days: Math.abs(status.daysRemaining),
                      })
                    : t('treatments.refills.dueInDays', { days: status.daysRemaining });

              return (
                <View
                  key={item.id}
                  testID={`refill-item-${item.id}`}
                  style={{ gap: theme.spacing.s8 }}>
                  <ListRow
                    icon={Package}
                    title={item.name}
                    caption={`${statusLabel} · ${format.day(status.nextDueDate)}`}
                  />
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s8 }}>
                    <PillButton
                      testID={`refill-restock-${item.id}`}
                      variant="secondary"
                      leadingIcon={Check}
                      label={t('treatments.refills.markRestocked')}
                      style={{ flex: 1 }}
                      onPress={() => handleMarkRestocked(item)}
                    />
                    <IconButton
                      testID={`refill-delete-${item.id}`}
                      icon={Trash2}
                      accessibilityLabel={t('common.remove')}
                      onPress={() => removeRefillReminder(item.id)}
                    />
                  </View>
                </View>
              );
            })}
          </View>
        )}
        {refillFormOpen ? (
          <>
            <TextField
              testID="refill-name-input"
              value={refillName}
              onChangeText={setRefillName}
              placeholder={t('treatments.refills.namePlaceholder')}
            />
            <Text variant="label" tone="secondary">
              {t('treatments.refills.cadenceDaysLabel')}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.s8 }}>
              {REFILL_CADENCE_PRESETS.map((days) => (
                <Chip
                  key={days}
                  testID={`refill-cadence-${days}`}
                  label={t('treatments.refills.cadenceDaysOption', { days })}
                  selected={cadenceDays === days}
                  onPress={() => setCadenceDays(days)}
                />
              ))}
            </View>
            <PillButton
              testID="refill-add-button"
              label={t('common.save')}
              disabled={!refillName.trim()}
              onPress={handleAddRefill}
            />
            <PillButton
              testID="refill-cancel"
              variant="secondary"
              label={t('common.cancel')}
              onPress={() => setRefillFormOpen(false)}
            />
          </>
        ) : (
          <PillButton
            testID="refill-open-form"
            variant="secondary"
            leadingIcon={Plus}
            label={t('treatments.refills.addRefill')}
            onPress={() => setRefillFormOpen(true)}
          />
        )}
      </SectionCard>

      <SectionCard>
        <ListRow
          testID="treatments-open-side-effects"
          icon={FileText}
          title={t('treatments.sideEffectLog')}
          caption={t('treatments.sideEffectCount', { count: sideEffectsCount })}
          onPress={() => router.push('/treatments/side-effects')}
        />
      </SectionCard>

      <NotMedicalAdviceFooter />
    </Screen>
  );
}
