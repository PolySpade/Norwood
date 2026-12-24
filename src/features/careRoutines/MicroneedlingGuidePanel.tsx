/**
 * Interactive Dermarolling vs. Dermastamping technique guide, gentle soothing
 * agent options, 24-hour wait checklist, and hygiene reminders.
 */
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { MicroneedlingGuide } from '@/content';
import { CautionCard, SectionCard, SegmentedTabs, Text } from '@/ui/components';
import { useTheme } from '@/ui/theme';

import { MicroneedlingDiagramSvg } from './MicroneedlingDiagramSvg';

export type MicroneedlingTechniqueId = 'dermaroller' | 'dermastamp';

export interface MicroneedlingGuidePanelProps {
  guide: MicroneedlingGuide;
  selectedTechnique: MicroneedlingTechniqueId;
  onSelectTechnique: (next: MicroneedlingTechniqueId) => void;
}

export function MicroneedlingGuidePanel({
  guide,
  selectedTechnique,
  onSelectTechnique,
}: MicroneedlingGuidePanelProps) {
  const theme = useTheme();
  const { t } = useTranslation();

  const activeTech =
    guide.techniques.find((tech) => tech.id === selectedTechnique) ?? guide.techniques[0];

  return (
    <View testID="microneedling-guide-panel" style={{ gap: theme.layout.cardGap }}>
      {/* Technique picker & diagram */}
      <SectionCard title={t('care.microneedling.techniqueTitle')}>
        <SegmentedTabs
          testID="microneedling-technique-tabs"
          value={selectedTechnique}
          onChange={onSelectTechnique}
          items={guide.techniques.map((tech) => ({
            key: tech.id,
            label: tech.name,
          }))}
        />

        {activeTech ? (
          <View
            testID={`microneedling-technique-${activeTech.id}`}
            style={{ gap: theme.spacing.s12 }}>
            <View style={{ alignItems: 'center' }}>
              <MicroneedlingDiagramSvg technique={activeTech.id} size={112} />
            </View>
            <Text>{activeTech.summary}</Text>

            <Text variant="label" tone="secondary">
              {t('care.microneedling.executionStepsTitle')}
            </Text>
            <View style={{ gap: theme.spacing.s4 }}>
              {activeTech.steps.map((stepText, idx) => (
                <Text key={stepText}>
                  {idx + 1}. {stepText}
                </Text>
              ))}
            </View>

            <Text variant="label" tone="secondary">
              {t('care.microneedling.prosTitle')}
            </Text>
            <View style={{ gap: theme.spacing.s4 }}>
              {activeTech.pros.map((pro) => (
                <Text key={pro}>• {pro}</Text>
              ))}
            </View>

            <Text variant="label" tone="secondary">
              {t('care.microneedling.watchOutsTitle')}
            </Text>
            <View style={{ gap: theme.spacing.s4 }}>
              {activeTech.watch_outs.map((item) => (
                <Text key={item} tone="secondary">
                  • {item}
                </Text>
              ))}
            </View>
          </View>
        ) : null}
      </SectionCard>

      {/* Soothing agents & 24-hour aftercare */}
      <SectionCard
        testID="microneedling-soothing-card"
        title={t('care.microneedling.soothingTitle')}>
        <Text variant="label" tone="secondary">
          {t('care.microneedling.gentleOptionsTitle')}
        </Text>
        <View style={{ gap: theme.spacing.s4 }}>
          {guide.soothing_agents.gentle_options.map((opt) => (
            <Text key={opt}>• {opt}</Text>
          ))}
        </View>

        <Text variant="label" tone="caution">
          {t('care.microneedling.skip24Title')}
        </Text>
        <View style={{ gap: theme.spacing.s4 }}>
          {guide.soothing_agents.skip_for_24h.map((opt) => (
            <Text key={opt} tone="secondary">
              • {opt}
            </Text>
          ))}
        </View>
      </SectionCard>

      {/* Hygiene & safety reminders */}
      <CautionCard
        testID="microneedling-hygiene-card"
        title={t('care.microneedling.hygieneTitle')}>
        <View style={{ gap: theme.spacing.s4 }}>
          {guide.hygiene_and_safety.map((rule) => (
            <Text key={rule}>• {rule}</Text>
          ))}
        </View>
      </CautionCard>
    </View>
  );
}
