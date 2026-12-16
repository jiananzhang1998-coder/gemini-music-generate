import type { ArrangementPlan } from './arrangementPlan';

export type BlockBars = 2 | 4;

/** Zero-based half-open ranges. Pickups and long holds belong to the block
 * containing their written onset. Never restart the two-bar pattern phase. */
export function* phraseBlocks(plan: ArrangementPlan, blockBars: BlockBars = 4) {
  if (blockBars !== 2 && blockBars !== 4) throw new RangeError('Expected 2 or 4 bars per block');
  let endSlot = 0;
  for (let firstBar = 0; firstBar < plan.totalBars; firstBar += blockBars) {
    const endBar = Math.min(firstBar + blockBars, plan.totalBars);
    const firstSlot = endSlot;
    while (endSlot < plan.slots.length && plan.slots[endSlot].harmony.bar <= endBar) ++endSlot;
    yield { firstBar, endBar, firstSlot, endSlot };
  }
}
