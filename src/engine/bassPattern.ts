import { getGrooveDrumKit, GROOVE_MODE_META, maskToStepBeats, regularKickGrid } from './corpus100';
import type { DrumKitVariantIndex, GrooveModeId } from './types';

export type BassDegree =
  | 'root'
  | 'third'
  | 'fifth'
  | 'octave'
  | 'sixth'
  | 'b7'
  | 'ghost'
  | 'strong_eighth'
  | 'chromatic'
  | 'approach'
  | 'pedal';

export interface BassStroke {
  beat: number;
  degree: BassDegree;
  gate: number;
  accent: number;
  chance: number;
}

export const BASS_FILL_ORDER = [
  'pop_5_6_1', 'soul_5_b7_1', 'blues_3_5_1', 'octave_drop',
  'double_chrom', 'jazz_enclosure', 'ballad_late_pickup', 'cinematic_pedal_climb',
] as const;
export type BassFillId = typeof BASS_FILL_ORDER[number];

export interface BassPatternMeta {
  readonly index: number;
  readonly code: string;
  readonly label: string;
  readonly kickLocked: boolean;
}

/** Curated L3 Bass pattern pools per Groove (const-mirrorable in GNU C17).
 * Index 0 is always the canonical baseline; subsequent entries add distinct
 * rhythmic/melodic idioms drawn deterministically per song in L3.
 * Kick-lock grooves (boombap, lofi_halftime, rnb, rnb_halftime, pop_16th_ballad)
 * stay 100% locked to authored kick anchors while varying anchor voicing and
 * open-space pocket phrasing. */
export const GROOVE_BASS_PATTERNS: Readonly<Record<GrooveModeId, readonly BassPatternMeta[]>> = {
  boombap: [
    { index: 0, code: 'BB-0', label: '90s 锁底鼓 Chop + 闷音反弹', kickLocked: true },
    { index: 1, code: 'BB-1', label: 'Jazz-Hop 锁底鼓五声低音线', kickLocked: true },
  ],
  lofi_halftime: [
    { index: 0, code: 'LF-0', label: 'Sub 长呼吸锁底鼓', kickLocked: true },
    { index: 1, code: 'LF-1', label: 'Sub 锁底鼓五度八度回落', kickLocked: true },
  ],
  jazz: [
    { index: 0, code: 'JZ-0', label: '跨小节波浪 4-Feel Walking', kickLocked: false },
    { index: 1, code: 'JZ-1', label: 'Bebop 包围音与双半音步行', kickLocked: false },
    { index: 2, code: 'JZ-2', label: 'Ray Brown 摇摆跳拍 Walking', kickLocked: false },
  ],
  jazz_bossa: [
    { index: 0, code: 'JB-0', label: 'Brush 2-Feel Trio', kickLocked: false },
    { index: 1, code: 'JB-1', label: '摇摆二拍与弱拍应答', kickLocked: false },
  ],
  rnb: [
    { index: 0, code: 'RB-0', label: 'Neo-Soul 锁底鼓 Pocket + Ghost', kickLocked: true },
    { index: 1, code: 'RB-1', label: '锁底鼓 16分灵魂弹跳', kickLocked: true },
    { index: 2, code: 'RB-2', label: '锁底鼓留白旋律低音', kickLocked: true },
  ],
  rnb_halftime: [
    { index: 0, code: 'RH-0', label: 'Pino 留白长音与色彩应答', kickLocked: true },
    { index: 1, code: 'RH-1', label: '无品贝斯锁底鼓双音滑步', kickLocked: true },
  ],
  pop: [
    { index: 0, code: 'PP-0', label: '现代根五驱动脉冲', kickLocked: false },
    { index: 1, code: 'PP-1', label: 'City-Pop 切分八度律动', kickLocked: false },
    { index: 2, code: 'PP-2', label: '流行旋律低音线 (1-3-5-6)', kickLocked: false },
    { index: 3, code: 'PP-3', label: '切分呼吸推动', kickLocked: false },
  ],
  pop_16th_ballad: [
    { index: 0, code: 'PB-0', label: '抒情长音锁底鼓', kickLocked: true },
    { index: 1, code: 'PB-1', label: '锁底鼓 1-5-8 渐进分解', kickLocked: true },
    { index: 2, code: 'PB-2', label: '锁底鼓温暖三五连线', kickLocked: true },
  ],
  pianosong: [
    { index: 0, code: 'PS-0', label: '极简长踏板托底', kickLocked: false },
    { index: 1, code: 'PS-1', label: '1-5-8 叙事分解', kickLocked: false },
  ],
  pianosong_cinematic: [
    { index: 0, code: 'PC-0', label: '影视低音踏板托底', kickLocked: false },
    { index: 1, code: 'PC-1', label: '影视 1-5-8 渐进线条', kickLocked: false },
  ],
};

function mixBassHash32(x: number): number {
  let h = (x >>> 0) ^ 0x42504154;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

/** Deterministic L3 per-song Bass pattern pool selection (1:1 mirrored in GNU C17). */
export function resolveBassPatternIndex(groove: GrooveModeId, seed: number): number {
  const pool = GROOVE_BASS_PATTERNS[groove];
  if (!pool || pool.length <= 1) return 0;
  return mixBassHash32(seed >>> 0) % pool.length;
}

export function bassPatternMeta(groove: GrooveModeId, patternIndex: number): BassPatternMeta {
  const pool = GROOVE_BASS_PATTERNS[groove];
  return pool[patternIndex % pool.length] ?? pool[0];
}

/** Style-curated 4/8-bar phrase turnaround fill pools (index into BASS_FILL_ORDER). */
export const GROOVE_BASS_FILLS: Readonly<Record<GrooveModeId, readonly BassFillId[]>> = {
  boombap: ['soul_5_b7_1', 'blues_3_5_1'],
  lofi_halftime: ['octave_drop', 'soul_5_b7_1'],
  jazz: ['double_chrom', 'jazz_enclosure'],
  jazz_bossa: ['double_chrom', 'blues_3_5_1'],
  rnb: ['soul_5_b7_1', 'blues_3_5_1', 'octave_drop', 'double_chrom'],
  rnb_halftime: ['soul_5_b7_1', 'octave_drop'],
  pop: ['pop_5_6_1', 'octave_drop', 'soul_5_b7_1'],
  pop_16th_ballad: ['pop_5_6_1', 'octave_drop', 'blues_3_5_1', 'ballad_late_pickup'],
  pianosong: ['pop_5_6_1'],
  pianosong_cinematic: ['pop_5_6_1', 'octave_drop', 'cinematic_pedal_climb'],
};

/** The final stroke always approaches the next written bass. */
function fillRecipe(fill: BassFillId, fourFeel: boolean): readonly BassStroke[] {
  switch (fill) {
    case 'pop_5_6_1':
      return [
        { beat: 2.5, degree: 'fifth', gate: 0.44, accent: -2, chance: 1 },
        { beat: 3.0, degree: 'sixth', gate: 0.44, accent: -1, chance: 1 },
        { beat: 3.5, degree: 'approach', gate: 0.44, accent: -3, chance: 1 },
      ];
    case 'soul_5_b7_1':
      return [
        { beat: 2.5, degree: 'fifth', gate: 0.44, accent: -2, chance: 1 },
        { beat: 3.0, degree: 'b7', gate: 0.44, accent: -1, chance: 1 },
        { beat: 3.5, degree: 'approach', gate: 0.44, accent: -4, chance: 1 },
      ];
    case 'blues_3_5_1':
      return [
        { beat: 2.5, degree: 'third', gate: 0.44, accent: -2, chance: 1 },
        { beat: 3.0, degree: 'fifth', gate: 0.44, accent: 0, chance: 1 },
        { beat: 3.5, degree: 'approach', gate: 0.44, accent: -3, chance: 1 },
      ];
    case 'octave_drop':
      return [
        { beat: 2.5, degree: 'octave', gate: 0.44, accent: 1, chance: 1 },
        { beat: 3.0, degree: 'fifth', gate: 0.44, accent: -2, chance: 1 },
        { beat: 3.5, degree: 'approach', gate: 0.44, accent: -4, chance: 1 },
      ];
    case 'double_chrom':
      return fourFeel
        ? [
            // Turn on 3& and land on beat 4, leaving the drummer's 4& alone.
            { beat: 2.5, degree: 'fifth', gate: 0.28, accent: -5, chance: 1 },
            { beat: 3.0, degree: 'chromatic', gate: 0.9, accent: -2, chance: 1 },
          ]
        : [
            { beat: 3.0, degree: 'fifth', gate: 0.44, accent: -2, chance: 1 },
            { beat: 3.5, degree: 'chromatic', gate: 0.44, accent: -3, chance: 1 },
          ];
    case 'jazz_enclosure':
      return [
        { beat: 3.0, degree: 'fifth', gate: 0.44, accent: -1, chance: 1 },
        { beat: 3.5, degree: 'chromatic', gate: 0.28, accent: -4, chance: 1 },
      ];
    case 'ballad_late_pickup':
      return [
        { beat: 3.0, degree: 'fifth', gate: 0.44, accent: -3, chance: 1 },
        { beat: 3.5, degree: 'approach', gate: 0.40, accent: -6, chance: 1 },
      ];
    case 'cinematic_pedal_climb':
      return [
        { beat: 2.0, degree: 'fifth', gate: 1.32, accent: -2, chance: 1 },
        { beat: 3.5, degree: 'approach', gate: 0.42, accent: -5, chance: 1 },
      ];
  }
}

const FILL_ROWS = Object.fromEntries(BASS_FILL_ORDER.map(id => [id, [false, true].map(fourFeel => {
  const strokes = fillRecipe(id, fourFeel);
  let mask = 0;
  for (const stroke of strokes) {
    const step = stroke.beat * 4;
    if (!Number.isInteger(step) || step < 0 || step >= 16 || (1 << step) <= mask || stroke.chance !== 1)
      throw new Error('Invalid bass fill grid: ' + id);
    mask |= 1 << step;
  }
  return { strokes, mask };
})])) as Record<BassFillId, { strokes: readonly BassStroke[]; mask: number }[]>;

export function bassFillStrokes(fill: BassFillId, fourFeel = false) {
  return FILL_ROWS[fill][+fourFeel].strokes;
}
export function bassFillStepMask(fill: BassFillId, fourFeel = false) {
  return FILL_ROWS[fill][+fourFeel].mask;
}

/** Turnaround admission uses the uncut groove. A fill replaces only its tail
 * and must own every follow pulse in that tail. No extra RNG draws. */
export function selectBassFill(groove: GrooveModeId, seed: number, bar: number,
  grid: { solo: number; pulse: number }, restMask = 0): BassFillId | undefined {
  const pool = GROOVE_BASS_FILLS[groove];
  const first = (Math.floor(bar / 4) + ((seed ^ 0x42415353) >>> 8)) % pool.length;
  const pulse = GROOVE_MODE_META[groove].contract.bassFeel === 'kick_lock' ? grid.pulse : 0;
  for (let k = 0; k < pool.length; k++) {
    const id = pool[(first + k) % pool.length];
    const mask = bassFillStepMask(id, groove === 'jazz');
    const tail = -(mask & -mask);
    if (!(mask & (grid.solo | restMask)) && !(pulse & tail & ~mask)) return id;
  }
}

// One written chord, up to a bar. Long chords repeat the groove on the next downbeat.
export function bassPattern(groove: GrooveModeId, beats: number, patternIndex = 0): BassStroke[] {
  const notes: BassStroke[] = [];
  function add(beat: number, degree: BassDegree, gate: number, accent: number, chance = 1) {
    notes.push({ beat, degree, gate, accent, chance });
  }
  const pidx = patternIndex % GROOVE_BASS_PATTERNS[groove].length;
  switch (groove) {
    case 'jazz':
      for (let b = 0; b < Math.max(1, Math.floor(beats)); b++) {
        const degree: BassDegree =
          b === 0 ? 'root' : b === Math.floor(beats) - 1 ? 'chromatic' : b === 1 ? 'third' : 'fifth';
        add(b, degree, 0.9, b === 0 ? 8 : degree === 'third' ? -4 : -2);
        // JZ-2 (Ray Brown Skip-Beat): swung ghost push on 2& leading into Beat 3
        if (pidx === 2 && b === 1 && beats >= 4) {
          add(1.5, 'ghost', 0.26, -16, 0.16);
        }
      }
      break;
    case 'jazz_bossa':
      if (beats >= 4) {
        if (pidx === 1) {
          // JB-1 shares GK-03's swung 1 + 3. Only a distinct third may anticipate beat 3.
          add(0, 'root', 1.85, 6);
          add(1.5, 'third', 0.42, -5, 0.22);
          add(2, 'fifth', 1.85, -2);
          add(3.5, 'approach', 0.44, -7, 0.48);
        } else {
          // JB-0 Brush 2-Feel Trio (Bill Evans / Ahmad Jamal)
          add(0, 'root', 1.85, 5);
          add(2, 'fifth', 1.85, -4);
          add(3, 'approach', 0.85, -8, 0.65);
        }
      } else {
        add(0, 'root', Math.max(0.5, beats - 0.12), 4);
        if (beats >= 3) add(2, 'approach', 0.85, -7, 0.65);
      }
      break;
    case 'boombap':
      if (beats >= 4) {
        if (pidx === 1) {
          // BB-1 Jazz-Hop Pentatonic Walk (Nujabes / Dilla feel)
          add(0, 'root', 1.55, 6);
          add(1.75, 'third', 0.62, -6);
          add(2.5, 'fifth', 0.88, -2);
          add(3.5, 'approach', 0.42, -10, 0.75);
        } else {
          // BB-0 90s Chop
          add(0, 'root', 1.625, 6);
          add(1.75, 'fifth', 0.625, -8, 0.65);
          add(2.5, 'root', 1.125, 2);
          add(3.75, 'approach', 0.25, -12, 0.65);
        }
      } else add(0, 'root', Math.max(0.5, beats - 0.1), 4);
      break;
    case 'lofi_halftime':
      if (beats >= 4) {
        if (pidx === 1) {
          // LF-1 Warm Sub Octave/5th Drop
          add(0, 'root', 2.25, 6);
          add(2.5, 'fifth', 1.125, -5);
          add(3.0, 'octave', 0.44, -4, 0.20);
          add(3.5, 'approach', 0.44, -9, 0.65);
        } else {
          // LF-0 Sub Sustain
          add(0, 'root', 2.375, 6);
          add(2.5, 'root', 1.125, 0);
          add(3.5, 'approach', 0.45, -10, 0.45);
        }
      } else add(0, 'root', Math.max(0.5, beats - 0.08), 4);
      break;
    case 'rnb':
      if (beats >= 4) {
        if (pidx === 1) {
          // RB-1 16th Syncopated Soul Bounce
          add(0, 'root', 1.15, 6);
          add(1.25, 'ghost', 0.22, -18, 0.15);
          add(1.75, 'b7', 0.58, -5);
          add(2.5, 'root', 0.90, 2);
          add(3.5, 'approach', 0.44, -8, 0.75);
        } else if (pidx === 2) {
          // RB-2 Pocket Melodic R&B
          add(0, 'root', 1.38, 6);
          add(1.5, 'fifth', 0.88, -4);
          add(2.5, 'third', 0.88, -3);
          add(3.5, 'approach', 0.44, -7, 0.75);
        } else {
          // RB-0 Neo-Soul Pocket
          add(0, 'root', 1.375, 6);
          add(1.75, 'fifth', 0.55, -8);
          add(2.5, 'root', 1, 2);
          add(3.5, 'approach', 0.45, -8, 0.6);
        }
      } else {
        add(0, 'root', Math.max(0.45, beats - 0.55), 4);
        if (beats >= 2) add(beats - 0.5, 'fifth', 0.45, -6);
      }
      break;
    case 'rnb_halftime':
      if (beats >= 4) {
        if (pidx === 1) {
          // RH-1 Fretless Two-Note Glide
          add(0, 'root', 1.85, 5);
          add(2.0, 'fifth', 0.88, -5);
          add(3.0, 'b7', 0.44, -6, 0.20);
          add(3.5, 'approach', 0.44, -9, 0.65);
        } else {
          // RH-0 Pino Sparse Sustain
          add(0, 'root', 2.375, 4);
          add(2.5, 'fifth', 0.90, -8);
          add(3.5, 'approach', 0.40, -12, 0.5);
        }
      } else {
        add(0, 'root', Math.max(0.5, beats - 0.08), 4);
      }
      break;
    case 'pop':
      if (beats >= 4 && pidx === 1) {
        // PP-1: one octave accent at 2&, with room for the downbeat and beat 3 to ring.
        add(0, 'root', 0.90, 6);
        add(1.0, 'root', 0.90, 2);
        add(1.5, 'octave', 0.44, -4);
        add(2.0, 'fifth', 0.90, 1);
        add(3.0, 'root', 0.90, 2);
        add(3.5, 'approach', 0.44, -4);
      } else if (beats >= 4 && pidx === 2) {
        // PP-2 Melodic Pop Bassline (1 -> 3 -> 5 -> 6/approach)
        add(0, 'root', 0.9, 6);
        add(1.0, 'third', 0.44, -3);
        add(1.5, 'fifth', 0.88, -1);
        add(2.5, 'sixth', 0.88, -2);
        add(3.5, 'approach', 0.44, -4);
      } else if (beats >= 4 && pidx === 3) {
        // PP-3 Syncopated Breathing Pop (open offbeat pocket + octave answer)
        add(0, 'root', 1.38, 6);
        add(1.5, 'fifth', 0.44, -4);
        add(2.0, 'root', 0.44, 2);
        add(2.5, 'octave', 0.88, -2);
        add(3.5, 'approach', 0.44, -4);
      } else {
        // PP-0 Classic Studio Pop Pulse (also fallback for short <4 beat split bars)
        for (let i = 0; i < beats * 2; i++) add(i / 2, 'strong_eighth', 0.4375, 0);
      }
      break;
    case 'pop_16th_ballad':
      if (beats >= 4) {
        if (pidx === 1) {
          // PB-1 1-5-8 Arpeggio Lift
          add(0, 'root', 1.38, 5);
          add(1.5, 'fifth', 0.44, -4);
          add(2.0, 'octave', 1.35, -3);
          add(3.5, 'approach', 0.44, -7);
        } else if (pidx === 2) {
          // PB-2 Warm 1-3-5 Counter-Line
          add(0, 'root', 0.92, 5);
          add(1.0, 'third', 0.92, -4);
          add(2.0, 'fifth', 1.35, -3);
          add(3.5, 'approach', 0.44, -7);
        } else {
          // PB-0 Lyrical Sustain
          add(0, 'root', 2.35, 4);
          add(2.5, 'fifth', 0.90, -6);
          add(3.5, 'approach', 0.43, -10);
        }
      } else add(0, 'root', Math.max(0.5, beats * 0.94), 4);
      break;
    default:
      if (beats >= 4 && pidx === 1) {
        // PS-1 / PC-1 Lyrical 1-5-8 Narrative (quiet bars degrade to pedal in bassPadEngine)
        add(0, 'root', 1.4, 3);
        add(1.5, 'fifth', 0.44, -5);
        add(2.0, 'octave', 0.92, -4);
        add(3.0, 'approach', 0.88, -7);
      } else {
        add(0, 'pedal', Math.max(0.5, beats * 0.96), 0);
      }
  }
  return notes;
}

// Kick-lock grooves use the kit's written bar even when a new chord enters mid-bar.
// All pattern variants stay 100% locked to kickGrid.pulse while varying anchor chord-tone
// degrees and adding pocket ghost / melodic passing notes only in clear open spaces.
export function kickBassPattern(groove: GrooveModeId, variant: DrumKitVariantIndex,
  startBeat: number, simple = false, patternIndex = 0): BassStroke[] {
  const kit = getGrooveDrumKit(groove, variant);
  const pidx = simple ? 0 : patternIndex % GROOVE_BASS_PATTERNS[groove].length;
  const recipe = bassPattern(groove, 4, 0);
  const pickup = recipe[recipe.length - 1];
  const notes: BassStroke[] = [];
  const end = startBeat + 4;
  for (let bar = Math.floor(startBeat / 4); bar * 4 < end; bar++) {
    const { pulse: follow, solo, kicks } = regularKickGrid(kit, bar, simple);
    const anchors = maskToStepBeats(follow);
    const busy = follow | solo | kicks;
    let pickupBeat = pickup.beat;
    while (pickupBeat < 4 && ((follow | solo) & (1 << (pickupBeat * 4)))) {
      pickupBeat += 0.25;
    }
    const pickupStep = Math.round(pickupBeat * 4);
    const stepClear = (s: number) =>
      s > 0 && s < 15 &&
      !(busy & ((1 << s) | (1 << (s - 1)) | (1 << (s + 1)))) &&
      Math.abs(s - pickupStep) >= 2;
    // One optional answer at most. Ballad variants voice the existing pulses only.
    let extra: BassStroke | undefined;
    if (!simple) {
      if ((groove === 'boombap' && pidx === 0) || (groove === 'rnb' && pidx < 2)) {
        const step = groove === 'rnb' ? 5 : 13;
        if (stepClear(step)) extra = { beat: step / 4, degree: 'ghost', gate: 0.20, accent: -16, chance: 0.15 };
      } else if ((groove === 'boombap' && pidx === 1) || (groove === 'rnb' && pidx === 2)) {
        const step = stepClear(10) ? 10 : 12;
        if (stepClear(step)) extra = { beat: step / 4, degree: 'sixth', gate: 0.44, accent: -4, chance: 0.20 };
      } else if (groove === 'lofi_halftime' && pidx === 1 && stepClear(12)) {
        extra = { beat: 3, degree: 'octave', gate: 0.44, accent: -5, chance: 0.20 };
      } else if (groove === 'rnb_halftime' && pidx === 1 && stepClear(12)) {
        extra = { beat: 3, degree: 'b7', gate: 0.44, accent: -6, chance: 0.20 };
      }
    }
    for (let step = 0; step < 16; step++) {
      const local = step / 4;
      const beat = bar * 4 + local;
      if (beat < startBeat || beat >= end) continue;
      const anchor = anchors.indexOf(local);
      if (beat === startBeat || anchor >= 0) {
        // Vary non-entry anchor voicing across the L3 pattern pool while preserving Beat-1 root clarity.
        const answer = anchor === 1 && anchors.length >= 3 && beat !== startBeat;
        const tailAnchor = anchor >= 2 && beat !== startBeat;
        const source = answer ? recipe[1] : recipe[0];
        let degree: BassDegree = answer && groove === 'lofi_halftime' ? 'fifth' : source.degree;
        if (!simple && beat !== startBeat && local > 0) {
          if (groove === 'boombap' && pidx === 1) {
            if (anchor === 1) degree = 'third';
            else if (tailAnchor) degree = 'fifth';
          } else if (groove === 'lofi_halftime' && pidx === 1 && anchor === 1) {
            degree = 'fifth';
          } else if (groove === 'rnb' && pidx === 1 && answer) {
            degree = 'b7';
          } else if (groove === 'rnb' && pidx === 2) {
            if (anchor === 1) degree = 'third';
            else if (tailAnchor) degree = 'fifth';
          } else if (groove === 'pop_16th_ballad' && pidx === 1) {
            if (anchor === 1) degree = 'fifth';
            else if (tailAnchor) degree = 'octave';
          } else if (groove === 'pop_16th_ballad' && pidx === 2) {
            if (anchor === 1) degree = 'third';
            else if (tailAnchor) degree = 'fifth';
          }
        }
        notes.push({ ...source, degree, beat: beat - startBeat, chance: 1,
          accent: beat === startBeat || local === 0 ? recipe[0].accent : answer ? (groove === 'rnb_halftime' ? -8 : -6) : 2 });
      } else if (extra && local === extra.beat) {
        notes.push({ ...extra, beat: beat - startBeat });
      } else if (local === pickupBeat) {
        notes.push({ ...pickup, beat: beat - startBeat });
      }
    }
  }
  // Gate against the next accepted attack in the writer, never a probability candidate.
  return notes;
}

// Sparse/simple bass recipe ("简洁"): keeps Bass active in every band style while calming
// busy 4-feel / 8th-note / syncopated answers into grounded 2-feel & sustained root anchors.
export function bassPatternSimple(groove: GrooveModeId, beats: number): BassStroke[] {
  const notes: BassStroke[] = [];
  function add(beat: number, degree: BassDegree, gate: number, accent: number) {
    notes.push({ beat, degree, gate, accent, chance: 1 });
  }
  const sustain = Math.max(0.5, beats - 0.12);
  switch (groove) {
    case 'jazz':
    case 'jazz_bossa':
      add(0, 'root', beats >= 4 ? 1.85 : sustain, 4);
      if (beats >= 4) add(2, 'fifth', 1.85, -4);
      break;
    case 'boombap':
    case 'rnb':
      add(0, 'root', beats >= 4 ? 2.35 : sustain, 4);
      if (beats >= 4) add(2.5, 'root', 1.35, -2);
      break;
    case 'lofi_halftime':
    case 'rnb_halftime':
    case 'pop_16th_ballad':
      add(0, 'root', sustain, 2);
      break;
    case 'pop':
      add(0, 'root', beats >= 4 ? 1.85 : sustain, 4);
      if (beats >= 4) add(2, 'root', 1.85, -2);
      break;
    default:
      add(0, 'pedal', Math.max(0.5, beats * 0.96), 0);
  }
  return notes;
}

// Kick-locked sparse bass ("简洁"): retains Beat-1 entry root (plus at most one second-half
// kick-locked root on standard Boom Bap / R&B), omitting fifth answers and 16th pickups.
export function kickBassPatternSimple(groove: GrooveModeId, variant: DrumKitVariantIndex,
  startBeat: number): BassStroke[] {
  const full = kickBassPattern(groove, variant, startBeat, true);
  const halftime = groove === 'lofi_halftime' || groove === 'rnb_halftime' || groove === 'pop_16th_ballad';
  const kept: BassStroke[] = [];
  for (const s of full) {
    if (s.degree !== 'root') continue;
    if (kept.length === 0) {
      kept.push({ ...s, chance: 1, accent: 4 });
    } else if (!halftime && kept.length === 1 && s.beat >= 2.0) {
      kept.push({ ...s, chance: 1, accent: -2 });
    }
  }
  if (kept.length === 0 && full.length > 0) {
    kept.push({ ...full[0], degree: 'root', chance: 1, accent: 4 });
  }
  for (let i = 0; i < kept.length; i++) {
    const gap = (kept[i + 1]?.beat ?? 4) - kept[i].beat;
    kept[i].gate = Math.max(0.5, gap - 0.08);
  }
  return kept;
}
