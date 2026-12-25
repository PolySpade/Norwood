import type { ReactNode } from 'react';
import { ScrollView, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { maxContentWidth, useTheme } from '@/ui/theme';

export type ScreenProps = {
  children: ReactNode;
  /** Set false for screens that manage their own scrolling (lists, players). */
  scroll?: boolean;
  /** Pinned below the content and always visible, e.g. the Learn notice. */
  footer?: ReactNode;
  /**
   * Safe-area edges to pad. Defaults to top and sides, plus bottom when a
   * footer is pinned. Pass without 'top' on screens that show a stack header.
   */
  edges?: readonly Edge[];
  contentStyle?: StyleProp<ViewStyle>;
  testID?: string;
};

export function Screen({ children, scroll = true, footer, edges, contentStyle, testID }: ScreenProps) {
  const theme = useTheme();
  const safeEdges: readonly Edge[] =
    edges ?? (footer ? ['top', 'left', 'right', 'bottom'] : ['top', 'left', 'right']);

  const content: StyleProp<ViewStyle> = [
    {
      width: '100%',
      maxWidth: maxContentWidth,
      alignSelf: 'center',
      paddingHorizontal: theme.layout.screenPadding,
      // Under a stack header the header already gives the space above.
      paddingTop: safeEdges.includes('top') ? theme.spacing.s24 : theme.spacing.s4,
      paddingBottom: theme.spacing.s24,
      gap: theme.layout.cardGap,
    },
    contentStyle,
  ];

  return (
    <SafeAreaView
      testID={testID}
      edges={safeEdges}
      style={{ flex: 1, backgroundColor: theme.colors.bgBase }}>
      {scroll ? (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={content}
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, content]}>{children}</View>
      )}
      {footer}
    </SafeAreaView>
  );
}
