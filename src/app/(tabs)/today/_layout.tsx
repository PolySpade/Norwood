import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';

export default function TodayLayout() {
  const { t } = useTranslation();
  return (
    <Stack>
      {/* The tab root draws its own title; pushed screens get the native header. */}
      <Stack.Screen name="index" options={{ title: t('tabs.today'), headerShown: false }} />
    </Stack>
  );
}
