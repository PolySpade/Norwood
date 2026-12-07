import { LinearGradient } from 'expo-linear-gradient';
import { ChevronLeft } from '@/ui/icons';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/ui/theme';

import { Badge } from './Badge';
import { IconButton } from './IconButton';
import { PlaceholderArt } from './PlaceholderArt';
import { Text } from './Text';

export type HeroHeaderProps = {
  /** Already translated. */
  title: string;
  /** White pill badges under the title, e.g. length and frequency. */
  badges?: readonly string[];
  /** Fills the header. Defaults to abstract placeholder art seeded by the title. */
  image?: ReactNode;
  onBack: () => void;
  /** Accessibility label for the back button. Already translated. */
  backLabel: string;
  testID?: string;
};

const MIN_HEIGHT = 280;

/**
 * Full-bleed header for detail screens: rounded bottom corners, back button
 * top-left below the status bar, title and badges bottom-left over a scrim.
 */
export function HeroHeader({ title, badges, image, onBack, backLabel, testID }: HeroHeaderProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      testID={testID}
      style={{
        minHeight: MIN_HEIGHT + insets.top,
        borderBottomLeftRadius: theme.radius.sheet,
        borderBottomRightRadius: theme.radius.sheet,
        overflow: 'hidden',
        backgroundColor: theme.colors.bgCard,
        justifyContent: 'space-between',
      }}>
      <View style={StyleSheet.absoluteFill}>
        {image ?? <PlaceholderArt seed={title} style={{ flex: 1 }} />}
      </View>
      <View
        style={{
          paddingTop: insets.top + theme.spacing.s8,
          paddingHorizontal: theme.spacing.s12,
          alignItems: 'flex-start',
        }}>
        <IconButton
          testID={testID ? `${testID}-back` : undefined}
          variant="onImage"
          icon={ChevronLeft}
          accessibilityLabel={backLabel}
          onPress={onBack}
        />
      </View>
      <LinearGradient
        colors={['transparent', theme.colors.scrim]}
        style={{
          paddingTop: theme.spacing.s32,
          paddingHorizontal: theme.layout.screenPadding,
          paddingBottom: theme.spacing.s24,
          gap: theme.spacing.s12,
        }}>
        <Text variant="title" style={{ color: theme.colors.textOnImage }}>
          {title}
        </Text>
        {badges && badges.length > 0 ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.s8 }}>
            {badges.map((badge) => (
              <Badge key={badge} tone="onImage" label={badge} />
            ))}
          </View>
        ) : null}
      </LinearGradient>
    </View>
  );
}
