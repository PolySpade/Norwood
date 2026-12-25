import * as WebBrowser from 'expo-web-browser';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { siteName } from '@/ui/format';
import { ExternalLink } from '@/ui/icons';
import { useTheme } from '@/ui/theme';

import { Text } from './Text';

export type SourceLinksProps = {
  urls: readonly string[];
  onOpenUrl?: (url: string) => void;
  /** Set false when the link stands directly under what it supports. */
  heading?: boolean;
};

/** Compact source links, each named by the site it opens. */
export function SourceLinks({ urls, onOpenUrl, heading = true }: SourceLinksProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  if (urls.length === 0) return null;
  const open = onOpenUrl ?? ((url: string) => void WebBrowser.openBrowserAsync(url));

  return (
    <View style={{ gap: theme.spacing.s4 }}>
      {heading ? (
        <Text variant="label" tone="secondary">
          {t('common.sources')}
        </Text>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: theme.spacing.s16 }}>
        {urls.map((url) => (
          <Pressable
            key={url}
            onPress={() => open(url)}
            accessibilityRole="link"
            accessibilityLabel={`${t('common.openSource')}: ${siteName(url)}`}
            style={({ pressed }) => ({
              minHeight: theme.minTouchTarget,
              flexDirection: 'row',
              alignItems: 'center',
              gap: theme.spacing.s4,
              opacity: pressed ? 0.7 : 1,
            })}>
            <Text variant="label" tone="accent" style={{ textDecorationLine: 'underline' }}>
              {siteName(url)}
            </Text>
            <ExternalLink size={14} strokeWidth={1.75} color={theme.colors.accentText} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}