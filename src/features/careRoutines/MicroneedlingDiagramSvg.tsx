/**
 * Decorative technique diagrams comparing Dermaroller (lift between directional
 * passes) vs. Dermastamp (straight vertical press-and-lift motion).
 */
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

import { decorativeSvgProps } from '@/ui/a11y';
import { useTheme } from '@/ui/theme';

export interface MicroneedlingDiagramSvgProps {
  technique: 'dermaroller' | 'dermastamp';
  size?: number;
}

export function MicroneedlingDiagramSvg({
  technique,
  size = 112,
}: MicroneedlingDiagramSvgProps) {
  const theme = useTheme();
  const stroke = theme.colors.textPrimary;
  const accent = theme.colors.accentStroke;
  const surface = theme.colors.bgCardRaised;

  return (
    <Svg
      testID={`microneedling-diagram-${technique}`}
      width={size}
      height={size}
      viewBox="0 0 120 120"
      {...decorativeSvgProps}>
      {/* Scalp curve */}
      <Path
        d="M12 94 Q60 76 108 94"
        fill="none"
        stroke={stroke}
        strokeWidth={2.5}
        strokeLinecap="round"
      />

      {technique === 'dermaroller' ? (
        <>
          {/* Cylindrical drum */}
          <Circle cx={48} cy={62} r={18} fill={surface} stroke={stroke} strokeWidth={2.2} />
          <Circle cx={48} cy={62} r={4} fill={accent} />
          {/* Fine needles around drum rim */}
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
            const rad = (deg * Math.PI) / 180;
            const x1 = 48 + Math.cos(rad) * 18;
            const y1 = 62 + Math.sin(rad) * 18;
            const x2 = 48 + Math.cos(rad) * 23;
            const y2 = 62 + Math.sin(rad) * 23;
            return (
              <Line
                key={deg}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={accent}
                strokeWidth={1.8}
                strokeLinecap="round"
              />
            );
          })}
          {/* Handle */}
          <Line
            x1={48}
            y1={62}
            x2={20}
            y2={34}
            stroke={stroke}
            strokeWidth={4}
            strokeLinecap="round"
          />
          {/* Lift-and-reposition arc arrow */}
          <Path
            d="M66 56 Q84 26 102 56"
            fill="none"
            stroke={accent}
            strokeWidth={2}
            strokeDasharray="4 3"
          />
          <Path
            d="M96 52 L102 58 L106 50"
            fill="none"
            stroke={accent}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Single directional pass arrow */}
          <Line x1={26} y1={104} x2={92} y2={104} stroke={accent} strokeWidth={2} />
          <Path
            d="M86 99 L94 104 L86 109"
            fill="none"
            stroke={accent}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      ) : (
        <>
          {/* Vertical handle */}
          <Rect x={53} y={14} width={14} height={36} rx={5} fill={surface} stroke={stroke} strokeWidth={2.2} />
          {/* Flat stamp head */}
          <Rect x={34} y={50} width={52} height={10} rx={3} fill={surface} stroke={stroke} strokeWidth={2.2} />
          {/* Even vertical needles */}
          {[40, 48, 56, 64, 72, 80].map((x) => (
            <Line
              key={x}
              x1={x}
              y1={60}
              x2={x}
              y2={70}
              stroke={accent}
              strokeWidth={1.8}
              strokeLinecap="round"
            />
          ))}
          {/* Vertical press down / lift up arrows */}
          <Line x1={22} y1={42} x2={22} y2={74} stroke={accent} strokeWidth={2} />
          <Path
            d="M17 68 L22 76 L27 68"
            fill="none"
            stroke={accent}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Line x1={98} y1={74} x2={98} y2={42} stroke={accent} strokeWidth={2} />
          <Path
            d="M93 48 L98 40 L103 48"
            fill="none"
            stroke={accent}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Dotted spot indicators along scalp */}
          {[40, 60, 80].map((x) => (
            <Circle key={x} cx={x} cy={104} r={2.5} fill={accent} />
          ))}
        </>
      )}
    </Svg>
  );
}
