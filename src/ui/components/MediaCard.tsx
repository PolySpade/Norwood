import { LinearGradient } from 'expo-linear-gradient';
import type { LucideIcon } from '@/ui/icons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/ui/theme';

import { IconButton } from './IconButton';
import { PlaceholderArt } from './PlaceholderArt';
import { Text } from './Text';

export type MediaCardAction = {
  icon: LucideIcon;
  accessibilityLabel: string;
  onPress: () => void;
};

export type MediaCardProps = {
  /** Already translated. Wraps; never truncated. */
  title: string;
  /** Small metadata under the title, e.g. duration and frequency. */
  meta?: readonly string[];
  /** Fills the card. Defaults to abstract placeholder art seeded by the title. */
  image?: ReactNode;
  onPress?: () => void;
  /** Small icon button in the top-right corner. */
  action?: MediaCardAction;
  testID?: string;
};

const MIN_HEIGHT = 200;

/** Image card with a dark gradient at the bottom carrying a title and metadata. */
export function MediaCard({ title, meta, image, onPress, action, testID }: MediaCardProps) {
  const theme = useTheme();
  const label = meta && meta.length > 0 ? `${title}, ${meta.join(', ')}` : title;

  return (
    <View
      testID={testID}
      style={{
        minHeight: MIN_HEIGHT,
        borderRadius: theme.radius.card,
        overflow: 'hidden',
        backgroundColor: theme.colors.bgCard,
      }}>
      <Pressable
        testID={testID ? `${testID}-press` : undefined}
        onPress={onPress}
        disabled={onPress === undefined}
        accessibilityRole={onPress ? 'button' : undefined}
        accessibilityLabel={label}
        style={({ pressed }) => ({
          flexGrow: 1,
          minHeight: MIN_HEIGHT,
          justifyContent: 'flex-end',
          opacity: pressed ? 0.85 : 1,
        })}>
        <View style={StyleSheet.absoluteFill}>
          {image ?? <PlaceholderArt seed={title} style={{ flex: 1 }} />}
        </View>
        <LinearGradient
          colors={['transparent', theme.colors.scrim]}
          style={{
            // Leaves room for the corner button above the text.
            paddingTop: theme.minTouchTarget + theme.spacing.s24,
            paddingHorizontal: theme.spacing.s16,
            paddingBottom: theme.spacing.s16,
            gap: theme.spacing.s4,
          }}>
          <Text variant="bodyStrong" style={{ color: theme.colors.textOnImage }}>
            {title}
          </Text>
          {meta && meta.length > 0 ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: theme.spacing.s12 }}>
              {meta.map((item) => (
                <Text key={item} variant="caption" style={{ color: theme.colors.textOnImage }}>
                  {item}
                </Text>
              ))}
            </View>
          ) : null}
        </LinearGradient>
      </Pressable>
      {action ? (
        <View style={{ position: 'absolute', top: theme.spacing.s8, right: theme.spacing.s8 }}>
          <IconButton
            testID={testID ? `${testID}-action` : undefined}
            variant="onImage"
            icon={action.icon}
            accessibilityLabel={action.accessibilityLabel}
            onPress={action.onPress}
          />
        </View>
      ) : null}
    </View>
  );
}
