import { Platform } from 'react-native';

/**
 * Hides a decorative `<Svg>` from assistive technology.
 *
 * react-native-svg forwards unknown props straight to the DOM on web, where
 * the native-only props trigger React "does not recognize the prop" warnings,
 * so web uses `aria-hidden` instead.
 */
export const decorativeSvgProps =
  Platform.OS === 'web'
    ? ({ 'aria-hidden': true } as const)
    : ({
        accessibilityElementsHidden: true,
        importantForAccessibility: 'no-hide-descendants',
      } as const);
