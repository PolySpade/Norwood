import { Text as RNText, type TextProps as RNTextProps } from 'react-native';

import { useBrandFontReady, useTheme, type TextVariant } from '@/ui/theme';

export type TextTone =
  | 'default'
  | 'secondary'
  | 'inactive'
  | 'disabled'
  | 'accent'
  | 'onAccent'
  | 'caution'
  | 'danger';

export type TextProps = Omit<RNTextProps, 'allowFontScaling'> & {
  variant?: TextVariant;
  /** `accent` is for numbers, links and short labels only, never paragraphs. */
  tone?: TextTone;
};

const HEADER_VARIANTS: readonly TextVariant[] = ['title', 'cardTitle'];

/**
 * Themed text. Always scales with the system font size; `allowFontScaling`
 * is intentionally not part of the props.
 */
export function Text({ variant = 'body', tone = 'default', style, ...rest }: TextProps) {
  const theme = useTheme();
  const brandFont = useBrandFontReady();
  const { fontSize, lineHeight, fontWeight } = theme.typography[variant];

  const color = {
    default: theme.colors.textPrimary,
    secondary: theme.colors.textSecondary,
    inactive: theme.colors.textInactive,
    disabled: theme.colors.textDisabled,
    accent: theme.colors.accentText,
    onAccent: theme.colors.textOnAccent,
    caution: theme.colors.caution,
    danger: theme.colors.danger,
  }[tone];

  // Custom fonts carry their weight in the family name; setting fontWeight as
  // well makes Android synthesise a second bold.
  const font = brandFont ? { fontFamily: theme.fontFamilies[fontWeight] } : { fontWeight };

  return (
    <RNText
      accessibilityRole={HEADER_VARIANTS.includes(variant) ? 'header' : undefined}
      {...rest}
      style={[{ fontSize, lineHeight, color }, font, style]}
    />
  );
}
