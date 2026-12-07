import { useRouter } from 'expo-router';
import type { BottomTabBarProps as RouterTabBarProps } from 'expo-router/js-tabs';
import { BookOpen, CalendarCheck, ChartNoAxesColumn, Leaf, type LucideIcon } from '@/ui/icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AddSheet, type AddSheetAction } from './AddSheet';
import { BottomTabBar, type TabBarItem } from './BottomTabBar';

/** The tabs, in bar order. The add button is drawn between the middle two. */
export const TAB_ROUTES = ['today', 'progress', 'calm', 'learn'] as const;
export type TabRoute = (typeof TAB_ROUTES)[number];

const TAB_ICONS: Record<TabRoute, LucideIcon> = {
  today: CalendarCheck,
  progress: ChartNoAxesColumn,
  calm: Leaf,
  learn: BookOpen,
};

function isTabRoute(name: string): name is TabRoute {
  return (TAB_ROUTES as readonly string[]).includes(name);
}

/** Connects Expo Router's JavaScript tabs to our tab bar and the add sheet. */
export function RouterTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  insets,
}: RouterTabBarProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const [sheetOpen, setSheetOpen] = useState(false);

  const items: TabBarItem[] = state.routes.flatMap((route, index) => {
    if (!isTabRoute(route.name)) return [];
    const selected = state.index === index;
    const title = descriptors[route.key]?.options.title;
    return [
      {
        key: route.name,
        label: title ?? route.name,
        icon: TAB_ICONS[route.name],
        selected,
        onPress: () => {
          const event = emitter.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!selected && !event.defaultPrevented) {
            navigateToTab(route.key);
          }
        },
        onLongPress: () => {
          emitter.emit({ type: 'tabLongPress', target: route.key });
        },
      },
    ];
  });

  const handleSelectAction = (action: AddSheetAction) => {
    switch (action) {
      case 'routine':
        router.push('/care');
        break;
      case 'checkin':
        router.push('/(tabs)/calm');
        break;
      case 'photos':
        router.push('/photos');
        break;
      case 'treatment':
        router.push('/treatments/add');
        break;
    }
  };

  return (
    <>
      <BottomTabBar
        items={items}
        addLabel={t('tabs.add')}
        listLabel={t('tabs.listLabel')}
        bottomInset={insets.bottom}
        onAddPress={() => setSheetOpen(true)}
      />
      <AddSheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        onSelectAction={handleSelectAction}
      />
    </>
  );
}
