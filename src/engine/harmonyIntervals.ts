// Classify the pitch classes of the complete symbol, including extensions in other octaves.
export function hasIntervalMod12(intervals: readonly number[], target: number): boolean {
  const pc = ((target % 12) + 12) % 12;
  return intervals.some(iv => ((iv % 12) + 12) % 12 === pc);
}

export function isMinorQualityIntervals(intervals: readonly number[]): boolean {
  return hasIntervalMod12(intervals, 3) && !hasIntervalMod12(intervals, 4);
}

export function hasDominant7Intervals(intervals: readonly number[]): boolean {
  return hasIntervalMod12(intervals, 4) && hasIntervalMod12(intervals, 10);
}

export function hasDom7SusIntervals(intervals: readonly number[]): boolean {
  // An 11th above a minor third (m11) does not suspend the third.
  return !hasIntervalMod12(intervals, 3) && !hasIntervalMod12(intervals, 4) &&
    hasIntervalMod12(intervals, 5) && hasIntervalMod12(intervals, 10);
}
