import { MIDI_PPQN, transportStepTicks } from './midiNotes';

/** A PAD phrase owns a single expression contour across all fingers.
 * These profiles are also the source of the generated C17 read-only tables.
 * Positions stay on the straight grid until the host projects them. */
export type PadExpressionPoint = { tick: number; value: number };
export const PAD_EXPRESSION_MIN_TICKS = 600;
export const PAD_EXPRESSION_TAIL = [76, 62, 48] as const;
export const PAD_RAMP = { stepMs: 50, maxDelta: 3, maxSpan: 2 * MIDI_PPQN } as const;

/** L4 only. Stream between performed points without expanding the score buffer.
 * Hold through long gaps, easing into the next point during its last two beats. */
export function createPadExpressionSink(bpm: number, emit: (tick: number, value: number) => void) {
  const interval = Math.round(bpm * MIDI_PPQN * PAD_RAMP.stepMs / 60000);
  const minimum = transportStepTicks(bpm);
  let lastTick = 0, lastValue = -1;
  return (tick: number, value: number) => {
    if (lastValue >= 0 && value !== lastValue) {
      const span = Math.min(tick - lastTick, PAD_RAMP.maxSpan);
      const distance = Math.abs(value - lastValue);
      const steps = Math.min(distance, Math.floor(span / minimum),
        Math.max(Math.round(span / interval), Math.ceil(distance / PAD_RAMP.maxDelta)));
      for (let i = 1; i < steps; i++) {
        emit(tick - span + Math.round(span * i / steps),
          Math.round((lastValue * (steps - i) + value * i) / steps));
      }
    }
    if (value !== lastValue) emit(tick, value);
    lastTick = tick;
    lastValue = value;
  };
}

// The energy input is already quantized to 0..100 by the voicing writer.
// Share the same discrete dynamic levels between the two score writers.
function padDynamics(energyPct: number) {
  const peak = Math.min(102, 84 + Math.floor(energyPct * 16 / 100));
  const floor = Math.max(76, peak - 12);
  return { entrance: Math.max(64, peak - 24), peak, fall: peak - 6, floor, release: floor + 2 };
}

export const PAD_LEVELS = Object.freeze(Array.from({ length: 101 }, (_, i) => Object.freeze(padDynamics(i))));
type Levels = ReturnType<typeof padDynamics>;
type Level = number | keyof Levels;

type Curve = {
  middlePct: number; endPct: number; middleLimit?: number;
  levels: readonly [Level, Level, Level]; cutLevel?: number;
};
export const PAD_CURVES = {
  build:  { middlePct: 50, endPct: 88, levels: [76, 94, 108] },
  button: { middlePct: 50, endPct: 88, levels: [92, 84, 76] },
  fade:   { middlePct: 50, endPct: 88, levels: [88, 70, 50] },
  entry:  { middlePct: 50, endPct: 88, middleLimit: 720, levels: ['entrance', 'peak', 'fall'], cutLevel: 62 },
  jazz:   { middlePct: 55, endPct: 90, levels: [76, 88, 78], cutLevel: 60 },
  pulse:  { middlePct: 55, endPct: 90, levels: ['floor', 'peak', 'release'], cutLevel: 60 },
} as const satisfies Record<string, Curve>;

export type PadCurve = keyof typeof PAD_CURVES;

// The caller has already resolved ties and cuts. A fully tied chord can
// continue the previous level without restarting the contour.
export function padCurve(swell: number, button: boolean, fresh: boolean, attack: boolean,
  cut: boolean, jazz: boolean): PadCurve | undefined {
  if (swell === 2) return 'build';
  if (swell === 3) return button ? 'button' : 'fade';
  if (fresh || swell === 1) return 'entry';
  if (attack || cut) return jazz ? 'jazz' : 'pulse';
}

export function createPadExpressionWriter() {
  let last = 0;
  let points: PadExpressionPoint[] = [];
  function point(tick: number, value: number) {
    if (value === last) return;
    points.push({ tick, value });
    last = value;
  }
  return {
    // A button tail only exists when the prior grip was actually extended.
    tail(start: number, end: number) {
      const [a, b, c] = PAD_EXPRESSION_TAIL;
      point(start, a);
      point(Math.min(end - 120, start + Math.floor((end - start) / 2)), b);
      point(Math.max(start + 120, end - 48), c);
    },
    write(start: number, duration: number, curve: PadCurve | undefined, energyPct: number, cut: boolean) {
      if (!curve || duration < PAD_EXPRESSION_MIN_TICKS) return;
      const shape: Curve = PAD_CURVES[curve];
      const level = (v: Level) => typeof v === 'number' ? v : PAD_LEVELS[energyPct][v];
      const mid = Math.min(shape.middleLimit ?? duration, Math.floor(duration * shape.middlePct / 100));
      point(start, level(shape.levels[0]));
      point(start + mid, level(shape.levels[1]));
      point(start + Math.floor(duration * shape.endPct / 100),
        cut && shape.cutLevel !== undefined ? shape.cutLevel : level(shape.levels[2]));
    },
    take() {
      const block = points;
      points = [];
      return block;
    },
  };
}
