import { useRouter } from 'expo-router';
import { useMemo } from 'react';

import { useAppStore } from '@/data/appStore';
import { toLocalDate } from '@/db/helpers';
import { NorwoodAssessmentView } from '@/features/assessment/NorwoodAssessmentView';
import {
  readSavedAssessment,
  writeAssessmentToAnswers,
} from '@/features/assessment/norwoodAssessment';

/** Hairline Pattern & Hamilton–Norwood self-check route (`/assessment`). */
export default function AssessmentScreen() {
  const router = useRouter();
  const hairProfile = useAppStore((s) => s.hairProfile);
  const setHairProfile = useAppStore((s) => s.setHairProfile);

  const saved = useMemo(() => readSavedAssessment(hairProfile.answers), [hairProfile.answers]);

  return (
    <NorwoodAssessmentView
      initialAssessment={saved}
      onSave={(result) => {
        const nextAnswers = writeAssessmentToAnswers(
          hairProfile.answers,
          result,
          toLocalDate(new Date())
        );
        setHairProfile({ answers: nextAnswers });
      }}
      onOpenPhotos={() => router.push('/photos')}
    />
  );
}
