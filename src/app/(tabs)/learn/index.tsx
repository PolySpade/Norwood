import { useTranslation } from 'react-i18next';

import { BookOpen } from '@/ui/icons';

import { NotMedicalAdviceFooter, PlaceholderScreen } from '@/ui/components';

export default function LearnScreen() {
  const { t } = useTranslation();
  return (
    <PlaceholderScreen
      icon={BookOpen}
      title={t('screens.learn.title')}
      description={t('screens.learn.placeholder')}
      footer={<NotMedicalAdviceFooter />}
    />
  );
}
