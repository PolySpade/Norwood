/**
 * Supply and refill reminder cadence math.
 *
 * Product rule: refill items hold ONLY name, cadenceDays, and lastRestockedDate
 * — no doses, no brands, and no store/affiliate links.
 */
import { toLocalDate } from '@/db/helpers';
import { parseLocalDate } from '@/features/habits/streaks';

export const REFILL_CADENCE_PRESETS = [30, 60, 90] as const;

export type RefillCadencePreset = (typeof REFILL_CADENCE_PRESETS)[number];

export interface RefillStatus {
  nextDueDate: string;
  daysRemaining: number;
  isDueOrOverdue: boolean;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function computeRefillStatus(
  item: { lastRestockedDate: string; cadenceDays: number },
  today: string
): RefillStatus {
  const safeCadence = Math.max(1, Math.round(item.cadenceDays));
  const baseDate = parseLocalDate(item.lastRestockedDate);
  const dueDate = new Date(
    baseDate.getFullYear(),
    baseDate.getMonth(),
    baseDate.getDate() + safeCadence,
    12,
    0,
    0,
    0
  );
  const nextDueDate = toLocalDate(dueDate);
  const daysRemaining = Math.round(
    (parseLocalDate(nextDueDate).getTime() - parseLocalDate(today).getTime()) / MS_PER_DAY
  );

  return {
    nextDueDate,
    daysRemaining,
    isDueOrOverdue: daysRemaining <= 0,
  };
}
