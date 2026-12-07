import {
  ArrowRight,
  ArrowUpDown,
  BookOpen,
  CalendarCheck,
  ChartColumn,
  ChevronLeft,
  Leaf,
  Search,
  SlidersHorizontal,
  Star,
} from '@/ui/icons';
import { useEffect, useState, type ReactNode } from 'react';
import { Appearance, View } from 'react-native';

import { getContent } from '@/content';
import {
  Badge,
  CautionCard,
  Chip,
  CountdownOverlay,
  GradeBadge,
  HeroHeader,
  IconButton,
  ListRow,
  MediaCard,
  NavRow,
  PillButton,
  PillButtonPair,
  PlaceholderArt,
  ProgressBar,
  ProgressRing,
  Screen,
  SectionCard,
  SegmentedTabs,
  StatNumber,
  StatTriplet,
  SuccessPanel,
  Text,
  ToolbarRow,
  type EvidenceGrade,
} from '@/ui/components';
import { AddSheet } from '@/ui/navigation/AddSheet';
import { BottomTabBar } from '@/ui/navigation/BottomTabBar';
import { useTheme, type Palette, type TextVariant } from '@/ui/theme';

import { galleryStrings as s } from './gallery-strings';

type SchemeChoice = 'system' | 'dark' | 'light';

const GRADES: readonly EvidenceGrade[] = ['A', 'B', 'C', 'D', 'W'];
const STEP_SECONDS = 10;
/** Room for the numeral over the illustration; grows with larger text. */
const COUNTDOWN_MIN_HEIGHT = 440;
const TAB_ICONS = [CalendarCheck, ChartColumn, Leaf, BookOpen] as const;

function noop() {}

/** A labelled group of previews. */
function Group({ title, children }: { title: string; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View testID={`gallery-group-${title}`} style={{ gap: theme.spacing.s12 }}>
      <Text variant="cardTitle" tone="secondary">
        {title}
      </Text>
      {children}
    </View>
  );
}

function SchemeControl() {
  const [choice, setChoice] = useState<SchemeChoice>('system');

  // Hand the scheme back to the system when the gallery closes.
  useEffect(() => () => Appearance.setColorScheme('unspecified'), []);

  const onChange = (next: SchemeChoice) => {
    setChoice(next);
    Appearance.setColorScheme(next === 'system' ? 'unspecified' : next);
  };

  return (
    <Group title={s.scheme.heading}>
      <SegmentedTabs
        testID="gallery-scheme"
        accessibilityLabel={s.scheme.listLabel}
        items={[
          { key: 'system', label: s.scheme.system },
          { key: 'dark', label: s.scheme.dark },
          { key: 'light', label: s.scheme.light },
        ]}
        value={choice}
        onChange={onChange}
      />
    </Group>
  );
}

function Tokens() {
  const theme = useTheme();
  const colourNames = Object.keys(theme.colors) as (keyof Palette)[];
  const variants = Object.keys(theme.typography) as TextVariant[];

  return (
    <>
      <Group title={s.sections.colours}>
        <SectionCard>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.s12 }}>
            {colourNames.map((name) => (
              <View key={name} style={{ width: '30%', gap: theme.spacing.s4 }}>
                <View
                  testID={`gallery-swatch-${name}`}
                  style={{
                    height: theme.minTouchTarget,
                    borderRadius: theme.radius.small,
                    backgroundColor: theme.colors[name],
                    borderWidth: 1,
                    borderColor: theme.colors.outline,
                  }}
                />
                <Text variant="caption" tone="secondary">
                  {name}
                </Text>
              </View>
            ))}
          </View>
        </SectionCard>
      </Group>

      <Group title={s.sections.type}>
        <SectionCard>
          {variants.map((variant) => (
            <View key={variant} style={{ gap: theme.spacing.s4 }}>
              <Text variant="caption" tone="secondary">
                {`${variant} ${theme.typography[variant].fontSize}/${theme.typography[variant].fontWeight}`}
              </Text>
              <Text variant={variant}>{variant === 'display' ? s.displaySample : s.typeSample}</Text>
            </View>
          ))}
        </SectionCard>
      </Group>

      <Group title={s.sections.radii}>
        <SectionCard>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.s12 }}>
            {(Object.keys(theme.radius) as (keyof typeof theme.radius)[]).map((name) => (
              <View key={name} style={{ alignItems: 'center', gap: theme.spacing.s4 }}>
                <View
                  style={{
                    width: 72,
                    height: 72,
                    borderRadius: theme.radius[name],
                    backgroundColor: theme.colors.bgCardRaised,
                  }}
                />
                <Text variant="caption" tone="secondary">
                  {`${name} ${theme.radius[name]}`}
                </Text>
              </View>
            ))}
          </View>
        </SectionCard>
      </Group>

      <Group title={s.sections.spacing}>
        <SectionCard>
          {(Object.keys(theme.spacing) as (keyof typeof theme.spacing)[]).map((name) => (
            <View
              key={name}
              style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s12 }}>
              <View
                style={{
                  width: theme.spacing[name],
                  height: theme.spacing.s12,
                  backgroundColor: theme.colors.accentStroke,
                }}
              />
              <Text variant="caption" tone="secondary">
                {name}
              </Text>
            </View>
          ))}
        </SectionCard>
      </Group>
    </>
  );
}

function ProgressDemo() {
  const theme = useTheme();
  const [value, setValue] = useState(0.4);
  const step = (delta: number) =>
    setValue((current) => Math.min(1, Math.max(0, Math.round((current + delta) * 10) / 10)));

  return (
    <Group title={s.sections.progress}>
      <SectionCard>
        <ProgressBar
          testID="gallery-progress-bar"
          value={value}
          label={`${Math.round(value * 100)}%`}
          accessibilityLabel={s.progress.barLabel}
        />
        <View style={{ alignItems: 'center' }}>
          <ProgressRing
            testID="gallery-progress-ring"
            rings={[
              { value, accessibilityLabel: s.progress.ringOuter },
              { value: value * 0.75, accessibilityLabel: s.progress.ringMiddle },
              { value: value * 0.5, accessibilityLabel: s.progress.ringInner },
            ]}>
            <Text variant="cardTitle" tone="accent">{`${Math.round(value * 100)}%`}</Text>
          </ProgressRing>
        </View>
        <View style={{ flexDirection: 'row', gap: theme.spacing.s8 }}>
          <PillButton
            testID="gallery-progress-less"
            variant="secondary"
            label={s.progress.less}
            onPress={() => step(-0.2)}
            style={{ flex: 1 }}
          />
          <PillButton
            testID="gallery-progress-more"
            label={s.progress.more}
            onPress={() => step(0.2)}
            style={{ flex: 1 }}
          />
        </View>
      </SectionCard>
    </Group>
  );
}

function CountdownDemo() {
  const theme = useTheme();
  const steps = s.countdown.steps;
  const [stepIndex, setStepIndex] = useState(0);
  const [seconds, setSeconds] = useState(STEP_SECONDS);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return undefined;
    const id = setInterval(() => {
      setSeconds((current) => (current > 0 ? current - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [running]);

  const goTo = (index: number) => {
    setStepIndex(index);
    setSeconds(STEP_SECONDS);
  };

  const progress = (stepIndex + (STEP_SECONDS - seconds) / STEP_SECONDS) / steps.length;

  return (
    <Group title={s.sections.countdown}>
      <View
        style={{
          minHeight: COUNTDOWN_MIN_HEIGHT,
          borderRadius: theme.radius.card,
          overflow: 'hidden',
          backgroundColor: theme.colors.bgCard,
          padding: theme.spacing.s16,
        }}>
        <CountdownOverlay
          testID="gallery-countdown"
          seconds={seconds}
          stepName={steps[stepIndex]}
          progress={progress}
          timeLabel={s.countdown.secondsLeft(seconds)}
          progressLabel={s.countdown.progressLabel}
          previous={{
            label: s.buttons.previous,
            onPress: () => goTo(stepIndex - 1),
            disabled: stepIndex === 0,
          }}
          next={{
            label: s.buttons.next,
            onPress: () => goTo(stepIndex + 1),
            disabled: stepIndex === steps.length - 1,
          }}
          onSeeAllSteps={noop}
          seeAllStepsLabel={s.countdown.seeAll}>
          <PlaceholderArt seed="gallery-countdown" style={{ flex: 1 }} />
        </CountdownOverlay>
      </View>
      <PillButton
        testID="gallery-countdown-toggle"
        variant="secondary"
        label={running ? s.countdown.pause : s.countdown.start}
        onPress={() => setRunning((current) => !current)}
      />
    </Group>
  );
}

function TabBarDemo() {
  const theme = useTheme();
  const [selected, setSelected] = useState(0);
  const [sheetOpen, setSheetOpen] = useState(false);

  return (
    <>
      <Group title={s.sections.tabBar}>
        <View style={{ borderRadius: theme.radius.inner, paddingTop: theme.spacing.s24 }}>
          <BottomTabBar
            listLabel={s.tabBar.listLabel}
            addLabel={s.tabBar.add}
            onAddPress={() => setSheetOpen(true)}
            items={s.tabBar.tabs.map((label, index) => ({
              key: label,
              label,
              icon: TAB_ICONS[index],
              selected: index === selected,
              onPress: () => setSelected(index),
            }))}
          />
        </View>
      </Group>
      <Group title={s.sections.addSheet}>
        <PillButton
          testID="gallery-open-add-sheet"
          variant="secondary"
          label={s.addSheet.open}
          onPress={() => setSheetOpen(true)}
        />
      </Group>
      <AddSheet visible={sheetOpen} onClose={() => setSheetOpen(false)} />
    </>
  );
}

export type GalleryScreenProps = {
  onBack: () => void;
};

/**
 * Development-only preview of every UI component. Sample copy comes from
 * `gallery-strings.ts`; grade descriptions come from the content database.
 */
export function GalleryScreen({ onBack }: GalleryScreenProps) {
  const theme = useTheme();
  const gradeScale = getContent().meta.grade_scale;
  const [chipOne, setChipOne] = useState(true);
  const [chipTwo, setChipTwo] = useState(false);
  const [tab, setTab] = useState<string>(s.chips.tabs[0]);
  const [rowSelected, setRowSelected] = useState(true);

  return (
    <Screen testID="style-gallery" contentStyle={{ gap: theme.spacing.s32 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s8 }}>
        <IconButton
          testID="gallery-back"
          icon={ChevronLeft}
          accessibilityLabel={s.back}
          onPress={onBack}
        />
        <View style={{ flex: 1 }}>
          <Text variant="title">{s.title}</Text>
          <Text variant="caption" tone="secondary">
            {s.subtitle}
          </Text>
        </View>
      </View>

      <SchemeControl />
      <Tokens />

      <Group title={s.sections.sectionCard}>
        <SectionCard title={s.card.title} actionLabel={s.card.action} onAction={noop}>
          <Text>{s.card.body}</Text>
        </SectionCard>
        <SectionCard>
          <Text>{s.card.plain}</Text>
        </SectionCard>
      </Group>

      <Group title={s.sections.pillButton}>
        <PillButton label={s.buttons.primary} onPress={noop} />
        <PillButton variant="secondary" label={s.buttons.secondary} onPress={noop} />
        <PillButton label={s.buttons.withIcon} trailingIcon={ArrowRight} onPress={noop} />
        <PillButton label={s.buttons.disabled} disabled onPress={noop} />
        <PillButton label={s.buttons.busy} busy onPress={noop} />
        <View
          style={{
            backgroundColor: theme.colors.bgInverse,
            borderRadius: theme.radius.inner,
            padding: theme.spacing.s16,
          }}>
          <PillButton variant="inverse" label={s.buttons.inverse} onPress={noop} />
        </View>
        <PillButtonPair
          previous={{ label: s.buttons.previous, onPress: noop }}
          next={{ label: s.buttons.next, onPress: noop }}
        />
      </Group>

      <Group title={s.sections.chips}>
        <View style={{ flexDirection: 'row', gap: theme.spacing.s8 }}>
          <Chip
            testID="gallery-chip-one"
            label={s.chips.one}
            selected={chipOne}
            onPress={() => setChipOne((current) => !current)}
          />
          <Chip
            testID="gallery-chip-two"
            label={s.chips.two}
            selected={chipTwo}
            onPress={() => setChipTwo((current) => !current)}
          />
        </View>
        <SegmentedTabs
          testID="gallery-tabs"
          accessibilityLabel={s.chips.tabsLabel}
          items={s.chips.tabs.map((label) => ({ key: label, label }))}
          value={tab}
          onChange={setTab}
        />
      </Group>

      <Group title={s.sections.toolbar}>
        <ToolbarRow
          actions={[
            { key: 'filters', label: s.toolbar.filters, icon: SlidersHorizontal, onPress: noop },
            { key: 'sorting', label: s.toolbar.sorting, icon: ArrowUpDown, onPress: noop },
            { key: 'search', label: s.toolbar.search, icon: Search, onPress: noop },
          ]}
        />
      </Group>

      <Group title={s.sections.listRow}>
        <SectionCard>
          <ListRow icon={Leaf} title={s.rows.title} caption={s.rows.caption} onPress={noop} />
          <ListRow
            testID="gallery-row-selected"
            icon={Star}
            title={s.rows.selected}
            caption={s.rows.caption}
            selected={rowSelected}
            onPress={() => setRowSelected((current) => !current)}
          />
          <ListRow
            icon={CalendarCheck}
            title={s.rows.trailing}
            trailing={
              <Text variant="label" tone="secondary">
                {s.rows.trailingValue}
              </Text>
            }
            onPress={noop}
          />
          <ListRow icon={BookOpen} title={s.rows.static} />
        </SectionCard>
      </Group>

      <Group title={s.sections.navRow}>
        <SectionCard>
          <NavRow title={s.rows.navOne} onPress={noop} />
          <NavRow title={s.rows.navTwo} onPress={noop} showDivider={false} />
        </SectionCard>
      </Group>

      <Group title={s.sections.statTriplet}>
        <SectionCard>
          <StatTriplet items={[s.triplet[0], s.triplet[1], s.triplet[2]]} />
        </SectionCard>
      </Group>

      <Group title={s.sections.statNumber}>
        <SectionCard>
          <StatNumber
            value={s.stat.value}
            unit={s.stat.unit}
            caption={s.stat.caption}
            accessibilityLabel={s.stat.label}
          />
        </SectionCard>
      </Group>

      <ProgressDemo />

      <Group title={s.sections.mediaCard}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.s12 }}>
          {s.media.titles.map((title, index) => (
            <View key={title} style={{ flexGrow: 1, flexBasis: '45%' }}>
              <MediaCard
                title={title}
                meta={s.media.meta}
                onPress={noop}
                action={
                  index === 0
                    ? { icon: Star, accessibilityLabel: s.media.action, onPress: noop }
                    : undefined
                }
              />
            </View>
          ))}
        </View>
      </Group>

      <Group title={s.sections.heroHeader}>
        <View style={{ borderRadius: theme.radius.card, overflow: 'hidden' }}>
          <HeroHeader
            title={s.hero.title}
            badges={s.hero.badges}
            onBack={noop}
            backLabel={s.back}
          />
        </View>
      </Group>

      <Group title={s.sections.badge}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s8 }}>
          <Badge label={s.badges.accent} />
          <Badge tone="neutral" label={s.badges.neutral} />
          <View
            style={{
              backgroundColor: theme.colors.scrim,
              borderRadius: theme.radius.small,
              padding: theme.spacing.s8,
            }}>
            <Badge tone="onImage" label={s.badges.onImage} />
          </View>
        </View>
      </Group>

      <Group title={s.sections.gradeBadge}>
        <SectionCard>
          {GRADES.map((grade) => (
            <View
              key={grade}
              style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s12 }}>
              <GradeBadge
                testID={`gallery-grade-${grade}`}
                grade={grade}
                label={`${grade}: ${gradeScale[grade]}`}
              />
              <Text variant="caption" tone="secondary" style={{ flex: 1 }}>
                {gradeScale[grade]}
              </Text>
            </View>
          ))}
        </SectionCard>
      </Group>

      <Group title={s.sections.cautionCard}>
        <CautionCard
          title={s.caution.title}
          body={s.caution.body}
          actionLabel={s.caution.action}
          onAction={noop}
        />
      </Group>

      <Group title={s.sections.successPanel}>
        <SuccessPanel
          title={s.success.title}
          body={s.success.body}
          actionLabel={s.success.action}
          onAction={noop}
        />
      </Group>

      <CountdownDemo />
      <TabBarDemo />
    </Screen>
  );
}
