/** The daily and weekly check-in cards on the Calm tab. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useAppStore } from '@/data/appStore';
import type { SheddingOrBreakage, SheddingVsUsual } from '@/db/schema';
import { addDays } from '@/features/habits/streaks';
import { triggerPulseHaptic } from '@/features/routines/playerFeedback';
import { Chip, PillButton, RatingScale, SectionCard, Text } from '@/ui/components';
import { useFormat } from '@/ui/format';
import { Check, Moon, Sun } from '@/ui/icons';
import { useTheme } from '@/ui/theme';

const ONE_TO_FIVE = [1, 2, 3, 4, 5] as const;
const ZERO_TO_THREE = [0, 1, 2, 3] as const;

function SavedLine({ text, testID }: { text: string; testID?: string }) {
  const theme = useTheme();
  return (
    <View
      testID={testID}
      accessible
      accessibilityLiveRegion="polite"
      style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s8 }}>
      <Check size={20} strokeWidth={2} color={theme.colors.accentText} />
      <Text style={{ flex: 1 }}>{text}</Text>
    </View>
  );
}

export function MorningCheckinCard({ today }: { today: string }) {
  const { t } = useTranslation();
  const saved = useAppStore((s) => s.morningCheckins.find((c) => c.localDate === today) ?? null);
  const logMorningCheckin = useAppStore((s) => s.logMorningCheckin);
  const [editing, setEditing] = useState(false);
  const [rating, setRating] = useState<number | null>(saved?.sleepQuality ?? null);

  return (
    <SectionCard testID="calm-morning-card" title={t('calm.morningTitle')}>
      {saved && !editing ? (
        <>
          <SavedLine
            testID="morning-saved"
            text={t('calm.morningDone', { value: saved.sleepQuality })}
          />
          <PillButton
            testID="morning-edit"
            variant="secondary"
            label={t('calm.changeAnswer')}
            onPress={() => setEditing(true)}
          />
        </>
      ) : (
        <>
          <Text tone="secondary">{t('calm.morningPrompt')}</Text>
          <RatingScale
            testID="morning-sleep"
            label={t('calm.morningPrompt')}
            values={ONE_TO_FIVE}
            value={rating}
            onChange={setRating}
            lowLabel={t('calm.scale.sleepLow')}
            highLabel={t('calm.scale.sleepHigh')}
          />
          <PillButton
            testID="morning-save"
            leadingIcon={Sun}
            label={t('common.save')}
            disabled={rating === null}
            onPress={() => {
              if (rating === null) return;
              logMorningCheckin(rating, today);
              void triggerPulseHaptic(true);
              setEditing(false);
            }}
          />
        </>
      )}
    </SectionCard>
  );
}

export function EveningCheckinCard({ today }: { today: string }) {
  const theme = useTheme();
  const { t } = useTranslation();
  const saved = useAppStore((s) => s.eveningCheckins.find((c) => c.localDate === today) ?? null);
  const logEveningCheckin = useAppStore((s) => s.logEveningCheckin);
  const [editing, setEditing] = useState(false);
  const [rating, setRating] = useState<number | null>(saved?.stress ?? null);
  const [tags, setTags] = useState<string[]>(saved?.tags ?? []);

  const tagOptions = [
    { id: 'work', label: t('calm.tags.work') },
    { id: 'sleep', label: t('calm.tags.sleep') },
    { id: 'health', label: t('calm.tags.health') },
    { id: 'family', label: t('calm.tags.family') },
    { id: 'money', label: t('calm.tags.money') },
    { id: 'other', label: t('calm.tags.other') },
  ];

  return (
    <SectionCard testID="calm-evening-card" title={t('calm.eveningTitle')}>
      {saved && !editing ? (
        <>
          <SavedLine testID="evening-saved" text={t('calm.eveningDone', { value: saved.stress })} />
          <PillButton
            testID="evening-edit"
            variant="secondary"
            label={t('calm.changeAnswer')}
            onPress={() => setEditing(true)}
          />
        </>
      ) : (
        <>
          <Text tone="secondary">{t('calm.eveningPrompt')}</Text>
          <RatingScale
            testID="evening-stress"
            label={t('calm.eveningPrompt')}
            values={ONE_TO_FIVE}
            value={rating}
            onChange={setRating}
            lowLabel={t('calm.scale.stressLow')}
            highLabel={t('calm.scale.stressHigh')}
          />
          <Text variant="label" tone="secondary">
            {t('calm.eveningTagsTitle')}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.s8 }}>
            {tagOptions.map((tag) => (
              <Chip
                key={tag.id}
                label={tag.label}
                selected={tags.includes(tag.id)}
                onPress={() =>
                  setTags((prev) =>
                    prev.includes(tag.id) ? prev.filter((x) => x !== tag.id) : [...prev, tag.id]
                  )
                }
              />
            ))}
          </View>
          <PillButton
            testID="evening-save"
            leadingIcon={Moon}
            label={t('common.save')}
            disabled={rating === null}
            onPress={() => {
              if (rating === null) return;
              logEveningCheckin(rating, tags, today);
              void triggerPulseHaptic(true);
              setEditing(false);
            }}
          />
        </>
      )}
    </SectionCard>
  );
}

const EMPTY_SCALP = { itch: null, flaking: null, oiliness: null, tenderness: null } as const;
type ScalpRatings = Record<keyof typeof EMPTY_SCALP, number | null>;

export function ScalpCheckinCard({ today }: { today: string }) {
  const theme = useTheme();
  const { t } = useTranslation();
  const format = useFormat();
  const latest = useAppStore((s) =>
    s.scalpCheckins.reduce<string | null>(
      (max, c) => (max === null || c.localDate > max ? c.localDate : max),
      null
    )
  );
  const logScalpCheckin = useAppStore((s) => s.logScalpCheckin);
  const [open, setOpen] = useState(false);
  const [ratings, setRatings] = useState<ScalpRatings>(EMPTY_SCALP);
  const [shedding, setShedding] = useState<SheddingVsUsual | null>(null);
  const [kind, setKind] = useState<SheddingOrBreakage>('not_sure');

  // Weekly: once done, the form stays folded until seven days have passed.
  const nextDate = latest ? addDays(latest, 7) : null;
  const doneThisWeek = nextDate !== null && nextDate > today;

  const scales = [
    ['itch', t('calm.scalpItch')],
    ['flaking', t('calm.scalpFlaking')],
    ['oiliness', t('calm.scalpOiliness')],
    ['tenderness', t('calm.scalpTenderness')],
  ] as const;
  const { itch, flaking, oiliness, tenderness } = ratings;

  return (
    <SectionCard testID="calm-scalp-card" title={t('calm.scalpTitle')}>
      {!open ? (
        <>
          {doneThisWeek && latest && nextDate ? (
            <SavedLine
              testID="scalp-saved"
              text={t('calm.scalpDone', { date: format.day(latest), next: format.day(nextDate) })}
            />
          ) : (
            <Text tone="secondary">{t('calm.scalpIntro')}</Text>
          )}
          <PillButton
            testID="scalp-start"
            variant={doneThisWeek ? 'secondary' : 'primary'}
            label={doneThisWeek ? t('calm.scalpAgain') : t('calm.scalpStart')}
            onPress={() => setOpen(true)}
          />
        </>
      ) : (
        <>
          {scales.map(([key, label], index) => (
            <View key={key} style={{ gap: theme.spacing.s4 }}>
              <Text variant="bodyStrong">{label}</Text>
              <RatingScale
                testID={`scalp-${key}`}
                label={label}
                values={ZERO_TO_THREE}
                value={ratings[key]}
                onChange={(value) => setRatings((prev) => ({ ...prev, [key]: value }))}
                // The ends mean the same on all four scales; say it once.
                lowLabel={index === 0 ? t('calm.scale.scalpLow') : undefined}
                highLabel={index === 0 ? t('calm.scale.scalpHigh') : undefined}
              />
            </View>
          ))}

          <Text variant="bodyStrong">{t('calm.sheddingTitle')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.s8 }}>
            {(
              [
                ['less', t('calm.sheddingLess')],
                ['same', t('calm.sheddingSame')],
                ['more', t('calm.sheddingMore')],
              ] as const
            ).map(([id, label]) => (
              <Chip
                key={id}
                testID={`scalp-shedding-${id}`}
                label={label}
                selected={shedding === id}
                onPress={() => setShedding(id)}
              />
            ))}
          </View>

          <Text variant="bodyStrong">{t('calm.sheddingTypeTitle')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.s8 }}>
            {(
              [
                ['shedding', t('calm.typeShedding')],
                ['breakage', t('calm.typeBreakage')],
                ['not_sure', t('calm.typeNotSure')],
              ] as const
            ).map(([id, label]) => (
              <Chip key={id} label={label} selected={kind === id} onPress={() => setKind(id)} />
            ))}
          </View>

          <PillButton
            testID="scalp-save"
            label={t('common.save')}
            disabled={
              itch === null ||
              flaking === null ||
              oiliness === null ||
              tenderness === null ||
              shedding === null
            }
            onPress={() => {
              if (
                itch === null ||
                flaking === null ||
                oiliness === null ||
                tenderness === null ||
                shedding === null
              ) {
                return;
              }
              logScalpCheckin({
                itch,
                flaking,
                oiliness,
                tenderness,
                sheddingVsUsual: shedding,
                sheddingOrBreakage: kind,
                localDate: today,
              });
              void triggerPulseHaptic(true);
              setRatings(EMPTY_SCALP);
              setShedding(null);
              setKind('not_sure');
              setOpen(false);
            }}
          />
          <PillButton
            testID="scalp-cancel"
            variant="secondary"
            label={t('common.cancel')}
            onPress={() => setOpen(false)}
          />
        </>
      )}
    </SectionCard>
  );
}