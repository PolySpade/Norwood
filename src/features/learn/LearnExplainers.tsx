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
import { Badge, GradeBadge, ListRow, SectionCard, Text } from '@/ui/components';
import { ExternalLink } from '@/ui/icons';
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
      {explainers.map((item) => (
        <View key={item.id} testID={`explainer-${item.id}`} style={{ gap: theme.spacing.s8 }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: theme.spacing.s8,
              flexWrap: 'wrap',
            }}>
            {item.grade ? (
              <GradeBadge
                grade={item.grade}
                label={t('routine.gradeLabel', {
                  grade: item.grade,
                  meaning: doc.meta.grade_scale[item.grade],
                })}
              />
            ) : null}
            <Text variant="bodyStrong" style={{ flex: 1 }}>
              {item.title}
            </Text>
          </View>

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

          {item.sources.map((url) => (
            <ListRow
              key={url}
              icon={ExternalLink}
              title={t('common.openSource')}
              caption={url}
              onPress={onOpenUrl ? () => onOpenUrl(url) : undefined}
            />
          ))}
        </View>
      ))}
    </SectionCard>
  );
}
