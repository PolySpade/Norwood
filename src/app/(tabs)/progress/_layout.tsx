import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';

export default function ProgressLayout() {
  const { t } = useTranslation();
  return (
    <Stack>
      {/* The tab root draws its own title; pushed screens get the native header. */}
      <Stack.Screen name="index" options={{ title: t('tabs.progress'), headerShown: false }} />
    </Stack>
  );
}
