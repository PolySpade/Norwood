import { useTranslation } from 'react-i18next';

import { Leaf } from '@/ui/icons';

import { PlaceholderScreen } from '@/ui/components';

export default function CalmScreen() {
  const { t } = useTranslation();
  return (
    <PlaceholderScreen
      icon={Leaf}
      title={t('screens.calm.title')}
      description={t('screens.calm.placeholder')}
    />
  );
}
