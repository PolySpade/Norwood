import { TextInput, type TextInputProps } from 'react-native';

import { useBrandFontReady, useTheme } from '@/ui/theme';

/** The app's text field. `placeholder` doubles as its accessible name. */
export function TextField({ style, multiline, ...rest }: TextInputProps) {
  const theme = useTheme();
  const brandFont = useBrandFontReady();

  return (
    <TextInput
      accessibilityLabel={rest.placeholder}
      placeholderTextColor={theme.colors.textSecondary}
      multiline={multiline}
      {...rest}
      style={[
        {
          backgroundColor: theme.colors.bgCardRaised,
          color: theme.colors.textPrimary,
          fontSize: theme.typography.body.fontSize,
          paddingHorizontal: theme.spacing.s16,
          paddingVertical: theme.spacing.s12,
          borderRadius: theme.radius.inner,
          minHeight: multiline ? 88 : 52,
          textAlignVertical: multiline ? 'top' : 'center',
        },
        brandFont ? { fontFamily: theme.fontFamilies['400'] } : null,
        style,
      ]}
    />
  );
}