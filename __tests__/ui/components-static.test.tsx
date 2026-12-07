import { fireEvent, render } from '@testing-library/react-native';
import { Leaf, Search, SlidersHorizontal } from '@/ui/icons';
import fs from 'node:fs';
import path from 'node:path';
import { StyleSheet, Text as RNText } from 'react-native';

import { Badge } from '@/ui/components/Badge';
import { CautionCard } from '@/ui/components/CautionCard';
import { Chip } from '@/ui/components/Chip';
import { HeroHeader } from '@/ui/components/HeroHeader';
import { IconButton } from '@/ui/components/IconButton';
import { ListRow } from '@/ui/components/ListRow';
import { MediaCard } from '@/ui/components/MediaCard';
import { NavRow } from '@/ui/components/NavRow';
import { PlaceholderArt, placeholderArtSpec } from '@/ui/components/PlaceholderArt';
import { SectionCard } from '@/ui/components/SectionCard';
import { SegmentedTabs } from '@/ui/components/SegmentedTabs';
import { StatTriplet } from '@/ui/components/StatTriplet';
import { ToolbarRow } from '@/ui/components/ToolbarRow';
import { minTouchTarget, palettes } from '@/ui/theme/tokens';

jest.mock('react-native-safe-area-context', () => {
  const actual = jest.requireActual('react-native-safe-area-context');
  return { ...actual, useSafeAreaInsets: () => ({ top: 24, right: 0, bottom: 0, left: 0 }) };
});

const COMPONENT_DIR = path.resolve(__dirname, '../../src/ui/components');
const OWN_FILES = [
  'SectionCard',
  'Chip',
  'SegmentedTabs',
  'ToolbarRow',
  'ListRow',
  'NavRow',
  'StatTriplet',
  'Badge',
  'GradeBadge',
  'IconButton',
  'CautionCard',
  'MediaCard',
  'HeroHeader',
  'PlaceholderArt',
];

function flat(style: unknown): Record<string, unknown> {
  const resolved = typeof style === 'function' ? style({ pressed: false }) : style;
  return StyleSheet.flatten(resolved as never) as Record<string, unknown>;
}

describe('colour literals', () => {
  it.each(OWN_FILES)('%s.tsx takes every colour from the tokens', (name) => {
    const source = fs.readFileSync(path.join(COMPONENT_DIR, `${name}.tsx`), 'utf8');
    expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
  });
});

describe('SectionCard', () => {
  it('renders its title as a header and its children', async () => {
    const view = await render(
      <SectionCard title="Card title" testID="card">
        <RNText>child</RNText>
      </SectionCard>,
    );
    expect(view.getByText('Card title').props.accessibilityRole).toBe('header');
    expect(view.getByText('child')).toBeTruthy();
    expect(view.queryByRole('link')).toBeNull();
  });

  it('shows the action as a link that names its card and fires', async () => {
    const onAction = jest.fn();
    const view = await render(
      <SectionCard title="Card title" actionLabel="See all" onAction={onAction} />,
    );
    const link = view.getByRole('link');
    expect(link.props.accessibilityLabel).toBe('See all, Card title');
    expect(flat(link.props.style).minHeight).toBeGreaterThanOrEqual(44);
    await fireEvent.press(link);
    expect(onAction).toHaveBeenCalledTimes(1);
  });
});

describe('Chip', () => {
  it('exposes selection through state, fill and weight, not colour alone', async () => {
    const on = await render(<Chip label="On" selected testID="chip" />);
    const selected = on.getByTestId('chip');
    expect(selected.props.accessibilityState).toEqual({ selected: true });
    expect(flat(selected.props.style).backgroundColor).toBe(palettes.light.accent);
    expect(flat(on.getByText('On').props.style).fontWeight).toBe('700');
    expect(flat(on.getByText('On').props.style).color).toBe(palettes.light.textOnAccent);
    await on.unmount();

    const off = await render(<Chip label="Off" selected={false} testID="chip" />);
    const unselected = off.getByTestId('chip');
    expect(unselected.props.accessibilityState).toEqual({ selected: false });
    expect(flat(off.getByText('Off').props.style).fontWeight).toBe('500');
    expect(flat(unselected.props.style).minHeight).toBeGreaterThanOrEqual(44);
  });
});

describe('SegmentedTabs', () => {
  it('is a tablist of tabs with one selected, and reports changes', async () => {
    const onChange = jest.fn();
    const view = await render(
      <SegmentedTabs
        testID="tabs"
        accessibilityLabel="Sections"
        items={[
          { key: 'a', label: 'First' },
          { key: 'b', label: 'Second' },
        ]}
        value="a"
        onChange={onChange}
      />,
    );
    expect(view.getByTestId('tabs').props.accessibilityRole).toBe('tablist');
    const tabs = view.getAllByRole('tab');
    expect(tabs).toHaveLength(2);
    expect(tabs.map((t) => t.props.accessibilityState.selected)).toEqual([true, false]);
    await fireEvent.press(view.getByTestId('tabs-b'));
    expect(onChange).toHaveBeenCalledWith('b');
  });
});

describe('ToolbarRow', () => {
  it('renders each action as a labelled button with dividers between them', async () => {
    const onSearch = jest.fn();
    const view = await render(
      <ToolbarRow
        testID="bar"
        actions={[
          { key: 'filter', label: 'Filters', icon: SlidersHorizontal, onPress: jest.fn() },
          { key: 'search', label: 'Search', icon: Search, onPress: onSearch },
        ]}
      />,
    );
    expect(view.getAllByRole('button')).toHaveLength(2);
    expect(view.getAllByTestId('bar-divider')).toHaveLength(1);
    const search = view.getByLabelText('Search');
    expect(flat(search.props.style).minHeight).toBeGreaterThanOrEqual(44);
    await fireEvent.press(search);
    expect(onSearch).toHaveBeenCalledTimes(1);
  });
});

describe('ListRow', () => {
  it('is a button labelled with title and caption when pressable', async () => {
    const onPress = jest.fn();
    const view = await render(
      <ListRow testID="row" icon={Leaf} title="Title" caption="Caption" onPress={onPress} />,
    );
    const row = view.getByTestId('row');
    expect(row.props.accessibilityRole).toBe('button');
    expect(row.props.accessibilityLabel).toBe('Title, Caption');
    expect(view.queryByTestId('row-check')).toBeNull();
    await fireEvent.press(row);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('shows a check icon and selected state when selected', async () => {
    const view = await render(
      <ListRow testID="row" icon={Leaf} title="Title" selected onPress={jest.fn()} />,
    );
    expect(view.getByTestId('row').props.accessibilityState).toEqual({ selected: true });
    expect(view.getByTestId('row-check')).toBeTruthy();
  });

  it('renders trailing content and is not a button without onPress', async () => {
    const view = await render(
      <ListRow testID="row" icon={Leaf} title="Title" trailing={<RNText>08:00</RNText>} />,
    );
    expect(view.getByText('08:00')).toBeTruthy();
    expect(view.getByTestId('row').props.accessibilityRole).toBeUndefined();
  });
});

describe('NavRow', () => {
  it('is a labelled button that fires', async () => {
    const onPress = jest.fn();
    const view = await render(<NavRow title="About" onPress={onPress} />);
    const row = view.getByRole('button');
    expect(row.props.accessibilityLabel).toBe('About');
    expect(flat(row.props.style).minHeight).toBeGreaterThanOrEqual(44);
    await fireEvent.press(row);
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('StatTriplet', () => {
  it('renders three labelled values', async () => {
    const view = await render(
      <StatTriplet
        items={[
          { label: 'One', value: '1' },
          { label: 'Two', value: '2' },
          { label: 'Three', value: '3' },
        ]}
      />,
    );
    expect(view.getByLabelText('One: 1')).toBeTruthy();
    expect(view.getByLabelText('Two: 2')).toBeTruthy();
    expect(view.getByLabelText('Three: 3')).toBeTruthy();
    expect(flat(view.getByText('2').props.style).color).toBe(palettes.light.accentText);
  });
});

describe('Badge', () => {
  it.each(['accent', 'neutral', 'onImage'] as const)('renders the %s tone', async (tone) => {
    const view = await render(<Badge label="12" tone={tone} testID="badge" />);
    expect(view.getByText('12')).toBeTruthy();
    expect(typeof flat(view.getByTestId('badge').props.style).backgroundColor).toBe('string');
  });

  it('never puts light text on the lime fill', async () => {
    const view = await render(<Badge label="12" testID="badge" />);
    expect(flat(view.getByTestId('badge').props.style).backgroundColor).toBe(palettes.light.accent);
    expect(flat(view.getByText('12').props.style).color).toBe(palettes.light.textOnAccent);
  });
});

describe('IconButton', () => {
  it('exposes its label, role and a full-size touch target', async () => {
    const onPress = jest.fn();
    const view = await render(
      <IconButton testID="btn" icon={Search} accessibilityLabel="Search" onPress={onPress} />,
    );
    const button = view.getByLabelText('Search');
    expect(button.props.accessibilityRole).toBe('button');
    const style = flat(button.props.style);
    expect(style.width).toBeGreaterThanOrEqual(minTouchTarget);
    expect(style.height).toBeGreaterThanOrEqual(minTouchTarget);
    await fireEvent.press(button);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('requires an accessibility label at the type level', () => {
    // @ts-expect-error accessibilityLabel is required for icon-only buttons.
    const element = <IconButton icon={Search} />;
    expect(element).toBeTruthy();
  });

  it.each(['raised', 'onImage', 'round'] as const)('renders the %s variant', async (variant) => {
    const view = await render(
      <IconButton icon={Search} accessibilityLabel="Search" variant={variant} />,
    );
    expect(view.getByRole('button')).toBeTruthy();
  });
});

describe('CautionCard', () => {
  it('uses the caution colour with an icon, never the accent', async () => {
    const onAction = jest.fn();
    const view = await render(
      <CautionCard
        testID="caution"
        title="Heads up"
        body="Plain sentence."
        actionLabel="More"
        onAction={onAction}
      />,
    );
    const card = flat(view.getByTestId('caution').props.style);
    expect(card.backgroundColor).toBe(palettes.light.cautionSoft);
    expect(card.backgroundColor).not.toBe(palettes.light.accentSoft);
    expect(flat(view.getByText('Heads up').props.style).color).toBe(palettes.light.caution);
    expect(view.getByTestId('caution-icon')).toBeTruthy();
    expect(view.getByText('Plain sentence.')).toBeTruthy();
    await fireEvent.press(view.getByTestId('caution-action'));
    expect(onAction).toHaveBeenCalledTimes(1);
  });
});

describe('PlaceholderArt', () => {
  it('is decorative and hidden from assistive tech', async () => {
    const view = await render(<PlaceholderArt seed="x" testID="art" />);
    const art = view.getByTestId('art', { includeHiddenElements: true });
    expect(art.props.accessible).toBe(false);
    expect(art.props.importantForAccessibility).toBe('no-hide-descendants');
  });

  it('is deterministic per seed and varies across seeds', () => {
    expect(placeholderArtSpec('daily_4')).toEqual(placeholderArtSpec('daily_4'));
    const specs = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((s) =>
      JSON.stringify(placeholderArtSpec(s)),
    );
    expect(new Set(specs).size).toBeGreaterThan(1);
  });
});

describe('MediaCard', () => {
  it('is one button labelled with title and metadata, plus a labelled corner action', async () => {
    const onPress = jest.fn();
    const onAction = jest.fn();
    const view = await render(
      <MediaCard
        testID="media"
        title="Routine"
        meta={['4 min', 'Daily']}
        onPress={onPress}
        action={{ icon: Search, accessibilityLabel: 'Details', onPress: onAction }}
      />,
    );
    const card = view.getByTestId('media-press');
    expect(card.props.accessibilityRole).toBe('button');
    expect(card.props.accessibilityLabel).toBe('Routine, 4 min, Daily');
    expect(view.getByText('4 min')).toBeTruthy();
    await fireEvent.press(card);
    await fireEvent.press(view.getByLabelText('Details'));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it('does not truncate its title', async () => {
    const view = await render(<MediaCard title="A long routine title" />);
    expect(view.getByText('A long routine title').props.numberOfLines).toBeUndefined();
  });
});

describe('HeroHeader', () => {
  it('shows title, badges and a labelled back button below the top inset', async () => {
    const onBack = jest.fn();
    const view = await render(
      <HeroHeader
        testID="hero"
        title="Routine"
        badges={['4 min', 'Daily']}
        onBack={onBack}
        backLabel="Back"
      />,
    );
    expect(view.getByText('Routine').props.accessibilityRole).toBe('header');
    expect(view.getByText('4 min')).toBeTruthy();
    expect(view.getByText('Daily')).toBeTruthy();
    expect(flat(view.getByTestId('hero').props.style).minHeight).toBeGreaterThan(24);
    await fireEvent.press(view.getByLabelText('Back'));
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
