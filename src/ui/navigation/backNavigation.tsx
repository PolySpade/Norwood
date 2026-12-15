import { useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { IconButton } from '@/ui/components';
import { ArrowLeft } from '@/ui/icons';

type BackRouter = Pick<ReturnType<typeof useRouter>, 'canGoBack' | 'back' | 'replace'>;

/**
 * Goes back when there is history, otherwise replaces the screen with its
 * parent. The stack has no history after a page reload on web, a deep link,
 * or when a screen was opened with `router.replace`.
 */
export function goBackOr(router: BackRouter, fallback: Href) {
  if (router.canGoBack()) {
    router.back();
  } else {
    router.replace(fallback);
  }
}

/**
 * Header back button for when the navigator draws none of its own: on web, and
 * on a screen that has nothing beneath it in the stack. Goes back through
 * history when there is any, otherwise to `fallback`.
 */
export function HeaderBackFallback({ fallback }: { fallback: Href }) {
  const router = useRouter();
  const { t } = useTranslation();
  return (
    <IconButton
      testID="header-back-fallback"
      icon={ArrowLeft}
      variant="round"
      accessibilityLabel={t('common.back')}
      onPress={() => goBackOr(router, fallback)}
    />
  );
}
