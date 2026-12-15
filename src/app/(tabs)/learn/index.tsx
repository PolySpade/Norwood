import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useMemo, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { TextInput, View } from 'react-native';
import { useStore } from 'zustand';

import {
  getContent,
  isEntryHidden,
  isFieldHidden,
  reviewFlagStore,
  subscribeContent,
  visible,
  type FlagOverride,
  type Grade,
} from '@/content';
import { useAppStore } from '@/data/appStore';
import { toLocalDate } from '@/db/helpers';
import type { HairProfileAnswers } from '@/db/schema';
import { evaluateHairProfileEffects } from '@/features/hairProfile/hairProfileEffects';
import { weekStartKey } from '@/features/habits/streaks';
import { EvidenceQuickCheck } from '@/features/learn/EvidenceQuickCheck';
import { checkIngredients } from '@/features/learn/ingredientChecker';
import { LearnExplainers } from '@/features/learn/LearnExplainers';
import {
  Badge,
  CautionCard,
  Chip,
  GradeBadge,
  ListRow,
  NotMedicalAdviceFooter,
  PillButton,
  Screen,
  SectionCard,
  SegmentedTabs,
  Text,
} from '@/ui/components';
import { ExternalLink, Minus, Plus, Sparkles, Trash2 } from '@/ui/icons';
import { useTheme } from '@/ui/theme';

type LearnTab = 'evidence' | 'shampoo' | 'nutrition';
const GRADES: readonly Grade[] = ['A', 'B', 'C', 'D', 'W'];

function visibleWithFlags<T extends object>(
  list: readonly T[],
  _overrides: Readonly<Record<string, FlagOverride>>
): T[] {
  return visible(list);
}

function isHiddenWithFlags(
  entry: object | null | undefined,
  _overrides: Readonly<Record<string, FlagOverride>>
): boolean {
  return isEntryHidden(entry);
}

function isFieldHiddenWithFlags(
  entry: object | null | undefined,
  fieldName: string,
  _overrides: Readonly<Record<string, FlagOverride>>
): boolean {
  return isFieldHidden(entry, fieldName);
}

function evaluateProfileEffectsWithFlags(
  answers: HairProfileAnswers,
  _overrides: Readonly<Record<string, FlagOverride>>
) {
  return evaluateHairProfileEffects(answers);
}

export default function LearnScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { t } = useTranslation();
  const content = useSyncExternalStore(subscribeContent, getContent, getContent);
  const flagOverrides = useStore(reviewFlagStore, (s) => s.overrides);
  const today = toLocalDate(new Date());

  const hairProfileAnswers = useAppStore((s) => s.hairProfile.answers);
  const habits = useAppStore((s) => s.habits);
  const habitLogs = useAppStore((s) => s.habitLogs);
  const supplements = useAppStore((s) => s.supplements);
  const addHabit = useAppStore((s) => s.addHabit);
  const incrementHabitCount = useAppStore((s) => s.incrementHabitCount);
  const addSupplement = useAppStore((s) => s.addSupplement);
  const removeSupplement = useAppStore((s) => s.removeSupplement);

  const [tab, setTab] = useState<LearnTab>('evidence');
  const [selectedShampooId, setSelectedShampooId] = useState<string | null>(null);
  const [ingredientInput, setIngredientInput] = useState('');
  const [supplementName, setSupplementName] = useState('');
  const [revealedMyths, setRevealedMyths] = useState<string[]>([]);

  const profileEffects = useMemo(
    () => evaluateProfileEffectsWithFlags(hairProfileAnswers, flagOverrides),
    [hairProfileAnswers, flagOverrides]
  );

  // Visible content lists (strictly honoring review flags!)
  const hairLossTypes = useMemo(
    () => visibleWithFlags(content.hair_loss_types, flagOverrides),
    [content, flagOverrides]
  );
  const interventions = useMemo(
    () => visibleWithFlags(content.interventions, flagOverrides),
    [content, flagOverrides]
  );
  const researchUpdates = useMemo(
    () => visibleWithFlags(content.research_updates, flagOverrides),
    [content, flagOverrides]
  );
  const shampooProfiles = useMemo(
    () => visibleWithFlags(content.shampoo_guide.profiles, flagOverrides),
    [content, flagOverrides]
  );
  const shampooMyths = useMemo(
    () => visibleWithFlags(content.shampoo_guide.myths, flagOverrides),
    [content, flagOverrides]
  );
  const nutritionSupplements = useMemo(
    () => visibleWithFlags(content.nutrition.supplements, flagOverrides),
    [content, flagOverrides]
  );
  const foodsToFavor = useMemo(
    () => visibleWithFlags(content.nutrition.foods_to_favor, flagOverrides),
    [content, flagOverrides]
  );
  const foodsToLimit = useMemo(
    () => visibleWithFlags(content.nutrition.foods_to_limit, flagOverrides),
    [content, flagOverrides]
  );
  const showLocalExamples = !isHiddenWithFlags(content.nutrition.local_examples, flagOverrides);

  const activeShampooProfile = useMemo(() => {
    if (selectedShampooId) {
      return (
        shampooProfiles.find((p) => p.id === selectedShampooId) ??
        profileEffects.shampooProfile.profile
      );
    }
    return profileEffects.shampooProfile.profile;
  }, [selectedShampooId, shampooProfiles, profileEffects]);

  const ingredientResult = useMemo(
    () => checkIngredients(ingredientInput, content),
    [ingredientInput, content]
  );

  // Neutral weekly sugary-drink count & wash-day count
  const currentWeek = weekStartKey(today);
  const sugaryHabit = habits.find((h) => h.sourceId === 'sugary_drinks_count');
  const sugaryWeeklyTotal = sugaryHabit
    ? habitLogs
        .filter((l) => l.habitId === sugaryHabit.id && weekStartKey(l.localDate) === currentWeek)
        .reduce((sum, l) => sum + l.count, 0)
    : 0;

  const washHabit = habits.find((h) => h.sourceId === 'wash_day_tracker');
  const washWeeklyCount = washHabit
    ? habitLogs.filter(
        (l) =>
          l.habitId === washHabit.id &&
          l.status === 'done' &&
          weekStartKey(l.localDate) === currentWeek
      ).length
    : 0;

  const hasBiotinLogged = supplements.some((s) => /\bbiotin\b|vitamin\s*b7/i.test(s.name));

  const openUrl = (url: string) => {
    void WebBrowser.openBrowserAsync(url);
  };

  return (
    <Screen testID="learn-screen">
      <Text variant="title">{t('learn.title')}</Text>

      <SegmentedTabs
        testID="learn-tabs"
        value={tab}
        onChange={setTab}
        items={[
          { key: 'evidence', label: t('learn.tabs.evidence') },
          { key: 'shampoo', label: t('learn.tabs.shampoo') },
          { key: 'nutrition', label: t('learn.tabs.nutrition') },
        ]}
      />

      {/* ==================== 7.1 EVIDENCE GUIDE ==================== */}
      {tab === 'evidence' ? (
        <View style={{ gap: theme.layout.cardGap }}>
          <SectionCard testID="learn-grade-legend" title={t('learn.gradeLegendTitle')}>
            {GRADES.map((g) => (
              <View
                key={g}
                style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s12 }}>
                <GradeBadge
                  grade={g}
                  label={t('routine.gradeLabel', {
                    grade: g,
                    meaning: content.meta.grade_scale[g],
                  })}
                />
                <Text variant="caption" style={{ flex: 1 }}>
                  {content.meta.grade_scale[g]}
                </Text>
              </View>
            ))}
          </SectionCard>

          <EvidenceQuickCheck
            items={interventions}
            grades={GRADES}
            gradeScale={content.meta.grade_scale}
            startIndex={Number(today.slice(-2))}
          />

          <SectionCard testID="learn-hair-loss-types" title={t('learn.hairLossTypesTitle')}>
            {hairLossTypes.map((type) => (
              <View key={type.id} style={{ gap: theme.spacing.s4 }}>
                <Text variant="bodyStrong">{type.name}</Text>
                <Text>{type.summary}</Text>
                <Text variant="caption" tone="secondary">
                  {t('learn.typicalCourse')}: {type.typical_course}
                </Text>
                {type.notes ? (
                  <Text variant="caption" tone="secondary">
                    {type.notes}
                  </Text>
                ) : null}
                {type.sources.map((url) => (
                  <ListRow
                    key={url}
                    icon={ExternalLink}
                    title={t('common.openSource')}
                    caption={url}
                    onPress={() => openUrl(url)}
                  />
                ))}
              </View>
            ))}
          </SectionCard>

          <SectionCard testID="learn-interventions" title={t('learn.interventionsTitle')}>
            {interventions.map((item) => (
              <View key={item.id} testID={`intervention-${item.id}`} style={{ gap: theme.spacing.s8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s8 }}>
                  <GradeBadge
                    grade={item.grade}
                    label={t('routine.gradeLabel', {
                      grade: item.grade,
                      meaning: content.meta.grade_scale[item.grade],
                    })}
                  />
                  <Text variant="bodyStrong" style={{ flex: 1 }}>
                    {item.name}
                  </Text>
                </View>

                {item.requires_clinician ? (
                  <CautionCard
                    testID={`clinician-banner-${item.id}`}
                    title={t('learn.talkToDoctorBanner')}
                    body={item.access}
                  />
                ) : null}

                <Text variant="label" tone="secondary">
                  {t('learn.whatStudiesFound')}
                </Text>
                <Text>{item.what_studies_found}</Text>
                <Text variant="label" tone="secondary">
                  {t('learn.limitations')}
                </Text>
                <Text tone="secondary">{item.limitations}</Text>

                {item.sources.map((url) => (
                  <ListRow
                    key={url}
                    icon={ExternalLink}
                    title={t('common.openSource')}
                    caption={url}
                    onPress={() => openUrl(url)}
                  />
                ))}
              </View>
            ))}
          </SectionCard>

          <SectionCard testID="learn-research" title={t('learn.researchTitle')}>
            {researchUpdates.map((u) => (
              <View key={u.pubmed} style={{ gap: theme.spacing.s4 }}>
                <Badge label={u.month} />
                <Text>{u.finding}</Text>
                <ListRow
                  icon={ExternalLink}
                  title={t('common.openSource')}
                  caption={u.pubmed}
                  onPress={() => openUrl(u.pubmed)}
                />
              </View>
            ))}
          </SectionCard>

          {/* 4.1: hair_profile.background as a Learn article with why_it_matters marked as interpretation */}
          {!isHiddenWithFlags(content.hair_profile.background, flagOverrides) ? (
            <SectionCard testID="learn-hair-background" title={t('learn.hairBackgroundTitle')}>
              <Text>{content.hair_profile.background.asian_hair}</Text>
              <Text>{content.hair_profile.background.oiliness}</Text>
              <Badge label={t('learn.ourInterpretationLabel')} />
              <Text tone="secondary">{content.hair_profile.background.why_it_matters}</Text>
              {content.hair_profile.background.sources.map((url) => (
                <ListRow
                  key={url}
                  icon={ExternalLink}
                  title={t('common.openSource')}
                  caption={url}
                  onPress={() => openUrl(url)}
                />
              ))}
            </SectionCard>
          ) : null}

          <LearnExplainers content={content} flagOverrides={flagOverrides} onOpenUrl={openUrl} />
        </View>
      ) : null}

      {/* ==================== 7.2 SHAMPOO & WASHING ==================== */}
      {tab === 'shampoo' ? (
        <View style={{ gap: theme.layout.cardGap }}>
          <SectionCard>
            <Text>{content.shampoo_guide.honest_summary}</Text>
          </SectionCard>

          {activeShampooProfile ? (
            <SectionCard testID="shampoo-match-card" title={t('learn.shampoo.yourMatch')}>
              {profileEffects.shampooMatchedByProfile && !selectedShampooId ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s8 }}>
                  <Badge label={t('common.basedOnHairProfile')} />
                  <Chip
                    label={t('common.editHairProfile')}
                    selected={false}
                    onPress={() => router.push('/profile')}
                  />
                </View>
              ) : null}

              {profileEffects.shampooProfile.fellBack && !selectedShampooId ? (
                <Text variant="caption" tone="secondary" testID="shampoo-fallback-note">
                  {t('learn.shampoo.fallbackNote')}
                </Text>
              ) : null}

              <Text variant="bodyStrong">{activeShampooProfile.for}</Text>

              <Text variant="label" tone="secondary">
                {t('learn.shampoo.lookFor')}
              </Text>
              {activeShampooProfile.look_for.map((item) => (
                <Text key={item}>• {item}</Text>
              ))}

              {activeShampooProfile.go_easy_on ? (
                <>
                  <Text variant="label" tone="secondary">
                    {t('learn.shampoo.goEasyOn')}
                  </Text>
                  {activeShampooProfile.go_easy_on.map((item) => (
                    <Text key={item}>• {item}</Text>
                  ))}
                </>
              ) : null}

              {activeShampooProfile.ingredients_to_check ? (
                <>
                  <Text variant="label" tone="secondary">
                    {t('learn.shampoo.ingredientsToCheck')}
                  </Text>
                  {activeShampooProfile.ingredients_to_check.map((item) => (
                    <Text key={item}>• {item}</Text>
                  ))}
                </>
              ) : null}

              <Text variant="label" tone="secondary">
                {t('learn.shampoo.howOften')}
              </Text>
              <Text>{activeShampooProfile.wash}</Text>

              {activeShampooProfile.see_doctor_if ? (
                <CautionCard
                  title={t('learn.shampoo.seeDoctorIf')}
                  body={activeShampooProfile.see_doctor_if}
                />
              ) : null}

              <Text variant="label" tone="secondary">
                {t('learn.shampoo.evidenceNote')}
              </Text>
              <Text variant="caption" tone="secondary">
                {activeShampooProfile.evidence_note}
              </Text>

              <Text variant="label" tone="secondary">
                {t('learn.shampoo.switchProfile')}
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.s8 }}>
                {shampooProfiles.map((p) => (
                  <Chip
                    key={p.id}
                    testID={`shampoo-profile-${p.id}`}
                    label={p.for}
                    selected={activeShampooProfile.id === p.id}
                    onPress={() => setSelectedShampooId(p.id)}
                  />
                ))}
              </View>
            </SectionCard>
          ) : null}

          <SectionCard
            testID="shampoo-wash-frequency"
            title={t('learn.shampoo.washFrequencyTitle')}>
            <Text>{content.shampoo_guide.wash_frequency.finding}</Text>
            <Text variant="label" tone="secondary">
              {t('learn.shampoo.washFrequencyLimitation')}
            </Text>
            <Text tone="secondary">{content.shampoo_guide.wash_frequency.limitation}</Text>
            <Text variant="bodyStrong">{content.shampoo_guide.wash_frequency.app_tip}</Text>
          </SectionCard>

          <SectionCard testID="shampoo-ingredient-checker" title={t('learn.shampoo.checkerTitle')}>
            <Text tone="secondary">{t('learn.shampoo.checkerSubtitle')}</Text>
            <TextInput
              testID="ingredient-checker-input"
              value={ingredientInput}
              onChangeText={setIngredientInput}
              multiline
              placeholder={t('learn.shampoo.checkerPlaceholder')}
              placeholderTextColor={theme.colors.textSecondary}
              style={{
                backgroundColor: theme.colors.bgCardRaised,
                color: theme.colors.textPrimary,
                padding: theme.spacing.s12,
                borderRadius: theme.radius.inner,
                minHeight: 80,
                textAlignVertical: 'top',
              }}
            />
            {ingredientResult.hasInput ? (
              <View testID="ingredient-checker-result" style={{ gap: theme.spacing.s8 }}>
                <Text variant="bodyStrong">
                  {ingredientResult.sensitiveMatches.length === 1
                    ? t('learn.shampoo.checkerSensitiveCount_one', { count: 1 })
                    : ingredientResult.sensitiveMatches.length > 1
                      ? t('learn.shampoo.checkerSensitiveCount_other', {
                          count: ingredientResult.sensitiveMatches.length,
                        })
                      : t('learn.shampoo.checkerSensitiveNone')}
                </Text>
                {ingredientResult.sensitiveMatches.map((m) => (
                  <Badge key={m.id} label={m.label} />
                ))}
                {ingredientResult.antiDandruffMatches.length > 0 ? (
                  <>
                    <Text variant="label" tone="secondary">
                      {t('learn.shampoo.checkerActivesTitle')}
                    </Text>
                    {ingredientResult.antiDandruffMatches.map((m) => (
                      <Badge key={m.id} tone="accent" label={m.label} />
                    ))}
                  </>
                ) : null}
              </View>
            ) : null}
          </SectionCard>

          <SectionCard testID="shampoo-myths" title={t('learn.shampoo.mythsTitle')}>
            {shampooMyths.map((myth, index) => {
              const revealed = revealedMyths.includes(myth.claim);
              return (
                <View key={myth.claim} style={{ gap: theme.spacing.s4 }}>
                  <ListRow
                    testID={`shampoo-myth-${index}`}
                    icon={Sparkles}
                    title={myth.claim}
                    caption={revealed ? undefined : t('learn.shampoo.mythReveal')}
                    selected={revealed}
                    onPress={() =>
                      setRevealedMyths((current) =>
                        revealed
                          ? current.filter((claim) => claim !== myth.claim)
                          : [...current, myth.claim]
                      )
                    }
                  />
                  {revealed ? (
                    <Text testID={`shampoo-myth-${index}-fact`} tone="secondary">
                      {myth.fact}
                    </Text>
                  ) : null}
                </View>
              );
            })}
          </SectionCard>

          <SectionCard title={t('learn.shampoo.washDayHabitTitle')}>
            <Text tone="secondary">
              {t('learn.shampoo.washDayHabitCount', { count: washWeeklyCount })}
            </Text>
            <PillButton
              variant="secondary"
              leadingIcon={Plus}
              label={t('common.add')}
              onPress={() => {
                const target =
                  washHabit ??
                  addHabit({
                    sourceKind: 'user',
                    sourceId: 'wash_day_tracker',
                    name: t('learn.shampoo.washDayHabitTitle'),
                  });
                incrementHabitCount(target.id, 1, today);
              }}
            />
          </SectionCard>
        </View>
      ) : null}

      {/* ==================== 7.3 FOOD & SUPPLEMENTS ==================== */}
      {tab === 'nutrition' ? (
        <View style={{ gap: theme.layout.cardGap }}>
          <SectionCard>
            <Text>{content.nutrition.honest_summary}</Text>
          </SectionCard>

          <SectionCard testID="nutrition-supplements" title={t('learn.nutrition.supplementsTitle')}>
            {nutritionSupplements.map((sup) => {
              const showCautions = !isFieldHiddenWithFlags(sup, 'cautions', flagOverrides);
              return (
                <View key={sup.id} testID={`supplement-card-${sup.id}`} style={{ gap: theme.spacing.s8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s8 }}>
                    <GradeBadge
                      grade={sup.grade}
                      label={t('routine.gradeLabel', {
                        grade: sup.grade,
                        meaning: content.meta.grade_scale[sup.grade],
                      })}
                    />
                    <Text variant="bodyStrong" style={{ flex: 1 }}>
                      {sup.name}
                    </Text>
                  </View>
                  <Text variant="bodyStrong" tone="accent">
                    {sup.verdict}
                  </Text>
                  <Text>{sup.what_studies_found}</Text>
                  {showCautions ? (
                    <>
                      <Text variant="label" tone="secondary">
                        {t('learn.nutrition.cautionsTitle')}
                      </Text>
                      <Text tone="secondary">{sup.cautions}</Text>
                    </>
                  ) : null}
                  <Text variant="label" tone="secondary">
                    {t('learn.nutrition.tipTitle')}
                  </Text>
                  <Text>{sup.app_tip}</Text>
                  {/* Fixed rule from nutrition.app_rules: every supplement card ends with this line */}
                  <Text variant="caption" tone="secondary">
                    {t('learn.nutrition.supplementFooter')}
                  </Text>
                </View>
              );
            })}
          </SectionCard>

          <SectionCard testID="nutrition-foods-favor" title={t('learn.nutrition.foodsFavorTitle')}>
            {foodsToFavor.map((item) => (
              <View key={item.id} style={{ gap: theme.spacing.s4 }}>
                <Text variant="bodyStrong">{item.tip}</Text>
                <Text>{item.evidence}</Text>
                <Badge label={`${t('learn.nutrition.strengthLabel')}: ${item.strength}`} />
              </View>
            ))}
          </SectionCard>

          <SectionCard testID="nutrition-foods-limit" title={t('learn.nutrition.foodsLimitTitle')}>
            {foodsToLimit.map((item) => (
              <View key={item.id} style={{ gap: theme.spacing.s4 }}>
                <Text variant="bodyStrong">{item.tip}</Text>
                <Text>{item.evidence}</Text>
                <Badge label={`${t('learn.nutrition.strengthLabel')}: ${item.strength}`} />
              </View>
            ))}
          </SectionCard>

          {showLocalExamples ? (
            <SectionCard
              testID="nutrition-local-examples"
              title={t('learn.nutrition.localExamplesTitle')}>
              <Text>{content.nutrition.local_examples.protein.join(', ')}</Text>
              <Text>{content.nutrition.local_examples.vegetables_and_herbs.join(', ')}</Text>
              <Text>{content.nutrition.local_examples.iron_and_zinc.join(', ')}</Text>
            </SectionCard>
          ) : null}

          <SectionCard title={t('learn.nutrition.notEnoughTitle')}>
            {content.nutrition.not_enough_evidence.map((line) => (
              <Text key={line}>• {line}</Text>
            ))}
          </SectionCard>

          {/* Optional food habits (including neutral sugary-drink counter) */}
          <SectionCard title={t('learn.nutrition.optionalHabitsTitle')}>
            <Text tone="secondary">
              {t('learn.nutrition.sugaryDrinksWeekly', { count: sugaryWeeklyTotal })}
            </Text>
            <View style={{ flexDirection: 'row', gap: theme.spacing.s8 }}>
              <PillButton
                variant="secondary"
                leadingIcon={Minus}
                label="-1"
                onPress={() => {
                  if (sugaryHabit) incrementHabitCount(sugaryHabit.id, -1, today);
                }}
              />
              <PillButton
                variant="secondary"
                leadingIcon={Plus}
                label="+1"
                onPress={() => {
                  const target =
                    sugaryHabit ??
                    addHabit({
                      sourceKind: 'database',
                      sourceCollection: 'nutrition.optional_habits',
                      sourceId: 'sugary_drinks_count',
                      name:
                        content.nutrition.optional_habits.find(
                          (h) => h.id === 'sugary_drinks_count'
                        )?.name ?? 'Sugary drinks today',
                    });
                  incrementHabitCount(target.id, 1, today);
                }}
              />
            </View>
          </SectionCard>

          {/* Supplement log (name and schedule only — NO dose!) */}
          <SectionCard
            testID="nutrition-supplement-log"
            title={t('learn.nutrition.supplementLogTitle')}>
            <Text tone="secondary">{t('learn.nutrition.supplementLogSubtitle')}</Text>
            {hasBiotinLogged ? (
              <CautionCard
                testID="biotin-blood-test-notice"
                title={t('learn.nutrition.cautionsTitle')}
                body={t('learn.nutrition.biotinNotice')}
              />
            ) : null}
            <TextInput
              testID="supplement-name-input"
              value={supplementName}
              onChangeText={setSupplementName}
              placeholder={t('learn.nutrition.supplementNamePlaceholder')}
              placeholderTextColor={theme.colors.textSecondary}
              style={{
                backgroundColor: theme.colors.bgCardRaised,
                color: theme.colors.textPrimary,
                padding: theme.spacing.s12,
                borderRadius: theme.radius.inner,
                minHeight: theme.minTouchTarget,
              }}
            />
            <PillButton
              testID="supplement-add-button"
              variant="secondary"
              leadingIcon={Plus}
              label={t('learn.nutrition.addSupplement')}
              disabled={!supplementName.trim()}
              onPress={() => {
                addSupplement(supplementName.trim(), { kind: 'daily', times: ['09:00'] });
                setSupplementName('');
              }}
            />
            {supplements.map((sup) => (
              <ListRow
                key={sup.id}
                icon={Trash2}
                title={sup.name}
                onPress={() => removeSupplement(sup.id)}
              />
            ))}
          </SectionCard>
        </View>
      ) : null}

      <NotMedicalAdviceFooter />
    </Screen>
  );
}
