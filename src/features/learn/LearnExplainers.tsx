import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useStore } from 'zustand';

import {
  getContent,
  reviewFlagStore,
  subscribeContent,
  type ContentDocument,
  type FlagOverride,
} from '@/content';
import { Badge, Disclosure, GradeBadge, SectionCard, SourceLinks, Text } from '@/ui/components';
import { useTheme } from '@/ui/theme';

import { listVisibleExplainers } from './explainersLogic';

export interface LearnExplainersProps {
  content?: ContentDocument;
  flagOverrides?: Readonly<Record<string, FlagOverride>>;
  onOpenUrl?: (url: string) => void;
}

export function LearnExplainers({
  content: providedContent,
  flagOverrides: providedOverrides,
  onOpenUrl,
}: LearnExplainersProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const subscribedContent = useSyncExternalStore(subscribeContent, getContent, getContent);
  const subscribedOverrides = useStore(reviewFlagStore, (s) => s.overrides);

  const doc = providedContent ?? subscribedContent;
  const overrides = providedOverrides ?? subscribedOverrides;
  const explainers = listVisibleExplainers(doc, overrides);

  if (explainers.length === 0) {
    return null;
  }

  return (
    <SectionCard testID="learn-explainers" title={t('learn.explainers.sectionTitle')}>
      <View style={{ gap: theme.spacing.s8 }}>
      {explainers.map((item) => (
        <Disclosure
          key={item.id}
          testID={`explainer-${item.id}`}
          title={item.title}
          leading={
            item.grade ? (
              <GradeBadge
                grade={item.grade}
                label={t('routine.gradeLabel', {
                  grade: item.grade,
                  meaning: doc.meta.grade_scale[item.grade],
                })}
              />
            ) : undefined
          }>
          {item.hasPendingFieldReview ? (
            <Badge tone="neutral" label={t('learn.explainers.pendingBadge')} />
          ) : null}

          {item.summary ? <Text>{item.summary}</Text> : null}

          {item.mechanisms.map((mechanism) => (
            <Text key={mechanism} tone="secondary">
              • {mechanism}
            </Text>
          ))}

          {item.limitations ? (
            <>
              <Text variant="label" tone="secondary">
                {t('learn.limitations')}
              </Text>
              <Text tone="secondary">{item.limitations}</Text>
            </>
          ) : null}

          {item.cautions ? (
            <>
              <Text variant="label" tone="secondary">
                {t('learn.nutrition.cautionsTitle')}
              </Text>
              <Text tone="secondary">{item.cautions}</Text>
            </>
          ) : null}

          <SourceLinks urls={item.sources} onOpenUrl={onOpenUrl} />
        </Disclosure>
      ))}
      </View>
    </SectionCard>
  );
}
