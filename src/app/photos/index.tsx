import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Image,
  Modal,
  TextInput,
  View,
  type GestureResponderEvent,
  type ImageStyle,
  type StyleProp,
} from 'react-native';

import { getContent } from '@/content';
import { useAppStore } from '@/data/appStore';
import { toLocalDate } from '@/db/helpers';
import { createEntitlements } from '@/features/entitlements/entitlements';
import { expoEncryptedPhotoStorageAdapter } from '@/features/photos/encryptedPhotoStorage';
import { GuidedCameraModal } from '@/features/photos/GuidedCameraModal';
import {
  buildComparisonPair,
  clampSliderPercent,
  findPreviousPhotoForView,
  getPhotoProtocolViews,
  getPhotoStorageAdapter,
  localPhotoStorageAdapter,
  resolveComparisonPairSelection,
  setPhotoStorageAdapter,
  visiblePhotoSessions,
  type PhotoRecord,
  type PhotoSessionRecord,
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
import { Camera, Check, Minus, Plus, Trash2, X } from '@/ui/icons';
import { useTheme } from '@/ui/theme';

if (getPhotoStorageAdapter() === localPhotoStorageAdapter) {
  setPhotoStorageAdapter(expoEncryptedPhotoStorageAdapter);
}

type Mode = 'sessions' | 'capture' | 'compare';
type CompareLayout = 'side_by_side' | 'slider';

async function loadGhostPhotoUri(
  viewId: string,
  sessions: readonly PhotoSessionRecord[],
  photos: readonly PhotoRecord[]
): Promise<string | null> {
  const prevPhoto = findPreviousPhotoForView(viewId, sessions, photos);
  if (!prevPhoto) return null;
  return getPhotoStorageAdapter().readDecryptedPhotoDataUri(prevPhoto.encryptedFilePath);
}

interface DecryptedPhotoPreviewProps {
  encryptedFilePath: string | null | undefined;
  seed: string;
  style?: StyleProp<ImageStyle>;
  testID?: string;
}

function DecryptedPhotoPreview({
  encryptedFilePath,
  seed,
  style,
  testID,
}: DecryptedPhotoPreviewProps) {
  const [resolved, setResolved] = useState<{ path: string; uri: string | null } | null>(null);

  useEffect(() => {
    if (!encryptedFilePath || encryptedFilePath.startsWith('app-private://')) {
      return;
    }

    let cancelled = false;
    void getPhotoStorageAdapter()
      .readDecryptedPhotoDataUri(encryptedFilePath)
      .then((dataUri) => {
        if (!cancelled) {
          setResolved({ path: encryptedFilePath, uri: dataUri });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [encryptedFilePath]);

  const activeUri =
    encryptedFilePath &&
    !encryptedFilePath.startsWith('app-private://') &&
    resolved?.path === encryptedFilePath
      ? resolved.uri
      : null;

  if (activeUri) {
    return (
      <Image
        testID={testID}
        source={{ uri: activeUri }}
        resizeMode="cover"
        style={[{ flex: 1, width: '100%', height: '100%' }, style]}
      />
    );
  }

  return <PlaceholderArt testID={testID} seed={seed} style={{ flex: 1 }} />;
}

export default function PhotosScreen() {
  const theme = useTheme();
  const { t } = useTranslation();
  const content = getContent();

  const photoSessions = useAppStore((s) => s.photoSessions);
  const photos = useAppStore((s) => s.photos);
  const subscriptionTier = useAppStore((s) => s.subscriptionTier);
  const entitlements = useMemo(() => createEntitlements(subscriptionTier), [subscriptionTier]);
  const createPhotoSession = useAppStore((s) => s.createPhotoSession);
  const updatePhotoSessionNote = useAppStore((s) => s.updatePhotoSessionNote);
  const deletePhotoSession = useAppStore((s) => s.deletePhotoSession);

  const views = useMemo(() => getPhotoProtocolViews(content), [content]);
  const { visible: shownSessions, hiddenCount } = useMemo(
    () => visiblePhotoSessions(photoSessions, entitlements),
    [photoSessions, entitlements]
  );

  const [mode, setMode] = useState<Mode>('sessions');
  const [draftId, setDraftId] = useState<string | null>(null);
  const [capturedViews, setCapturedViews] = useState<Record<string, string>>({});
  const [lightingChecked, setLightingChecked] = useState(false);
  const [journalNote, setJournalNote] = useState('');

  // Guided camera modal state
  const [cameraViewId, setCameraViewId] = useState<string | null>(null);
  const [activeGhostUri, setActiveGhostUri] = useState<string | null>(null);
  const ghostRequestRef = useRef(0);

  // Session detail modal state
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [detailNoteDraft, setDetailNoteDraft] = useState('');
  const [detailNoteSaved, setDetailNoteSaved] = useState(false);
  const [confirmDeleteSession, setConfirmDeleteSession] = useState(false);

  // Compare state
  const [compareLayout, setCompareLayout] = useState<CompareLayout>('side_by_side');
  const [compareViewId, setCompareViewId] = useState<string>(views[0]?.id ?? 'hairline_front');
  const [compareEarlierId, setCompareEarlierId] = useState<string | null>(null);
  const [compareLaterId, setCompareLaterId] = useState<string | null>(null);
  const [sliderPercent, setSliderPercent] = useState(50);
  const sliderTrackWidthRef = useRef(0);

  const updateSliderFromEvent = (evt: GestureResponderEvent) => {
    const width = sliderTrackWidthRef.current;
    if (width <= 0) return;
    const pct = (evt.nativeEvent.locationX / width) * 100;
    setSliderPercent(clampSliderPercent(pct));
  };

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

  const resolveDraftSessionId = (): string => {
    if (draftId) return draftId;
    const nextId = `draft-${toLocalDate(new Date())}-${Date.now()}`;
    setDraftId(nextId);
    return nextId;
  };

  const handleCaptureView = async (viewId: string) => {
    const sessionDraftId = resolveDraftSessionId();
    const encryptedPath = await getPhotoStorageAdapter().saveEncryptedPhoto(
      sessionDraftId,
      viewId,
      `camera://${viewId}`
    );
    setCapturedViews((prev) => ({ ...prev, [viewId]: encryptedPath }));
  };

  const handleOpenCamera = async (viewId: string) => {
    const requestId = ++ghostRequestRef.current;
    setActiveGhostUri(null);
    setCameraViewId(viewId);

    const uri = await loadGhostPhotoUri(viewId, photoSessions, photos);
    if (ghostRequestRef.current === requestId) {
      setActiveGhostUri(uri);
    }
  };

  const handleModalCapture = async (sourceUri: string) => {
    if (!cameraViewId) return;
    const viewId = cameraViewId;
    const sessionDraftId = resolveDraftSessionId();
    const encryptedPath = await getPhotoStorageAdapter().saveEncryptedPhoto(
      sessionDraftId,
      viewId,
      sourceUri
    );
    setCapturedViews((prev) => ({ ...prev, [viewId]: encryptedPath }));
    ghostRequestRef.current += 1;
    setCameraViewId(null);
    setActiveGhostUri(null);
  };

  const handleCloseCamera = () => {
    ghostRequestRef.current += 1;
    setCameraViewId(null);
    setActiveGhostUri(null);
  };

  const handleSaveSession = () => {
    const entries = Object.entries(capturedViews).map(([viewId, encryptedFilePath]) => ({
      viewId,
      encryptedFilePath,
    }));
    if (entries.length === 0) return;
    createPhotoSession(entries, journalNote);
    setDraftId(null);
    setCapturedViews({});
    setLightingChecked(false);
    setJournalNote('');
    setMode('sessions');
  };

  const selectedSession = useMemo(
    () => (selectedSessionId ? photoSessions.find((s) => s.id === selectedSessionId) ?? null : null),
    [selectedSessionId, photoSessions]
  );
  const selectedSessionPhotos = useMemo(
    () => (selectedSession ? photos.filter((p) => p.sessionId === selectedSession.id) : []),
    [selectedSession, photos]
  );

  const handleOpenSessionDetail = (session: PhotoSessionRecord) => {
    setSelectedSessionId(session.id);
    setDetailNoteDraft(session.journalNote ?? '');
    setDetailNoteSaved(false);
    setConfirmDeleteSession(false);
  };

  const handleCloseSessionDetail = () => {
    setSelectedSessionId(null);
    setDetailNoteSaved(false);
    setConfirmDeleteSession(false);
  };

  const handleSaveDetailNote = () => {
    if (!selectedSession) return;
    updatePhotoSessionNote(selectedSession.id, detailNoteDraft);
    setDetailNoteSaved(true);
  };

  const handleConfirmDeleteSession = () => {
    if (!selectedSession) return;
    const adapter = getPhotoStorageAdapter();
    for (const p of selectedSessionPhotos) {
      void adapter.deletePhotoFile?.(p.encryptedFilePath);
    }
    deletePhotoSession(selectedSession.id);
    handleCloseSessionDetail();
  };

  const compareSelection = useMemo(
    () => resolveComparisonPairSelection(shownSessions, compareEarlierId, compareLaterId),
    [shownSessions, compareEarlierId, compareLaterId]
  );

  const comparisonPair = useMemo(() => {
    if (!compareSelection) return null;
    return buildComparisonPair(
      compareViewId,
      compareSelection.earlierSession,
      compareSelection.laterSession,
      photos
    );
  }, [compareSelection, compareViewId, photos]);

  return (
    <Screen testID="photos-screen" edges={['top', 'left', 'right', 'bottom']}>
      <Text variant="title">{t('photos.title')}</Text>
      <Text tone="secondary">{t('photos.subtitle')}</Text>
      <Badge testID="photos-encrypted-badge" label={t('photos.camera.encryptedBadge')} />
      <Text variant="caption" tone="secondary">
        {t('photos.camera.storageNotice')}
      </Text>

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
                      testID={`photo-session-row-${session.id}`}
                      icon={Camera}
                      title={session.localDate}
                      caption={
                        session.journalNote
                          ? `${count} / ${views.length} · ${session.journalNote}`
                          : `${count} / ${views.length}`
                      }
                      onPress={() => handleOpenSessionDetail(session)}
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
            const capturedPath = capturedViews[view.id];
            const isCaptured = Boolean(capturedPath);
            return (
              <SectionCard key={view.id} testID={`photo-view-${view.id}`} title={viewLabel(view.id)}>
                <View
                  style={{
                    height: 120,
                    borderRadius: theme.radius.inner,
                    overflow: 'hidden',
                    position: 'relative',
                  }}>
                  <DecryptedPhotoPreview
                    testID={`photo-preview-${view.id}`}
                    encryptedFilePath={capturedPath}
                    seed={`capture-${view.id}`}
                  />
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
                  testID={`photo-open-camera-${view.id}`}
                  variant="secondary"
                  leadingIcon={Camera}
                  label={t('photos.camera.openLiveCamera')}
                  onPress={() => void handleOpenCamera(view.id)}
                />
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

              <View style={{ gap: theme.spacing.s8 }}>
                <Text variant="label" tone="secondary">
                  {t('photos.compare.pickEarlierLabel')}
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.s8 }}>
                  {shownSessions.map((s) => (
                    <Chip
                      key={`earlier-${s.id}`}
                      testID={`photos-compare-pick-earlier-${s.id}`}
                      label={s.localDate}
                      selected={comparisonPair.earlierSession.id === s.id}
                      onPress={() => setCompareEarlierId(s.id)}
                    />
                  ))}
                </View>
                <Text variant="label" tone="secondary">
                  {t('photos.compare.pickLaterLabel')}
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.s8 }}>
                  {shownSessions.map((s) => (
                    <Chip
                      key={`later-${s.id}`}
                      testID={`photos-compare-pick-later-${s.id}`}
                      label={s.localDate}
                      selected={comparisonPair.laterSession.id === s.id}
                      onPress={() => setCompareLaterId(s.id)}
                    />
                  ))}
                </View>
              </View>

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
                        <DecryptedPhotoPreview
                          testID="photos-compare-earlier"
                          encryptedFilePath={comparisonPair.earlierPhoto?.encryptedFilePath}
                          seed={comparisonPair.earlierPhoto?.id ?? 'earlier'}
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
                        <DecryptedPhotoPreview
                          testID="photos-compare-later"
                          encryptedFilePath={comparisonPair.laterPhoto?.encryptedFilePath}
                          seed={comparisonPair.laterPhoto?.id ?? 'later'}
                        />
                      </View>
                    </View>
                  </View>
                ) : (
                  <View style={{ gap: theme.spacing.s12 }}>
                    <View
                      testID="photos-slider-track"
                      onLayout={(e) => {
                        sliderTrackWidthRef.current = e.nativeEvent.layout.width;
                      }}
                      onStartShouldSetResponder={() => true}
                      onMoveShouldSetResponder={() => true}
                      onResponderGrant={updateSliderFromEvent}
                      onResponderMove={updateSliderFromEvent}
                      style={{
                        height: 160,
                        borderRadius: theme.radius.inner,
                        overflow: 'hidden',
                        flexDirection: 'row',
                        position: 'relative',
                      }}>
                      <View style={{ flex: sliderPercent }}>
                        <DecryptedPhotoPreview
                          testID="photos-slider-earlier"
                          encryptedFilePath={comparisonPair.earlierPhoto?.encryptedFilePath}
                          seed={comparisonPair.earlierPhoto?.id ?? 'earlier'}
                        />
                      </View>
                      <View style={{ width: 2, backgroundColor: theme.colors.accent }} />
                      <View style={{ flex: 100 - sliderPercent }}>
                        <DecryptedPhotoPreview
                          testID="photos-slider-later"
                          encryptedFilePath={comparisonPair.laterPhoto?.encryptedFilePath}
                          seed={comparisonPair.laterPhoto?.id ?? 'later'}
                        />
                      </View>
                      <View
                        pointerEvents="none"
                        style={{
                          position: 'absolute',
                          top: '50%',
                          left: `${sliderPercent}%`,
                          width: 20,
                          height: 20,
                          borderRadius: 10,
                          marginLeft: -10,
                          marginTop: -10,
                          backgroundColor: theme.colors.accent,
                          borderWidth: 2,
                          borderColor: theme.colors.bgBase,
                        }}
                      />
                    </View>
                    <Text variant="caption" tone="secondary">
                      {t('photos.compare.dragHint')}
                    </Text>
                    <Text variant="caption" tone="secondary">
                      {t('photos.compare.splitLabel', { percent: sliderPercent })}
                    </Text>
                    <View style={{ flexDirection: 'row', gap: theme.spacing.s8 }}>
                      <PillButton
                        testID="photos-slider-minus"
                        variant="secondary"
                        leadingIcon={Minus}
                        label="-10"
                        onPress={() => setSliderPercent((p) => clampSliderPercent(p - 10))}
                      />
                      <PillButton
                        testID="photos-slider-plus"
                        variant="secondary"
                        leadingIcon={Plus}
                        label="+10"
                        onPress={() => setSliderPercent((p) => clampSliderPercent(p + 10))}
                      />
                    </View>
                  </View>
                )}
              </SectionCard>
            </>
          )}
        </View>
      ) : null}

      <Modal
        visible={selectedSession !== null}
        animationType="slide"
        onRequestClose={handleCloseSessionDetail}>
        {selectedSession ? (
          <Screen testID="photo-session-detail" edges={['top', 'left', 'right', 'bottom']}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: theme.spacing.s12,
              }}>
              <Text variant="title">{selectedSession.localDate}</Text>
              <PillButton
                testID="photo-detail-close"
                variant="secondary"
                leadingIcon={X}
                label={t('common.close')}
                onPress={handleCloseSessionDetail}
              />
            </View>

            <SectionCard title={t('photos.detail.photosTitle')}>
              {selectedSessionPhotos.length === 0 ? (
                <Text tone="secondary">{t('photos.empty')}</Text>
              ) : (
                <View style={{ gap: theme.spacing.s12 }}>
                  {selectedSessionPhotos.map((p) => (
                    <View key={p.id} style={{ gap: theme.spacing.s4 }}>
                      <Text variant="label">{viewLabel(p.viewId)}</Text>
                      <View
                        style={{
                          height: 150,
                          borderRadius: theme.radius.inner,
                          overflow: 'hidden',
                        }}>
                        <DecryptedPhotoPreview
                          testID={`photo-detail-image-${p.viewId}`}
                          encryptedFilePath={p.encryptedFilePath}
                          seed={p.id}
                        />
                      </View>
                    </View>
                  ))}
                </View>
              )}
            </SectionCard>

            <SectionCard title={t('photos.detail.noteTitle')}>
              <TextInput
                testID="photo-detail-note-input"
                value={detailNoteDraft}
                onChangeText={(value) => {
                  setDetailNoteDraft(value);
                  setDetailNoteSaved(false);
                }}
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
                testID="photo-detail-save-note"
                leadingIcon={Check}
                label={t('photos.detail.saveNote')}
                onPress={handleSaveDetailNote}
              />
              {detailNoteSaved ? (
                <Text testID="photo-detail-note-saved" variant="caption" tone="accent">
                  {t('photos.detail.noteSaved')}
                </Text>
              ) : null}
            </SectionCard>

            <SectionCard>
              <PillButton
                testID="photo-detail-delete"
                variant="secondary"
                leadingIcon={Trash2}
                label={t('photos.detail.deleteSession')}
                onPress={() => setConfirmDeleteSession(true)}
              />
              {confirmDeleteSession ? (
                <CautionCard
                  testID="photo-detail-delete-confirm-card"
                  title={t('photos.detail.deleteConfirmTitle')}
                  body={t('photos.detail.deleteConfirmBody')}>
                  <View style={{ gap: theme.spacing.s8 }}>
                    <PillButton
                      testID="photo-detail-delete-confirm"
                      label={t('photos.detail.deleteConfirmAction')}
                      onPress={handleConfirmDeleteSession}
                    />
                    <PillButton
                      testID="photo-detail-delete-cancel"
                      variant="secondary"
                      label={t('common.cancel')}
                      onPress={() => setConfirmDeleteSession(false)}
                    />
                  </View>
                </CautionCard>
              ) : null}
            </SectionCard>
          </Screen>
        ) : null}
      </Modal>

      <GuidedCameraModal
        visible={cameraViewId !== null}
        viewId={cameraViewId ?? undefined}
        viewLabel={cameraViewId ? viewLabel(cameraViewId) : ''}
        ghostUri={activeGhostUri}
        onCapture={handleModalCapture}
        onClose={handleCloseCamera}
      />

      <NotMedicalAdviceFooter />
    </Screen>
  );
}
