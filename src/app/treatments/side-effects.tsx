import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useAppStore } from '@/data/appStore';
import {
  ListRow,
  NotMedicalAdviceFooter,
  PillButton,
  Screen,
  SectionCard,
  Text,
  TextField,
} from '@/ui/components';
import { useFormat } from '@/ui/format';
import { FileText } from '@/ui/icons';
import { useTheme } from '@/ui/theme';

export default function SideEffectsScreen() {
  const { treatmentId } = useLocalSearchParams<{ treatmentId?: string | string[] }>();
  const theme = useTheme();
  const { t } = useTranslation();
  const format = useFormat();

  const linkedId = typeof treatmentId === 'string' ? treatmentId : null;
  const sideEffects = useAppStore((s) => s.sideEffects);
  const treatments = useAppStore((s) => s.treatments);
  const addSideEffect = useAppStore((s) => s.addSideEffect);

  const [note, setNote] = useState('');

  const treatmentNameById = new Map(treatments.map((tr) => [tr.id, tr.name]));

  const handleSave = () => {
    if (!note.trim()) return;
    addSideEffect({ note: note.trim(), treatmentId: linkedId });
    setNote('');
  };

  return (
    <Screen testID="side-effects-screen" edges={['left', 'right', 'bottom']}>
      <Text variant="title">{t('treatments.sideEffectLog')}</Text>
      <Text tone="secondary">{t('treatments.sideEffectNote')}</Text>

      <SectionCard>
        <TextField
          testID="side-effect-input"
          value={note}
          onChangeText={setNote}
          multiline
          placeholder={t('treatments.sideEffectPlaceholder')}
        />
        <PillButton
          testID="side-effect-save"
          label={t('treatments.sideEffectSave')}
          disabled={!note.trim()}
          onPress={handleSave}
        />
      </SectionCard>

      <SectionCard>
        {sideEffects.length === 0 ? (
          <Text tone="secondary">{t('treatments.sideEffectEmpty')}</Text>
        ) : (
          <View style={{ gap: theme.spacing.s8 }}>
            {sideEffects.map((entry) => {
              const linkedName = entry.treatmentId ? treatmentNameById.get(entry.treatmentId) : null;
              return (
                <ListRow
                  key={entry.id}
                  icon={FileText}
                  title={entry.note}
                  caption={
                    linkedName
                      ? `${format.day(entry.localDate)} · ${linkedName}`
                      : format.day(entry.localDate)
                  }
                />
              );
            })}
          </View>
        )}
      </SectionCard>

      <NotMedicalAdviceFooter />
    </Screen>
  );
}
