import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useTheme } from '@/ui/theme';

/** One arm of the crown swirl; the mark is three of them. Matches `assets/logo`. */
const ARM = 'M50 43 C62 38 74 47 73 62 C72 72 64 79 54 80';

/** The Norwood mark. Decorative: put the app name next to it. */
export function LogoMark({ size = 96 }: { size?: number }) {
  const theme = useTheme();
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <Svg width={size} height={size} viewBox="12 12 76 76">
      {[0, 120, 240].map((angle) => (
        <Path
          key={angle}
          d={ARM}
          transform={`rotate(${angle} 50 50)`}
          fill="none"
          stroke={theme.colors.accentStroke}
          strokeWidth={9}
          strokeLinecap="round"
        />
      ))}
    </Svg>
    </View>
  );
}
