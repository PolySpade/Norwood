import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { User } from '@/ui/icons';
import { galleryStrings } from '@/dev/gallery-strings';
import { PillButton, PlaceholderScreen } from '@/ui/components';
import { useTheme } from '@/ui/theme';

/** Development builds only: the way into the Style gallery. */
function DevGalleryLink() {
  const router = useRouter();
  const theme = useTheme();
  return (
    <View style={{ padding: theme.layout.screenPadding }}>
      <PillButton
        testID="open-style-gallery"
        variant="secondary"
        label={galleryStrings.openGallery}
        onPress={() => router.push('/dev/gallery')}
      />
    </View>
  );
}

/** Opened from the Today header. The root stack supplies the back button. */
export default function ProfileScreen() {
  const { t } = useTranslation();
  return (
    <PlaceholderScreen
      icon={User}
      title={t('screens.profile.title')}
      description={t('screens.profile.placeholder')}
      footer={__DEV__ ? <DevGalleryLink /> : undefined}
    />
  );
}
