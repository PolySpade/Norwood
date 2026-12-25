import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useAppStore } from '@/data/appStore';
import { CautionCard, ListRow, SectionCard, Text } from '@/ui/components';
import { useFormat } from '@/ui/format';
import { ClipboardCheck } from '@/ui/icons';
import { useTheme } from '@/ui/theme';

import { buildVisitPrepChecklist, type VisitPrepItem } from './visitPrep';

export function VisitPrepCard() {
  const theme = useTheme();
  const { t } = useTranslation();
  const format = useFormat();

  const treatments = useAppStore((s) => s.treatments);
  const supplements = useAppStore((s) => s.supplements);
  const scalpCheckins = useAppStore((s) => s.scalpCheckins);
  const screenerTriggers = useAppStore((s) => s.onboarding.screenerTriggers);
  const sideEffects = useAppStore((s) => s.sideEffects);
  const photoSessions = useAppStore((s) => s.photoSessions);

  const items = useMemo(
    () =>
      buildVisitPrepChecklist({
        treatments,
        supplements,
        scalpCheckins,
        screenerTriggers,
        sideEffects,
        photoSessions,
      }),
    [treatments, supplements, scalpCheckins, screenerTriggers, sideEffects, photoSessions]
  );

  const titleForItem = (item: VisitPrepItem): string => {
    switch (item.kind) {
      case 'finasteride_psa':
        return t('progress.visitPrep.finasteridePsaTitle');
      case 'biotin_lab':
        return t('progress.visitPrep.biotinLabTitle');
      case 'persistent_scalp':
        return t('progress.visitPrep.persistentScalpTitle');
      case 'screener_triggers':
        return t('progress.visitPrep.screenerTitle');
      case 'side_effects':
        return t('progress.visitPrep.sideEffectsTitle');
      case 'photo_sessions':
        return t('progress.visitPrep.photoSessionsTitle');
    }
  };

  return (
    <SectionCard testID="progress-visit-prep-card" title={t('progress.visitPrep.title')}>
      <Text variant="caption" tone="secondary">
        {t('progress.visitPrep.subtitle')}
      </Text>

      {items.length === 0 ? (
        <Text testID="visit-prep-empty" tone="secondary">
          {t('progress.visitPrep.empty')}
        </Text>
      ) : (
        <View style={{ gap: theme.spacing.s8 }}>
          {items.map((item) => {
            if (item.isCaution) {
              return (
                <CautionCard
                  key={item.id}
                  testID={`visit-prep-${item.id}`}
                  title={titleForItem(item)}
                  body={item.reasons.length === 0 ? (item.evidenceText ?? undefined) : undefined}>
                  {item.reasons.map((reason) => (
                    <Text key={reason} variant="caption">
                      • {reason}
                    </Text>
                  ))}
                </CautionCard>
              );
            }

            const caption =
              item.kind === 'side_effects'
                ? t('progress.visitPrep.sideEffectsCount', {
                    count: item.count ?? 0,
                    date: item.latestDate ? format.day(item.latestDate) : '',
                  })
                : t('progress.visitPrep.photoSessionsCount', {
                    count: item.count ?? 0,
                  });

            return (
              <ListRow
                key={item.id}
                testID={`visit-prep-${item.id}`}
                icon={ClipboardCheck}
                title={titleForItem(item)}
                caption={caption}
              />
            );
          })}
          <Text variant="caption" tone="secondary">
            {t('progress.visitPrep.bringExportHint')}
          </Text>
        </View>
      )}
    </SectionCard>
  );
}
