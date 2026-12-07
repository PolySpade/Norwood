import { Camera, ClipboardCheck, Pill, Play, X, type LucideIcon } from '@/ui/icons';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, Easing, Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ListRow } from '@/ui/components/ListRow';
import { Text } from '@/ui/components/Text';
import { useTheme } from '@/ui/theme';

import { useReduceMotion } from './useReduceMotion';

export type AddSheetAction = 'routine' | 'checkin' | 'photos' | 'treatment';

export type AddSheetProps = {
  visible: boolean;
  onClose: () => void;
  onSelectAction?: (action: AddSheetAction) => void;
};

/** Far enough to start fully below any phone screen. */
const OFFSCREEN = 600;

/**
 * The sheet behind the "+" button. Opens routines, check-ins, photo sessions,
 * or treatment setup.
 */
export function AddSheet({ visible, onClose, onSelectAction }: AddSheetProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!visible) {
      progress.setValue(0);
      return;
    }
    if (reduceMotion) {
      progress.setValue(1);
      return;
    }
    Animated.timing(progress, {
      toValue: 1,
      duration: theme.motion.base,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [visible, reduceMotion, progress, theme.motion.base]);

  const close = () => {
    if (reduceMotion) {
      onClose();
      return;
    }
    Animated.timing(progress, {
      toValue: 0,
      duration: theme.motion.fast,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(() => onClose());
  };

  const rows: { key: AddSheetAction; icon: LucideIcon; title: string; caption: string }[] = [
    {
      key: 'routine',
      icon: Play,
      title: t('addSheet.startRoutine'),
      caption: t('addSheet.startRoutineCaption'),
    },
    {
      key: 'checkin',
      icon: ClipboardCheck,
      title: t('addSheet.logCheckIn'),
      caption: t('addSheet.logCheckInCaption'),
    },
    {
      key: 'photos',
      icon: Camera,
      title: t('addSheet.takePhotos'),
      caption: t('addSheet.takePhotosCaption'),
    },
    {
      key: 'treatment',
      icon: Pill,
      title: t('addSheet.addTreatment'),
      caption: t('addSheet.addTreatmentCaption'),
    },
  ];

  const handleRowPress = (action: AddSheetAction) => {
    onClose();
    onSelectAction?.(action);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={close}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Animated.View
          style={{
            position: 'absolute',
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            backgroundColor: theme.colors.scrim,
            opacity: progress,
          }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            onPress={close}
            testID="add-sheet-scrim"
            style={{ flex: 1 }}
          />
        </Animated.View>

        <Animated.View
          accessibilityViewIsModal
          testID="add-sheet"
          style={{
            backgroundColor: theme.colors.bgCard,
            borderTopLeftRadius: theme.radius.sheet,
            borderTopRightRadius: theme.radius.sheet,
            paddingHorizontal: theme.layout.screenPadding,
            paddingTop: theme.spacing.s20,
            paddingBottom: insets.bottom + theme.spacing.s24,
            gap: theme.spacing.s12,
            transform: [
              {
                translateY: progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [OFFSCREEN, 0],
                }),
              },
            ],
          }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingLeft: theme.spacing.s4,
            }}>
            <Text variant="cardTitle">{t('addSheet.title')}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
              onPress={close}
              testID="add-sheet-close"
              style={{
                width: theme.minTouchTarget,
                height: theme.minTouchTarget,
                borderRadius: theme.radius.pill,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: theme.colors.bgCardRaised,
              }}>
              <X size={20} strokeWidth={1.75} color={theme.colors.textPrimary} />
            </Pressable>
          </View>

          {rows.map((row) => (
            <ListRow
              key={row.key}
              icon={row.icon}
              title={row.title}
              caption={row.caption}
              onPress={onSelectAction ? () => handleRowPress(row.key) : undefined}
              testID={`add-sheet-row-${row.key}`}
            />
          ))}
        </Animated.View>
      </View>
    </Modal>
  );
}
