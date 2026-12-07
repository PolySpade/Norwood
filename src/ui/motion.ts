/**
 * Motion helpers: short and soft, and instant when the system asks for
 * reduced motion. Components animate through these so that rule lives in
 * one place.
 */
import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import {
  Easing,
  ReduceMotion,
  useReducedMotion as useReducedMotionAtLaunch,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { motion } from '@/ui/theme';

export type MotionSpeed = keyof typeof motion;

/**
 * Whether the system "Reduce Motion" setting is on. Starts from the value
 * Reanimated read at launch (synchronous, so the first frame is right) and
 * follows later changes through AccessibilityInfo.
 */
export function useReducedMotion(): boolean {
  const atLaunch = useReducedMotionAtLaunch();
  const [reduced, setReduced] = useState(atLaunch);

  useEffect(() => {
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => subscription.remove();
  }, []);

  return reduced;
}

/**
 * Spring for the "+" button and the success check: one soft overshoot.
 * Duration-based, per Reanimated 4's spring config.
 */
export const softSpring = {
  duration: 450,
  dampingRatio: 0.7,
} as const;

/**
 * Animates to `value` with an ease-out curve (150-250 ms), or returns the
 * value itself, which assigns it instantly, when motion is reduced.
 */
export function timingTo(value: number, reduced: boolean, speed: MotionSpeed = 'base'): number {
  if (reduced) {
    return value;
  }
  return withTiming(value, {
    duration: motion[speed],
    easing: Easing.out(Easing.cubic),
    reduceMotion: ReduceMotion.System,
  });
}

/** Springs to `value`, or assigns it instantly when motion is reduced. */
export function springTo(value: number, reduced: boolean): number {
  if (reduced) {
    return value;
  }
  return withSpring(value, { ...softSpring, reduceMotion: ReduceMotion.System });
}

/** Keeps a progress value inside 0-1; anything unusable becomes 0. */
export function clamp01(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.min(1, Math.max(0, value));
}
