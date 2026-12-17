import type { ChordEvent } from './types';

/** Only the final change in a split bar can lead into another section.
 * A standalone template loops at its end, never at intermediate cycles. */
export function isSplitSeam(score: readonly ChordEvent[], index: number) {
  const ch = score[index], next = score[index + 1];
  if (!index || score[index - 1].bar !== ch.bar) return false;
  return ch.directive ? !!next && next.cycleIndex !== ch.cycleIndex : !next;
}
