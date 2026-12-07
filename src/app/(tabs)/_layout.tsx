import { Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { RouterTabBar } from '@/ui/navigation/RouterTabBar';

/**
 * Four tabs with the add button between the middle two: Today, Progress,
 * [+], Calm, Learn. Profile is a stack screen at /profile, opened from the
 * Today header.
 */
export default function TabsLayout() {
  const { t } = useTranslation();

  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <RouterTabBar {...props} />}>
      <Tabs.Screen name="today" options={{ title: t('tabs.today') }} />
      <Tabs.Screen name="progress" options={{ title: t('tabs.progress') }} />
      <Tabs.Screen name="calm" options={{ title: t('tabs.calm') }} />
      <Tabs.Screen name="learn" options={{ title: t('tabs.learn') }} />
    </Tabs>
  );
}
