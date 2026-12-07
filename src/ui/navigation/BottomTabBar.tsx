import { Plus, type LucideIcon } from '@/ui/icons';
import { useState } from 'react';
import { Animated, Pressable, View } from 'react-native';

import { Text } from '@/ui/components/Text';
import { useTheme } from '@/ui/theme';

import { useReduceMotion } from './useReduceMotion';

export type TabBarItem = {
  key: string;
  /** Already translated. */
  label: string;
  icon: LucideIcon;
  selected: boolean;
  onPress: () => void;
  onLongPress?: () => void;
};

export type BottomTabBarProps = {
  /** The tabs, in order. The add button sits in the middle of them. */
  items: readonly TabBarItem[];
  onAddPress: () => void;
  /** Already translated accessibility labels. */
  addLabel: string;
  listLabel: string;
  /** Bottom safe-area inset. */
  bottomInset?: number;
};

const ADD_SIZE = 58;
const ADD_LIFT = 18;
const ICON_SIZE = 24;
const ICON_STROKE = 1.75;
const INDICATOR_WIDTH = 16;
const INDICATOR_HEIGHT = 4;

/**
 * The app's tab bar: two tabs, a raised lime add button, two tabs. The add
 * button carries the only shadow in the app.
 */
export function BottomTabBar({
  items,
  onAddPress,
  addLabel,
  listLabel,
  bottomInset = 0,
}: BottomTabBarProps) {
  const theme = useTheme();
  const middle = Math.ceil(items.length / 2);

  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={listLabel}
      testID="bottom-tab-bar"
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        backgroundColor: theme.colors.bgBase,
        paddingTop: theme.spacing.s8,
        paddingBottom: bottomInset + theme.spacing.s4,
        paddingHorizontal: theme.spacing.s8,
      }}>
      {items.slice(0, middle).map((item) => (
        <TabButton key={item.key} item={item} />
      ))}
      <AddButton label={addLabel} onPress={onAddPress} />
      {items.slice(middle).map((item) => (
        <TabButton key={item.key} item={item} />
      ))}
    </View>
  );
}

function TabButton({ item }: { item: TabBarItem }) {
  const theme = useTheme();
  const Icon = item.icon;
  const color = item.selected ? theme.colors.accentText : theme.colors.textInactive;

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={item.label}
      accessibilityState={{ selected: item.selected }}
      onPress={item.onPress}
      onLongPress={item.onLongPress}
      testID={`tab-${item.key}`}
      style={{
        flex: 1,
        minHeight: theme.minTouchTarget,
        alignItems: 'center',
        justifyContent: 'center',
        gap: theme.spacing.s4,
      }}>
      <Icon size={ICON_SIZE} strokeWidth={ICON_STROKE} color={color} />
      <Text variant="label" tone={item.selected ? 'default' : 'inactive'} numberOfLines={1}>
        {item.label}
      </Text>
      {/* Selection is shown by this bar as well as by colour. */}
      <View
        testID={item.selected ? `tab-${item.key}-indicator` : undefined}
        style={{
          width: INDICATOR_WIDTH,
          height: INDICATOR_HEIGHT,
          borderRadius: theme.radius.pill,
          backgroundColor: item.selected ? theme.colors.accentText : 'transparent',
        }}
      />
    </Pressable>
  );
}

function AddButton({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme();
  const reduceMotion = useReduceMotion();
  const [scale] = useState(() => new Animated.Value(1));

  const animateTo = (value: number) => {
    if (reduceMotion) {
      scale.setValue(1);
      return;
    }
    Animated.spring(scale, {
      toValue: value,
      useNativeDriver: true,
      speed: 28,
      bounciness: 8,
    }).start();
  };

  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        onPressIn={() => animateTo(0.92)}
        onPressOut={() => animateTo(1)}
        testID="tab-add"
        style={{ marginTop: -ADD_LIFT }}>
        {({ pressed }) => (
          <Animated.View
            style={{
              width: ADD_SIZE,
              height: ADD_SIZE,
              borderRadius: theme.radius.pill,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: pressed ? theme.colors.accentPressed : theme.colors.accent,
              transform: [{ scale }],
              // The one soft shadow in the app.
              shadowColor: theme.colors.shadow,
              shadowOpacity: 0.35,
              shadowRadius: 10,
              shadowOffset: { width: 0, height: 6 },
              elevation: 6,
            }}>
            <Plus size={28} strokeWidth={2} color={theme.colors.textOnAccent} />
          </Animated.View>
        )}
      </Pressable>
    </View>
  );
}
