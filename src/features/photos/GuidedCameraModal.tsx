/**
 * Guided camera modal with optional ghost overlay from the previous session's
 * matching view, camera flip, and simulator fallback capture.
 */
import { CameraView, useCameraPermissions, type CameraType } from 'expo-camera';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Modal, StyleSheet, View } from 'react-native';

import { Badge, Chip, IconButton, PillButton, Screen, SectionCard, Text } from '@/ui/components';
import { Camera, SwitchCamera, X } from '@/ui/icons';
import { useTheme } from '@/ui/theme';

export interface GuidedCameraModalProps {
  visible: boolean;
  viewId?: string;
  viewLabel: string;
  ghostUri: string | null;
  onCapture: (uri: string) => void | Promise<void>;
  onClose: () => void;
}

interface GuidedCameraContentProps {
  viewId?: string;
  viewLabel: string;
  ghostUri: string | null;
  onCapture: (uri: string) => void | Promise<void>;
  onClose: () => void;
}

function GuidedCameraContent({
  viewId,
  viewLabel,
  ghostUri,
  onCapture,
  onClose,
}: GuidedCameraContentProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const cameraRef = useRef<CameraView | null>(null);
  const [permission, requestPermission] = useCameraPermissions();

  const [facing, setFacing] = useState<CameraType>('back');
  const [ghostEnabled, setGhostEnabled] = useState(true);
  const [capturing, setCapturing] = useState(false);

  const fallbackUri = viewId ? `camera://${viewId}` : 'camera://simulator';

  const handleCapturePhoto = async () => {
    if (capturing) return;
    setCapturing(true);
    try {
      const photo = await cameraRef.current?.takePictureAsync({
        quality: 0.85,
        base64: false,
      });
      if (photo?.uri) {
        await onCapture(photo.uri);
      }
    } catch {
      // Simulator or hardware capture error; user can retry or use fallback capture.
    } finally {
      setCapturing(false);
    }
  };

  const handleFallbackCapture = async () => {
    if (capturing) return;
    setCapturing(true);
    try {
      await onCapture(fallbackUri);
    } finally {
      setCapturing(false);
    }
  };

  const handleToggleFacing = () => {
    setFacing((prev) => (prev === 'back' ? 'front' : 'back'));
  };

  return (
    <Screen
      testID="guided-camera-modal"
      scroll={false}
      edges={['top', 'left', 'right', 'bottom']}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: theme.spacing.s12,
        }}>
        <Text variant="title" style={{ flex: 1 }}>
          {viewLabel}
        </Text>
        <IconButton
          testID="camera-close"
          icon={X}
          accessibilityLabel={t('common.close')}
          onPress={onClose}
        />
      </View>

      {!permission?.granted ? (
        <SectionCard testID="camera-permission-card" title={t('photos.camera.permissionTitle')}>
          <Text tone="secondary">{t('photos.camera.permissionBody')}</Text>
          <PillButton
            testID="camera-grant-permission"
            leadingIcon={Camera}
            label={t('photos.camera.grantPermission')}
            onPress={() => void requestPermission()}
          />
          {__DEV__ ? (
            <PillButton
              testID="camera-simulator-fallback"
              variant="secondary"
              label={t('photos.camera.simulatorFallback')}
              busy={capturing}
              onPress={() => void handleFallbackCapture()}
            />
          ) : null}
        </SectionCard>
      ) : (
        <View style={{ flex: 1, gap: theme.spacing.s12 }}>
          <View
            style={{
              flex: 1,
              borderRadius: theme.radius.card,
              overflow: 'hidden',
              backgroundColor: theme.colors.bgCard,
              position: 'relative',
            }}>
            <CameraView
              ref={cameraRef}
              testID="camera-preview"
              facing={facing}
              style={{ flex: 1 }}
            />
            {ghostUri && ghostEnabled ? (
              <Image
                testID="camera-ghost-overlay"
                source={{ uri: ghostUri }}
                resizeMode="cover"
                pointerEvents="none"
                style={[StyleSheet.absoluteFill, { opacity: 0.28 }]}
              />
            ) : null}
            {ghostUri && ghostEnabled ? (
              <View style={{ position: 'absolute', top: theme.spacing.s12, left: theme.spacing.s12 }}>
                <Badge tone="onImage" label={t('photos.camera.ghostOpacityLabel')} />
              </View>
            ) : null}
          </View>

          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: theme.spacing.s8,
            }}>
            {ghostUri ? (
              <Chip
                testID="camera-ghost-toggle"
                label={t('photos.camera.ghostToggle')}
                selected={ghostEnabled}
                onPress={() => setGhostEnabled((v) => !v)}
              />
            ) : null}
            <PillButton
              testID="camera-flip"
              variant="secondary"
              leadingIcon={SwitchCamera}
              label={t('photos.camera.flipCamera')}
              onPress={handleToggleFacing}
            />
          </View>

          <PillButton
            testID="camera-capture"
            leadingIcon={Camera}
            label={t('photos.camera.capturePhoto')}
            busy={capturing}
            onPress={() => void handleCapturePhoto()}
          />
          {__DEV__ ? (
            <PillButton
              testID="camera-simulator-fallback"
              variant="secondary"
              label={t('photos.camera.simulatorFallback')}
              busy={capturing}
              onPress={() => void handleFallbackCapture()}
            />
          ) : null}
        </View>
      )}
    </Screen>
  );
}

export function GuidedCameraModal({
  visible,
  viewId,
  viewLabel,
  ghostUri,
  onCapture,
  onClose,
}: GuidedCameraModalProps) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      {visible ? (
        <GuidedCameraContent
          viewId={viewId}
          viewLabel={viewLabel}
          ghostUri={ghostUri}
          onCapture={onCapture}
          onClose={onClose}
        />
      ) : null}
    </Modal>
  );
}
