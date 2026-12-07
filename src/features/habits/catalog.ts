/**
 * Habit catalog & wash-day sequence logic (master prompt 5, 5.1, decision 1 & 13).
 */
import {
  getContent,
  isEntryHidden,
  stressToolView,
  visible,
  type ContentDocument,
} from '@/content';

export type HabitCatalogCollection =
  | 'interventions'
  | 'stress_and_recovery_tools'
  | 'system_habits'
  | 'nutrition.optional_habits';

export interface HabitCatalogItem {
  collection: HabitCatalogCollection;
  sourceId: string;
  name: string;
  /** Optional copy rule from database (e.g. sugary_drinks_count neutral counter). */
  copyRule?: string;
  /** Type for nutrition optional habits (`yes_no` | `count` | `list`). */
  habitType?: string;
  /** True for stress tools where hair claims are disallowed. */
  hairClaimAllowed?: boolean;
}

/**
 * Lists every database habit a user can add to their Today timeline:
 * - `interventions` where `trackable_as_habit === true` and `requires_clinician === false` (decision 13)
 * - `stress_and_recovery_tools` (decision 1: always usable, evidence text gated separately)
 * - `system_habits`
 * - `nutrition.optional_habits` (off by default)
 */
export function listDatabaseHabitCatalog(
  doc: ContentDocument = getContent()
): HabitCatalogItem[] {
  const items: HabitCatalogItem[] = [];

  for (const intervention of visible(doc.interventions)) {
    if (intervention.trackable_as_habit && !intervention.requires_clinician) {
      items.push({
        collection: 'interventions',
        sourceId: intervention.id,
        name: intervention.name,
      });
    }
  }

  for (const tool of doc.stress_and_recovery_tools) {
    const view = stressToolView(tool);
    items.push({
      collection: 'stress_and_recovery_tools',
      sourceId: view.id,
      name: view.name,
      hairClaimAllowed: view.hairClaimAllowed,
    });
  }

  for (const sys of visible(doc.system_habits)) {
    items.push({
      collection: 'system_habits',
      sourceId: sys.id,
      name: sys.name,
    });
  }

  if (!isEntryHidden(doc.nutrition)) {
    for (const opt of visible(doc.nutrition.optional_habits)) {
      items.push({
        collection: 'nutrition.optional_habits',
        sourceId: opt.id,
        name: opt.name,
        habitType: opt.type,
        copyRule: opt.copy_rule,
      });
    }
  }

  return items;
}

export type WashDaySlotId = 'massage_or_oil' | 'shampoo' | 'dry' | 'topical_treatment';

/** Default suggested wash-day order ("a common sequence", reorderable by the user). */
export const DEFAULT_WASH_DAY_SEQUENCE: readonly WashDaySlotId[] = [
  'massage_or_oil',
  'shampoo',
  'dry',
  'topical_treatment',
];

export function moveWashDaySlot(
  order: readonly WashDaySlotId[],
  index: number,
  direction: 'up' | 'down'
): WashDaySlotId[] {
  const target = direction === 'up' ? index - 1 : index + 1;
  if (index < 0 || index >= order.length || target < 0 || target >= order.length) {
    return [...order];
  }
  const next = [...order];
  const [moved] = next.splice(index, 1);
  next.splice(target, 0, moved!);
  return next;
}
