/**
 * Top-down head map SVG highlighting the active massage zone (master prompt 5.2).
 */
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';

import { useTheme } from '@/ui/theme';

export interface HeadMapSvgProps {
  activeZone: string;
  size?: number;
}

export function HeadMapSvg({ activeZone, size = 160 }: HeadMapSvgProps) {
  const theme = useTheme();
  const baseFill = theme.colors.bgCardRaised;
  const activeFill = theme.colors.accent;
  const stroke = theme.colors.outline;

  const isAll = activeZone === 'whole_scalp';
  const fillFor = (zone: string) => (isAll || activeZone === zone ? activeFill : baseFill);

  return (
    <Svg
      testID={`head-map-${activeZone}`}
      width={size}
      height={size}
      viewBox="0 0 160 160"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      {/* Head outline (top-down, nose indicator at top) */}
      <Path d="M74 14 L80 6 L86 14" stroke={stroke} strokeWidth={2} fill="none" />
      <Ellipse cx={80} cy={78} rx={48} ry={58} fill={baseFill} stroke={stroke} strokeWidth={2} />

      {/* Frontal & temples */}
      <Path
        d="M40 52 C48 26, 112 26, 120 52 L106 60 C94 52, 66 52, 54 60 Z"
        fill={fillFor('frontal_temporal')}
        stroke={stroke}
        strokeWidth={1.5}
      />

      {/* Vertex / crown */}
      <Circle
        cx={80}
        cy={78}
        r={24}
        fill={fillFor('vertex')}
        stroke={stroke}
        strokeWidth={1.5}
      />

      {/* Sides & back */}
      <Path
        d="M36 74 C36 112, 56 132, 80 132 C104 132, 124 112, 124 74 L108 78 C108 100, 96 112, 80 112 C64 112, 52 100, 52 78 Z"
        fill={fillFor('sides_back')}
        stroke={stroke}
        strokeWidth={1.5}
      />

      {/* Neck & shoulders indicator (for wind_down) */}
      <Rect
        x={44}
        y={138}
        width={72}
        height={16}
        rx={8}
        fill={activeZone === 'neck_shoulders' ? activeFill : baseFill}
        stroke={stroke}
        strokeWidth={1.5}
      />
    </Svg>
  );
}
