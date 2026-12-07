import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TextInput, View } from 'react-native';

import { useAppStore } from '@/data/appStore';
import { ListRow, NotMedicalAdviceFooter, PillButton, Screen, SectionCard, Text } from '@/ui/components';
import { FileText } from '@/ui/icons';
import { useTheme } from '@/ui/theme';

export default function SideEffectsScreen() {
  const { treatmentId } = useLocalSearchParams<{ treatmentId?: string | string[] }>();
  const theme = useTheme();
  const { t } = useTranslation();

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
    <Screen testID="side-effects-screen" edges={['top', 'left', 'right', 'bottom']}>
      <Text variant="title">{t('treatments.sideEffectLog')}</Text>
      <Text tone="secondary">{t('treatments.sideEffectNote')}</Text>

      <SectionCard>
        <TextInput
          testID="side-effect-input"
          value={note}
          onChangeText={setNote}
          multiline
          placeholder={t('treatments.sideEffectPlaceholder')}
          placeholderTextColor={theme.colors.textSecondary}
          style={{
            backgroundColor: theme.colors.bgCardRaised,
            color: theme.colors.textPrimary,
            padding: theme.spacing.s12,
            borderRadius: theme.radius.inner,
            minHeight: 88,
            textAlignVertical: 'top',
          }}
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
                  caption={linkedName ? `${entry.localDate} · ${linkedName}` : entry.localDate}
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
