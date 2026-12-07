import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';

import { palettes } from '@/ui/theme';

export type PlaceholderArtProps = {
  /** Same seed, same picture. Use a stable id such as the routine id. */
  seed?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

export type PlaceholderMotif = 'rings' | 'lines' | 'arcs';

const MOTIFS: readonly PlaceholderMotif[] = ['rings', 'lines', 'arcs'];
const DIRECTIONS = [
  { start: { x: 0, y: 0 }, end: { x: 1, y: 1 } },
  { start: { x: 1, y: 0 }, end: { x: 0, y: 1 } },
  { start: { x: 0, y: 1 }, end: { x: 1, y: 0 } },
  { start: { x: 1, y: 1 }, end: { x: 0, y: 0 } },
] as const;

function hash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** What a seed draws. Exported so the choice is testable. */
export function placeholderArtSpec(seed = ''): {
  motif: PlaceholderMotif;
  direction: number;
  cx: number;
  cy: number;
} {
  const h = hash(seed);
  return {
    motif: MOTIFS[h % MOTIFS.length],
    direction: (h >>> 4) % DIRECTIONS.length,
    cx: 20 + ((h >>> 8) % 60),
    cy: 20 + ((h >>> 16) % 60),
  };
}

/**
 * Abstract charcoal-and-lime artwork for image slots until licensed images
 * exist. Decorative only: hidden from screen readers. Always drawn from the
 * dark palette so it reads the same under the image scrim in either theme.
 */
export function PlaceholderArt({ seed, style, testID }: PlaceholderArtProps) {
  const p = palettes.dark;
  const spec = placeholderArtSpec(seed);
  const { start, end } = DIRECTIONS[spec.direction];
  const stroke = { stroke: p.accent, strokeWidth: 0.6, fill: 'none' } as const;

  return (
    <View
      testID={testID}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      pointerEvents="none"
      style={[{ overflow: 'hidden', backgroundColor: p.bgBase }, style]}>
      <LinearGradient
        colors={[p.bgCardRaised, p.bgBase]}
        start={start}
        end={end}
        style={StyleSheet.absoluteFill}
      />
      <LinearGradient
        colors={[p.accentSoft, 'transparent']}
        start={end}
        end={start}
        style={StyleSheet.absoluteFill}
      />
      <Svg
        width="100%"
        height="100%"
        viewBox="0 0 100 100"
        preserveAspectRatio="xMidYMid slice"
        style={StyleSheet.absoluteFill}>
        {spec.motif === 'rings'
          ? [14, 26, 38, 50].map((r, i) => (
              <Circle
                key={r}
                cx={spec.cx}
                cy={spec.cy}
                r={r}
                {...stroke}
                strokeOpacity={0.4 - i * 0.08}
              />
            ))
          : null}
        {spec.motif === 'lines'
          ? [0, 1, 2, 3, 4].map((i) => (
              <Line
                key={i}
                x1={-10}
                y1={spec.cy - 30 + i * 14}
                x2={110}
                y2={spec.cy - 10 + i * 14}
                {...stroke}
                strokeLinecap="round"
                strokeOpacity={0.36 - i * 0.05}
              />
            ))
          : null}
        {spec.motif === 'arcs'
          ? [30, 46, 62].map((r, i) => (
              <Circle
                key={r}
                cx={spec.direction % 2 === 0 ? 100 : 0}
                cy={100}
                r={r}
                {...stroke}
                strokeOpacity={0.4 - i * 0.1}
              />
            ))
          : null}
      </Svg>
    </View>
  );
}
