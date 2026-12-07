import { useTranslation } from 'react-i18next';

import { ChartNoAxesColumn } from '@/ui/icons';

import { PlaceholderScreen } from '@/ui/components';

export default function ProgressScreen() {
  const { t } = useTranslation();
  return (
    <PlaceholderScreen
      icon={ChartNoAxesColumn}
      title={t('screens.progress.title')}
      description={t('screens.progress.placeholder')}
    />
  );
}
