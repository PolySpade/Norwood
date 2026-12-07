import { Redirect, useRouter } from 'expo-router';

import { GalleryScreen } from '@/dev/GalleryScreen';

/**
 * Style gallery. Development builds only: release builds have no link to this
 * route, and opening it directly lands on Today.
 */
export default function GalleryRoute() {
  const router = useRouter();

  if (!__DEV__) {
    return <Redirect href="/today" />;
  }

  return (
    <GalleryScreen
      onBack={() => {
        if (router.canGoBack()) {
          router.back();
        } else {
          router.replace('/today');
        }
      }}
    />
  );
}
