import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Modal,
  Pressable,
  ScrollView,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useFormat } from '@/ui/format';
import { Clock } from '@/ui/icons';
import { useTheme } from '@/ui/theme';

import { PillButton } from './PillButton';
import { Text } from './Text';

const ITEM_HEIGHT = 48;
/** Odd, so one row sits in the middle. */
const VISIBLE_ROWS = 5;
const EDGE_SPACE = (ITEM_HEIGHT * (VISIBLE_ROWS - 1)) / 2;

const HOURS = ['12', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11'];
const MINUTES = Array.from({ length: 60 }, (_, minute) => String(minute).padStart(2, '0'));

type WheelProps = {
  /** Already translated. */
  label: string;
  items: readonly string[];
  index: number;
  onChange: (index: number) => void;
  testID?: string;
};

function Wheel({ label, items, index, onChange, testID }: WheelProps) {
  const scroller = useRef<ScrollViewInstance>(null);
  const placed = useRef(false);
  const current = useRef(index);

  const select = (next: number) => {
    const clamped = Math.min(Math.max(next, 0), items.length - 1);
    if (clamped === current.current) return;
    current.current = clamped;
    onChange(clamped);
  };
  const moveTo = (next: number) => {
    const clamped = Math.min(Math.max(next, 0), items.length - 1);
    scroller.current?.scrollTo({ y: clamped * ITEM_HEIGHT, animated: true });
    select(clamped);
  };
  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    // Layout can report the top before the starting row is in place.
    if (!placed.current) return;
    select(Math.round(event.nativeEvent.contentOffset.y / ITEM_HEIGHT));
  };

  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: items[index] }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(event) =>
        moveTo(current.current + (event.nativeEvent.actionName === 'increment' ? 1 : -1))
      }
      style={{ flex: 1, height: ITEM_HEIGHT * VISIBLE_ROWS }}>
      <ScrollView
        ref={scroller}
        showsVerticalScrollIndicator={false}
        snapToInterval={ITEM_HEIGHT}
        decelerationRate="fast"
        scrollEventThrottle={16}
        overScrollMode="never"
        contentContainerStyle={{ paddingVertical: EDGE_SPACE }}
        onContentSizeChange={() => {
          if (placed.current) return;
          scroller.current?.scrollTo({ y: current.current * ITEM_HEIGHT, animated: false });
          placed.current = true;
        }}
        onScroll={handleScroll}>
        {items.map((item, i) => (
          <Pressable
            key={item}
            testID={testID ? `${testID}-${item.toLowerCase()}` : undefined}
            onPress={() => moveTo(i)}
            style={{ height: ITEM_HEIGHT, alignItems: 'center', justifyContent: 'center' }}>
            <Text
              variant={i === index ? 'title' : 'body'}
              tone={i === index ? undefined : 'secondary'}
              maxFontSizeMultiplier={1.3}>
              {item}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

export type TimePickerProps = {
  /** "HH:MM", 24-hour. */
  value: string;
  onChange: (value: string) => void;
  /** Already translated. */
  label: string;
  testID?: string;
};

/** Shows a time; a tap opens wheels to change it. Nothing changes until it is saved. */
export function TimePicker({ value, onChange, label, testID }: TimePickerProps) {
  const theme = useTheme();
  const format = useFormat();
  const [open, setOpen] = useState(false);

  return (
    <>
      <Pressable
        testID={testID}
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${format.clock(value)}`}
        style={({ pressed }) => ({
          minHeight: 56,
          flexDirection: 'row',
          alignItems: 'center',
          gap: theme.spacing.s12,
          paddingHorizontal: theme.spacing.s16,
          borderRadius: theme.radius.inner,
          backgroundColor: theme.colors.bgCardRaised,
          opacity: pressed ? 0.7 : 1,
        })}>
        <Clock size={20} strokeWidth={1.75} color={theme.colors.accentText} />
        <Text style={{ flex: 1 }}>{label}</Text>
        <Text testID={testID ? `${testID}-value` : undefined} variant="bodyStrong" tone="accent">
          {format.clock(value)}
        </Text>
      </Pressable>
      <Modal
        visible={open}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setOpen(false)}>
        {open ? (
          <TimeSheet
            value={value}
            label={label}
            testID={testID}
            onClose={() => setOpen(false)}
            onSave={(next) => {
              setOpen(false);
              if (next !== value) onChange(next);
            }}
          />
        ) : null}
      </Modal>
    </>
  );
}

function TimeSheet({
  value,
  label,
  testID = 'time-picker',
  onClose,
  onSave,
}: Omit<TimePickerProps, 'onChange'> & {
  onClose: () => void;
  onSave: (value: string) => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const [startHours = 0, startMinutes = 0] = value.split(':').map(Number);
  const [hour, setHour] = useState(startHours % 12);
  const [minute, setMinute] = useState(startMinutes);
  const [period, setPeriod] = useState(startHours >= 12 ? 1 : 0);

  const save = () =>
    onSave(`${String(hour + period * 12).padStart(2, '0')}:${String(minute).padStart(2, '0')}`);

  return (
    <View style={{ flex: 1, justifyContent: 'flex-end', alignItems: 'center' }}>
      <Pressable
        testID={`${testID}-scrim`}
        accessibilityRole="button"
        accessibilityLabel={t('common.close')}
        onPress={onClose}
        style={{
          position: 'absolute',
          top: 0,
          right: 0,
          bottom: 0,
          left: 0,
          backgroundColor: theme.colors.scrim,
        }}
      />
      <View
        accessibilityViewIsModal
        style={{
          width: '100%',
          maxWidth: 480,
          gap: theme.spacing.s16,
          paddingTop: theme.spacing.s24,
          paddingHorizontal: theme.layout.screenPadding,
          paddingBottom: insets.bottom + theme.spacing.s24,
          borderTopLeftRadius: theme.radius.sheet,
          borderTopRightRadius: theme.radius.sheet,
          backgroundColor: theme.colors.bgCard,
        }}>
        <Text variant="cardTitle" style={{ textAlign: 'center' }}>
          {label}
        </Text>
        <View style={{ flexDirection: 'row' }}>
          {/* Marks the chosen row across all three wheels. */}
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: EDGE_SPACE,
              left: 0,
              right: 0,
              height: ITEM_HEIGHT,
              borderRadius: theme.radius.inner,
              backgroundColor: theme.colors.accentSoft,
            }}
          />
          <Wheel
            testID={`${testID}-hour`}
            label={t('common.time.hour')}
            items={HOURS}
            index={hour}
            onChange={setHour}
          />
          <Wheel
            testID={`${testID}-minute`}
            label={t('common.time.minute')}
            items={MINUTES}
            index={minute}
            onChange={setMinute}
          />
          <Wheel
            testID={`${testID}-period`}
            label={t('common.time.period')}
            items={[t('common.time.am'), t('common.time.pm')]}
            index={period}
            onChange={setPeriod}
          />
        </View>
        <PillButton testID={`${testID}-save`} label={t('common.time.set')} onPress={save} />
        <PillButton
          testID={`${testID}-cancel`}
          variant="secondary"
          label={t('common.cancel')}
          onPress={onClose}
        />
      </View>
    </View>
  );
}