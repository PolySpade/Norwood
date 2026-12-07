import type { ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/ui/theme';

import { PillButtonPair, type PillButtonPairAction } from './PillButton';
import { ProgressBar } from './ProgressBar';
import { Text } from './Text';

export type CountdownOverlayProps = {
  /** Whole seconds left in the current step. The caller owns the timer. */
  seconds: number;
  /** Current step name, already translated or taken from the content database. */
  stepName: string;
  /** Overall progress through the routine, 0-1. */
  progress: number;
  /**
   * The remaining time as a spoken phrase, built by the caller. Read when a
   * screen-reader user focuses the timer; never announced on each tick.
   */
  timeLabel: string;
  /** What the progress bar measures, for screen readers. */
  progressLabel: string;
  previous: PillButtonPairAction;
  next: PillButtonPairAction;
  onSeeAllSteps?: () => void;
  seeAllStepsLabel?: string;
  /** Drawn behind the numeral: the head map or an illustration. */
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/**
 * Presentational countdown for guided players: a huge numeral over the
 * illustration, the step name, a thin progress bar and Previous/Next.
 * It holds no timer and makes no announcements of its own.
 */
export function CountdownOverlay({
  seconds,
  stepName,
  progress,
  timeLabel,
  progressLabel,
  previous,
  next,
  onSeeAllSteps,
  seeAllStepsLabel,
  children,
  style,
  testID = 'countdown-overlay',
}: CountdownOverlayProps) {
  const theme = useTheme();
  const shownSeconds = Number.isFinite(seconds) ? Math.max(0, Math.ceil(seconds)) : 0;

  return (
    <View testID={testID} style={[{ flex: 1, gap: theme.spacing.s16 }, style]}>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        {children ? (
          <View
            pointerEvents="box-none"
            style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}>
            {children}
          </View>
        ) : null}

        {/*
          One focusable timer element. Its label is current whenever it is
          focused, and the live region is off so a ticking number is never
          read out second by second.
        */}
        <View
          testID={`${testID}-timer`}
          accessible
          accessibilityRole="timer"
          accessibilityLabel={timeLabel}
          accessibilityLiveRegion="none">
          <Text
            testID={`${testID}-numeral`}
            variant="display"
            tone="accent"
            // Already 80pt: cap growth and shrink to fit instead of clipping.
            maxFontSizeMultiplier={1.5}
            adjustsFontSizeToFit
            numberOfLines={1}
            accessibilityElementsHidden
            importantForAccessibility="no"
            style={{ textAlign: 'center', fontVariant: ['tabular-nums'] }}>
            {String(shownSeconds)}
          </Text>
        </View>
      </View>

      <View style={{ gap: theme.spacing.s12 }}>
        <Text variant="cardTitle">{stepName}</Text>
        <ProgressBar
          testID={`${testID}-progress`}
          value={progress}
          height={4}
          accessibilityLabel={progressLabel}
        />
      </View>

      <PillButtonPair testID={`${testID}-pair`} previous={previous} next={next} />

      {onSeeAllSteps && seeAllStepsLabel ? (
        <Pressable
          testID={`${testID}-see-all`}
          onPress={onSeeAllSteps}
          accessibilityRole="link"
          accessibilityLabel={seeAllStepsLabel}
          style={{
            minHeight: theme.minTouchTarget,
            alignSelf: 'center',
            justifyContent: 'center',
            paddingHorizontal: theme.spacing.s16,
          }}>
          <Text variant="label" tone="accent">
            {seeAllStepsLabel}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
