/**
 * "Quick check" on the Learn tab: guess how strong the research behind an
 * approach is, then see its grade and what the studies found. Every word of
 * the answer comes from the evidence database; nothing is scored or stored.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { Grade } from '@/content';
import { Chip, GradeBadge, PillButton, SectionCard, Text } from '@/ui/components';
import { useTheme } from '@/ui/theme';

export type QuickCheckItem = {
  id: string;
  name: string;
  grade: Grade;
  what_studies_found: string;
};

export type EvidenceQuickCheckProps = {
  items: readonly QuickCheckItem[];
  grades: readonly Grade[];
  gradeScale: Record<Grade, string>;
  /** Where the round starts, so each day opens on a different item. */
  startIndex?: number;
};

export function EvidenceQuickCheck({
  items,
  grades,
  gradeScale,
  startIndex = 0,
}: EvidenceQuickCheckProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const [step, setStep] = useState(0);
  const [guess, setGuess] = useState<Grade | null>(null);
  const [matched, setMatched] = useState(0);
  const [answered, setAnswered] = useState(0);

  if (items.length === 0) return null;
  const item = items[(startIndex + step) % items.length]!;

  const choose = (grade: Grade) => {
    if (guess !== null) return;
    setGuess(grade);
    setAnswered((n) => n + 1);
    if (grade === item.grade) setMatched((n) => n + 1);
  };

  return (
    <SectionCard testID="learn-quick-check" title={t('learn.quickCheck.title')}>
      <Text variant="caption" tone="secondary">
        {t('learn.quickCheck.prompt')}
      </Text>
      <Text testID="learn-quick-check-item" variant="bodyStrong">
        {item.name}
      </Text>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.s8 }}>
        {grades.map((grade) => (
          <Chip
            key={grade}
            testID={`learn-quick-check-grade-${grade}`}
            label={t('learn.quickCheck.gradeOption', { grade })}
            selected={guess === grade}
            onPress={guess === null ? () => choose(grade) : undefined}
          />
        ))}
      </View>

      {guess !== null ? (
        <View testID="learn-quick-check-answer" style={{ gap: theme.spacing.s8 }}>
          <Text variant="bodyStrong">
            {guess === item.grade
              ? t('learn.quickCheck.match')
              : t('learn.quickCheck.noMatch', { grade: item.grade })}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s12 }}>
            <GradeBadge
              grade={item.grade}
              label={t('routine.gradeLabel', {
                grade: item.grade,
                meaning: gradeScale[item.grade],
              })}
            />
            <Text variant="caption" style={{ flex: 1 }}>
              {gradeScale[item.grade]}
            </Text>
          </View>
          <Text tone="secondary">{item.what_studies_found}</Text>
          <Text variant="caption" tone="secondary">
            {t('learn.quickCheck.tally', { matched, answered })}
          </Text>
          <PillButton
            testID="learn-quick-check-next"
            variant="secondary"
            label={t('learn.quickCheck.next')}
            onPress={() => {
              setGuess(null);
              setStep((n) => n + 1);
            }}
          />
        </View>
      ) : null}
    </SectionCard>
  );
}
