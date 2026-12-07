import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TextInput, View } from 'react-native';

import { getContent } from '@/content';
import { useAppStore } from '@/data/appStore';
import { toLocalDate } from '@/db/helpers';
import { createEntitlements } from '@/features/entitlements/entitlements';
import {
  buildComparisonPair,
  findPreviousPhotoForView,
  getPhotoProtocolViews,
  localPhotoStorageAdapter,
  visiblePhotoSessions,
} from '@/features/photos/photoLogic';
import {
  Badge,
  CautionCard,
  Chip,
  ListRow,
  NotMedicalAdviceFooter,
  PillButton,
  PlaceholderArt,
  Screen,
  SectionCard,
  SegmentedTabs,
  Text,
} from '@/ui/components';
import { Camera, Check, Minus, Plus } from '@/ui/icons';
import { useTheme } from '@/ui/theme';

type Mode = 'sessions' | 'capture' | 'compare';
type CompareLayout = 'side_by_side' | 'slider';

export default function PhotosScreen() {
  const theme = useTheme();
  const { t } = useTranslation();
  const content = getContent();

  const photoSessions = useAppStore((s) => s.photoSessions);
  const photos = useAppStore((s) => s.photos);
  const subscriptionTier = useAppStore((s) => s.subscriptionTier);
  const entitlements = useMemo(() => createEntitlements(subscriptionTier), [subscriptionTier]);
  const createPhotoSession = useAppStore((s) => s.createPhotoSession);

  const views = useMemo(() => getPhotoProtocolViews(content), [content]);
  const { visible: shownSessions, hiddenCount } = useMemo(
    () => visiblePhotoSessions(photoSessions, entitlements),
    [photoSessions, entitlements]
  );

  const [mode, setMode] = useState<Mode>('sessions');
  const [capturedViews, setCapturedViews] = useState<Record<string, string>>({});
  const [lightingChecked, setLightingChecked] = useState(false);
  const [journalNote, setJournalNote] = useState('');

  // Compare state
  const [compareLayout, setCompareLayout] = useState<CompareLayout>('side_by_side');
  const [compareViewId, setCompareViewId] = useState<string>(views[0]?.id ?? 'hairline_front');
  const [sliderPercent, setSliderPercent] = useState(50);

  const viewLabel = (viewId: string): string => {
    switch (viewId) {
      case 'hairline_front':
        return t('photos.views.hairline_front');
      case 'temples_left':
        return t('photos.views.temples_left');
      case 'temples_right':
        return t('photos.views.temples_right');
      case 'crown_top':
        return t('photos.views.crown_top');
      case 'part_line':
        return t('photos.views.part_line');
      default:
        return viewId;
    }
  };

  const handleCaptureView = async (viewId: string) => {
    const draftId = `draft-${toLocalDate(new Date())}`;
    const encryptedPath = await localPhotoStorageAdapter.saveEncryptedPhoto(
      draftId,
      viewId,
      `camera://${viewId}`
    );
    setCapturedViews((prev) => ({ ...prev, [viewId]: encryptedPath }));
  };

  const handleSaveSession = () => {
    const entries = Object.entries(capturedViews).map(([viewId, encryptedFilePath]) => ({
      viewId,
      encryptedFilePath,
    }));
    if (entries.length === 0) return;
    createPhotoSession(entries, journalNote);
    setCapturedViews({});
    setLightingChecked(false);
    setJournalNote('');
    setMode('sessions');
  };

  const comparisonPair = useMemo(() => {
    if (shownSessions.length < 2) return null;
    return buildComparisonPair(
      compareViewId,
      shownSessions[shownSessions.length - 1]!,
      shownSessions[0]!,
      photos
    );
  }, [shownSessions, compareViewId, photos]);

  return (
    <Screen testID="photos-screen" edges={['top', 'left', 'right', 'bottom']}>
      <Text variant="title">{t('photos.title')}</Text>
      <Text tone="secondary">{t('photos.subtitle')}</Text>

      <SegmentedTabs
        testID="photos-mode-tabs"
        value={mode}
        onChange={setMode}
        items={[
          { key: 'sessions', label: t('photos.title') },
          { key: 'capture', label: t('photos.startSession') },
          { key: 'compare', label: t('photos.compareSessions') },
        ]}
      />

      {mode === 'sessions' ? (
        <View style={{ gap: theme.layout.cardGap }}>
          <SectionCard title={t('photos.consistencyTitle')}>
            <Text tone="secondary">{content.photo_protocol.rationale}</Text>
            {content.photo_protocol.consistency_rules.map((rule) => (
              <Text key={rule}>• {rule}</Text>
            ))}
          </SectionCard>

          {hiddenCount > 0 ? (
            <CautionCard
              testID="photos-free-limit"
              title={t('photos.title')}
              body={t('photos.freeLimitNotice')}
            />
          ) : null}

          <SectionCard>
            {shownSessions.length === 0 ? (
              <Text tone="secondary">{t('photos.empty')}</Text>
            ) : (
              <View style={{ gap: theme.spacing.s8 }}>
                {shownSessions.map((session) => {
                  const count = photos.filter((p) => p.sessionId === session.id).length;
                  return (
                    <ListRow
                      key={session.id}
                      icon={Camera}
                      title={session.localDate}
                      caption={
                        session.journalNote
                          ? `${count} / ${views.length} · ${session.journalNote}`
                          : `${count} / ${views.length}`
                      }
                    />
                  );
                })}
              </View>
            )}
            <PillButton
              testID="photos-start-capture"
              leadingIcon={Camera}
              label={t('photos.startSession')}
              onPress={() => setMode('capture')}
            />
          </SectionCard>
        </View>
      ) : null}

      {mode === 'capture' ? (
        <View style={{ gap: theme.layout.cardGap }}>
          <SectionCard title={t('photos.consistencyTitle')}>
            <Chip
              testID="photos-lighting-check"
              label={t('photos.lightingCheck')}
              selected={lightingChecked}
              onPress={() => setLightingChecked((v) => !v)}
            />
          </SectionCard>

          {views.map((view) => {
            const prevPhoto = findPreviousPhotoForView(view.id, photoSessions, photos);
            const isCaptured = Boolean(capturedViews[view.id]);
            return (
              <SectionCard key={view.id} testID={`photo-view-${view.id}`} title={viewLabel(view.id)}>
                <View
                  style={{
                    height: 120,
                    borderRadius: theme.radius.inner,
                    overflow: 'hidden',
                    position: 'relative',
                  }}>
                  <PlaceholderArt seed={`capture-${view.id}`} style={{ flex: 1 }} />
                  {prevPhoto ? (
                    <View
                      style={{
                        position: 'absolute',
                        top: 8,
                        left: 8,
                        opacity: 0.85,
                      }}>
                      <Badge label={t('photos.ghostOverlayOn')} />
                    </View>
                  ) : (
                    <View style={{ position: 'absolute', top: 8, left: 8 }}>
                      <Badge label={t('photos.ghostOverlayNone')} />
                    </View>
                  )}
                </View>
                <PillButton
                  testID={`photo-capture-${view.id}`}
                  variant={isCaptured ? 'primary' : 'secondary'}
                  leadingIcon={isCaptured ? Check : Camera}
                  label={isCaptured ? t('photos.captured') : t('photos.captureView')}
                  onPress={() => void handleCaptureView(view.id)}
                />
              </SectionCard>
            );
          })}

          <SectionCard>
            <TextInput
              testID="photo-journal-note"
              value={journalNote}
              onChangeText={setJournalNote}
              placeholder={t('photos.journalPlaceholder')}
              placeholderTextColor={theme.colors.textSecondary}
              style={{
                backgroundColor: theme.colors.bgCardRaised,
                color: theme.colors.textPrimary,
                padding: theme.spacing.s12,
                borderRadius: theme.radius.inner,
                minHeight: theme.minTouchTarget,
              }}
            />
            <PillButton
              testID="photo-save-session"
              label={t('photos.saveSession')}
              disabled={Object.keys(capturedViews).length === 0}
              onPress={handleSaveSession}
            />
          </SectionCard>
        </View>
      ) : null}

      {mode === 'compare' ? (
        <View style={{ gap: theme.layout.cardGap }}>
          {!comparisonPair ? (
            <SectionCard>
              <Text tone="secondary">{t('photos.compare.needTwo')}</Text>
            </SectionCard>
          ) : (
            <>
              <SegmentedTabs
                value={compareLayout}
                onChange={setCompareLayout}
                items={[
                  { key: 'side_by_side', label: t('photos.compare.sideBySide') },
                  { key: 'slider', label: t('photos.compare.slider') },
                ]}
              />

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.s8 }}>
                {views.map((v) => (
                  <Chip
                    key={v.id}
                    label={viewLabel(v.id)}
                    selected={compareViewId === v.id}
                    onPress={() => setCompareViewId(v.id)}
                  />
                ))}
              </View>

              <SectionCard title={viewLabel(compareViewId)}>
                {compareLayout === 'side_by_side' ? (
                  <View style={{ flexDirection: 'row', gap: theme.spacing.s12 }}>
                    <View style={{ flex: 1, gap: theme.spacing.s4 }}>
                      <Text variant="caption" tone="secondary">
                        {t('photos.compare.earlier')}: {comparisonPair.earlierSession.localDate}
                      </Text>
                      <View
                        style={{
                          height: 140,
                          borderRadius: theme.radius.inner,
                          overflow: 'hidden',
                        }}>
                        <PlaceholderArt
                          seed={comparisonPair.earlierPhoto?.id ?? 'earlier'}
                          style={{ flex: 1 }}
                        />
                      </View>
                    </View>
                    <View style={{ flex: 1, gap: theme.spacing.s4 }}>
                      <Text variant="caption" tone="secondary">
                        {t('photos.compare.later')}: {comparisonPair.laterSession.localDate}
                      </Text>
                      <View
                        style={{
                          height: 140,
                          borderRadius: theme.radius.inner,
                          overflow: 'hidden',
                        }}>
                        <PlaceholderArt
                          seed={comparisonPair.laterPhoto?.id ?? 'later'}
                          style={{ flex: 1 }}
                        />
                      </View>
                    </View>
                  </View>
                ) : (
                  <View style={{ gap: theme.spacing.s12 }}>
                    <View
                      style={{
                        height: 160,
                        borderRadius: theme.radius.inner,
                        overflow: 'hidden',
                        flexDirection: 'row',
                      }}>
                      <View style={{ flex: sliderPercent }}>
                        <PlaceholderArt
                          seed={comparisonPair.earlierPhoto?.id ?? 'earlier'}
                          style={{ flex: 1 }}
                        />
                      </View>
                      <View style={{ width: 2, backgroundColor: theme.colors.accent }} />
                      <View style={{ flex: 100 - sliderPercent }}>
                        <PlaceholderArt
                          seed={comparisonPair.laterPhoto?.id ?? 'later'}
                          style={{ flex: 1 }}
                        />
                      </View>
                    </View>
                    <Text variant="caption" tone="secondary">
                      {t('photos.compare.splitLabel', { percent: sliderPercent })}
                    </Text>
                    <View style={{ flexDirection: 'row', gap: theme.spacing.s8 }}>
                      <PillButton
                        variant="secondary"
                        leadingIcon={Minus}
                        label="-10"
                        onPress={() => setSliderPercent((p) => Math.max(10, p - 10))}
                      />
                      <PillButton
                        variant="secondary"
                        leadingIcon={Plus}
                        label="+10"
                        onPress={() => setSliderPercent((p) => Math.min(90, p + 10))}
                      />
                    </View>
                  </View>
                )}
              </SectionCard>
            </>
          )}
        </View>
      ) : null}

      <NotMedicalAdviceFooter />
    </Screen>
  );
}
