/** Add, reschedule and take habits off the plan. Opened from Today. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, View } from 'react-native';

import { useAppStore } from '@/data/appStore';
import { listDatabaseHabitCatalog } from '@/features/habits/catalog';
import {
  Disclosure,
  ListRow,
  PillButton,
  Screen,
  SectionCard,
  Text,
  TextField,
  TimeStepper,
} from '@/ui/components';
import { useFormat } from '@/ui/format';
import { ListChecks, Plus, Trash2 } from '@/ui/icons';
import { useTheme } from '@/ui/theme';

const DEFAULT_TIME = '09:00';

export type HabitsSheetProps = { visible: boolean; onClose: () => void };

export function HabitsSheet({ visible, onClose }: HabitsSheetProps) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      {visible ? <HabitsSheetContent onClose={onClose} /> : null}
    </Modal>
  );
}

function HabitsSheetContent({ onClose }: { onClose: () => void }) {
  const theme = useTheme();
  const { t } = useTranslation();
  const format = useFormat();
  const habits = useAppStore((s) => s.habits);
  const addHabit = useAppStore((s) => s.addHabit);
  const setHabitTime = useAppStore((s) => s.setHabitTime);
  const setHabitArchived = useAppStore((s) => s.setHabitArchived);

  const [name, setName] = useState('');
  const [time, setTime] = useState(DEFAULT_TIME);

  const active = habits.filter((h) => !h.archived);
  const catalog = listDatabaseHabitCatalog().filter(
    (item) => !active.some((h) => h.sourceId === item.sourceId)
  );

  const addFromCatalog = (item: (typeof catalog)[number]) => {
    // A habit taken off the plan earlier comes back with its history.
    const previous = habits.find((h) => h.archived && h.sourceId === item.sourceId);
    if (previous) {
      setHabitArchived(previous.id, false);
      return;
    }
    addHabit({
      sourceKind: 'database',
      sourceCollection: item.collection,
      sourceId: item.sourceId,
      name: item.name,
      reminderEnabled: true,
    });
  };

  return (
    <Screen
      testID="add-habit-modal"
      edges={['top', 'left', 'right', 'bottom']}
      footer={
        <View style={{ paddingHorizontal: theme.layout.screenPadding, paddingVertical: theme.spacing.s8 }}>
          <PillButton testID="habits-done" label={t('common.done')} onPress={onClose} />
        </View>
      }>
      <Text variant="title">{t('today.habits.manageTitle')}</Text>

      {active.length > 0 ? (
        <SectionCard testID="habits-active" title={t('today.habits.yours')}>
          <View style={{ gap: theme.spacing.s8 }}>
            {active.map((habit) => (
              <Disclosure
                key={habit.id}
                testID={`habit-edit-${habit.id}`}
                title={habit.name}
                caption={format.clock(habit.timeOfDay ?? DEFAULT_TIME)}>
                <TimeStepper
                  testID={`habit-time-${habit.id}`}
                  label={t('today.habits.timeLabel')}
                  value={habit.timeOfDay ?? DEFAULT_TIME}
                  onChange={(next) => setHabitTime(habit.id, next)}
                />
                <PillButton
                  testID={`habit-remove-${habit.id}`}
                  variant="secondary"
                  leadingIcon={Trash2}
                  label={t('today.habits.removeFromPlan')}
                  onPress={() => setHabitArchived(habit.id, true)}
                />
                <Text variant="caption" tone="secondary">
                  {t('today.habits.removeHint')}
                </Text>
              </Disclosure>
            ))}
          </View>
        </SectionCard>
      ) : null}

      <SectionCard title={t('today.habits.customHabit')}>
        <TextField
          testID="custom-habit-name"
          value={name}
          onChangeText={setName}
          placeholder={t('today.habits.habitNamePlaceholder')}
        />
        <TimeStepper
          testID="custom-habit-time"
          label={t('today.habits.timeLabel')}
          value={time}
          onChange={setTime}
        />
        <PillButton
          testID="custom-habit-save"
          leadingIcon={Plus}
          label={t('common.add')}
          disabled={!name.trim()}
          onPress={() => {
            addHabit({
              sourceKind: 'user',
              name: name.trim(),
              timeOfDay: time,
              reminderEnabled: true,
            });
            setName('');
            setTime(DEFAULT_TIME);
          }}
        />
      </SectionCard>

      {catalog.length > 0 ? (
        <SectionCard title={t('today.habits.fromLibrary')}>
          <View style={{ gap: theme.spacing.s8 }}>
            {catalog.map((item) => (
              <ListRow
                key={`${item.collection}:${item.sourceId}`}
                testID={`habit-library-${item.sourceId}`}
                icon={ListChecks}
                title={item.name}
                trailing={<Plus size={20} color={theme.colors.accentText} />}
                onPress={() => addFromCatalog(item)}
              />
            ))}
          </View>
        </SectionCard>
      ) : null}
    </Screen>
  );
}