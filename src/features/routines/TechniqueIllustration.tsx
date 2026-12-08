/**
 * Vector SVG illustrations for each massage technique (and plain device mode),
 * with a gentle Reanimated pulse/rotation loop that honours Reduce Motion.
 */
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

import { useReduceMotion } from '@/ui/navigation/useReduceMotion';
import { useTheme } from '@/ui/theme';

export type TechniqueId =
  | 'press'
  | 'pinch'
  | 'stretch'
  | 'circle'
  | 'squeeze'
  | 'stroke'
  | 'device';

export interface TechniqueIllustrationProps {
  techniqueId: TechniqueId | (string & {});
  size?: number;
  animated?: boolean;
  active?: boolean;
  testID?: string;
}

export function TechniqueIllustration({
  techniqueId,
  size = 64,
  animated = true,
  active = true,
  testID,
}: TechniqueIllustrationProps) {
  const theme = useTheme();
  const reduceMotion = useReduceMotion();
  const shouldAnimate = animated && active && !reduceMotion;

  const pulse = useSharedValue(0);
  const rotation = useSharedValue(0);

  useEffect(() => {
    if (!shouldAnimate) {
      cancelAnimation(pulse);
      cancelAnimation(rotation);
      pulse.set(0);
      rotation.set(0);
      return;
    }

    if (techniqueId === 'circle') {
      pulse.set(0);
      rotation.set(
        withRepeat(
          withTiming(360, {
            duration: 3600,
            easing: Easing.linear,
            reduceMotion: ReduceMotion.System,
          }),
          -1,
          false
        )
      );
    } else {
      rotation.set(0);
      pulse.set(
        withRepeat(
          withTiming(1, {
            duration: 1500,
            easing: Easing.inOut(Easing.ease),
            reduceMotion: ReduceMotion.System,
          }),
          -1,
          true
        )
      );
    }

    return () => {
      cancelAnimation(pulse);
      cancelAnimation(rotation);
    };
  }, [shouldAnimate, techniqueId, pulse, rotation]);

  const animatedStyle = useAnimatedStyle(() => {
    const scale = 1 + pulse.get() * 0.06;
    const deg = rotation.get();
    return {
      transform: [{ scale }, { rotate: `${deg}deg` }],
    };
  });

  const accent = theme.colors.accentStroke;
  const muted = theme.colors.outline;
  const surface = theme.colors.bgCardRaised;
  const softFill = theme.colors.accentSoft;

  const renderGlyph = () => {
    switch (techniqueId) {
      case 'press':
        return (
          <>
            {/* Scalp contour */}
            <Path
              d="M12 46 Q32 38 52 46"
              stroke={muted}
              strokeWidth={2.2}
              strokeLinecap="round"
              fill="none"
            />
            {/* Downward press arrows */}
            <Line
              x1={26}
              y1={14}
              x2={26}
              y2={34}
              stroke={accent}
              strokeWidth={2.4}
              strokeLinecap="round"
            />
            <Path
              d="M21 29 L26 35 L31 29"
              stroke={accent}
              strokeWidth={2.4}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <Line
              x1={38}
              y1={14}
              x2={38}
              y2={34}
              stroke={accent}
              strokeWidth={2.4}
              strokeLinecap="round"
            />
            <Path
              d="M33 29 L38 35 L43 29"
              stroke={accent}
              strokeWidth={2.4}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            {/* Pressure contact pads */}
            <Circle cx={26} cy={41} r={3.2} fill={accent} />
            <Circle cx={38} cy={41} r={3.2} fill={accent} />
          </>
        );

      case 'pinch':
        return (
          <>
            {/* Gathered skin fold */}
            <Path
              d="M14 44 Q24 44 32 30 Q40 44 50 44"
              stroke={muted}
              strokeWidth={2.2}
              strokeLinecap="round"
              fill="none"
            />
            {/* Left & right inward pinch */}
            <Line
              x1={12}
              y1={28}
              x2={25}
              y2={28}
              stroke={accent}
              strokeWidth={2.4}
              strokeLinecap="round"
            />
            <Path
              d="M20 23 L26 28 L20 33"
              stroke={accent}
              strokeWidth={2.4}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <Line
              x1={52}
              y1={28}
              x2={39}
              y2={28}
              stroke={accent}
              strokeWidth={2.4}
              strokeLinecap="round"
            />
            <Path
              d="M44 23 L38 28 L44 33"
              stroke={accent}
              strokeWidth={2.4}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <Circle cx={32} cy={28} r={3} fill={accent} />
          </>
        );

      case 'stretch':
        return (
          <>
            {/* Base line */}
            <Path
              d="M12 44 Q32 48 52 44"
              stroke={muted}
              strokeWidth={2.2}
              strokeLinecap="round"
              fill="none"
            />
            {/* Outward lateral stretch arrows */}
            <Circle cx={32} cy={28} r={3} fill={accent} />
            <Line
              x1={27}
              y1={28}
              x2={13}
              y2={28}
              stroke={accent}
              strokeWidth={2.4}
              strokeLinecap="round"
            />
            <Path
              d="M18 23 L12 28 L18 33"
              stroke={accent}
              strokeWidth={2.4}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <Line
              x1={37}
              y1={28}
              x2={51}
              y2={28}
              stroke={accent}
              strokeWidth={2.4}
              strokeLinecap="round"
            />
            <Path
              d="M46 23 L52 28 L46 33"
              stroke={accent}
              strokeWidth={2.4}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </>
        );

      case 'squeeze':
        return (
          <>
            {/* Neck/shoulder contour */}
            <Path
              d="M16 50 Q22 36 32 36 Q42 36 48 50"
              stroke={muted}
              strokeWidth={2.2}
              strokeLinecap="round"
              fill="none"
            />
            {/* Curved opposing grip arcs */}
            <Path
              d="M14 20 Q22 26 20 38"
              stroke={accent}
              strokeWidth={2.6}
              strokeLinecap="round"
              fill="none"
            />
            <Path
              d="M50 20 Q42 26 44 38"
              stroke={accent}
              strokeWidth={2.6}
              strokeLinecap="round"
              fill="none"
            />
            <Path
              d="M21 28 L27 31 L23 36"
              stroke={accent}
              strokeWidth={2.2}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <Path
              d="M43 28 L37 31 L41 36"
              stroke={accent}
              strokeWidth={2.2}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </>
        );

      case 'stroke':
        return (
          <>
            {/* Parallel front-to-back gliding paths */}
            <Path
              d="M14 22 Q26 16 38 22 T50 22"
              stroke={accent}
              strokeWidth={2.4}
              strokeLinecap="round"
              fill="none"
            />
            <Path
              d="M45 18 L51 22 L45 26"
              stroke={accent}
              strokeWidth={2.4}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <Path
              d="M14 34 Q26 28 38 34 T50 34"
              stroke={accent}
              strokeWidth={2.4}
              strokeLinecap="round"
              fill="none"
            />
            <Path
              d="M45 30 L51 34 L45 38"
              stroke={accent}
              strokeWidth={2.4}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <Path
              d="M16 45 Q28 41 44 45"
              stroke={muted}
              strokeWidth={2}
              strokeLinecap="round"
              fill="none"
            />
          </>
        );

      case 'device':
        return (
          <>
            {/* Outer vibration rings */}
            <Circle
              cx={32}
              cy={32}
              r={20}
              stroke={muted}
              strokeWidth={1.8}
              strokeDasharray="4 4"
              fill="none"
            />
            {/* Abstract neutral handheld timer pad */}
            <Rect
              x={20}
              y={20}
              width={24}
              height={24}
              rx={12}
              stroke={accent}
              strokeWidth={2.4}
              fill={softFill}
            />
            <Circle cx={27} cy={29} r={2.2} fill={accent} />
            <Circle cx={37} cy={29} r={2.2} fill={accent} />
            <Circle cx={32} cy={37} r={2.2} fill={accent} />
          </>
        );

      case 'circle':
      default:
        return (
          <>
            {/* Planted center finger pad */}
            <Circle cx={32} cy={32} r={4.5} fill={accent} />
            {/* Circular orbit arcs */}
            <Path
              d="M32 14 A18 18 0 0 1 49 26"
              stroke={accent}
              strokeWidth={2.4}
              strokeLinecap="round"
              fill="none"
            />
            <Path
              d="M45 25 L50 27 L51 21"
              stroke={accent}
              strokeWidth={2.4}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <Path
              d="M32 50 A18 18 0 0 1 15 38"
              stroke={muted}
              strokeWidth={2.4}
              strokeLinecap="round"
              fill="none"
            />
            <Path
              d="M19 39 L14 37 L13 43"
              stroke={muted}
              strokeWidth={2.4}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </>
        );
    }
  };

  return (
    <View
      testID={testID ?? `technique-illustration-${techniqueId}`}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: size,
        height: size,
        borderRadius: theme.radius.small,
        backgroundColor: surface,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}>
      <Animated.View
        style={[
          {
            width: size,
            height: size,
            alignItems: 'center',
            justifyContent: 'center',
          },
          animatedStyle,
        ]}>
        <Svg width={size} height={size} viewBox="0 0 64 64">
          {renderGlyph()}
        </Svg>
      </Animated.View>
    </View>
  );
}
