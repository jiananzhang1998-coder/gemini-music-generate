import {
  ChordEvent,
  CompTextureArchetype,
  GrooveAuditionTextureId,
  GrooveContract,
  GrooveModeId,
  GrooveStyleBankId,
  PianoNoteEvent,
  PianoPedalMode,
  RhythmAlignmentRole,
  Sam5504PedalDepth,
  SustainPedalEvent,
} from './types';
import { GROOVE_MODE_META, HarmonyContextFrame } from './corpus100';

/**
 * ============================================================================
 * 15 SIGNATURE PIANO COMP TEXTURES (5 STYLES x 3 ICONIC PATTERNS)
 * Directly aligned with Harmonic Atelier 2.0 GrooveContract & Arrangement Spec:
 * - Native Bass-aware Voicing (`bassActiveInBar` -> Rootless RH F3-Eb5 + Shell LH C3-B3;
 *   Solo -> Full RH + Wide D2-E3 LH with 10th expansion for Piano Song)
 * - Unified Piano LH+RH GrooveContract pocket timing + bounded deterministic Humanize
 * - Expressive 48..96 sectionEnergy dynamics + style-specific strumTicks (0..24t)
 * ============================================================================
 */

export type SignatureTextureId =
  | 'lofi_rhodes_broken'
  | 'lofi_dusty_stabs'
  | 'lofi_drift_arp'
  | 'jazz_charleston'
  | 'jazz_bill_evans'
  | 'jazz_bossa_comp'
  | 'rnb_gospel_swells'
  | 'rnb_neosoul_cluster'
  | 'rnb_ep_pocket'
  | 'pop_driving_8th'
  | 'pop_ballad_arp'
  | 'pop_anthem_lift'
  | 'piano_alberti_cantabile'
  | 'piano_cinematic_fifths'
  | 'piano_intimate_chords';

export interface GroovePianoTextureSpec {
  id: number; // 0..14
  signatureId: SignatureTextureId;
  code: string; // e.g. 'LF-01', 'JZ-01', 'RB-01', 'PP-01', 'PS-01'
  styleBank: GrooveStyleBankId;
  auditionId: GrooveAuditionTextureId;
  name: string;
  shortLabel: string;
  archetype: CompTextureArchetype;
  archetypeLabel: string;
  pedalMode: PianoPedalMode;
  pedalLabel: string;
  strumTicksLabel: string;
  pianistReference: string;
  rhythmSummary: string;
}

export const AUDITION_TEXTURE_ORDER: GrooveAuditionTextureId[] = [
  'groove_pulse',
  'groove_comp',
  'groove_flow',
];

export const AUDITION_TEXTURE_META: Record<
  GrooveAuditionTextureId,
  {
    id: GrooveAuditionTextureId;
    cEnumName: string;
    title: string;
    shortLabel: string;
    description: string;
  }
> = {
  groove_pulse: {
    id: 'groove_pulse',
    cEnumName: 'AUDITION_PULSE',
    title: '招牌织体 1 · 核心骨架',
    shortLabel: '核心骨架',
    description: '风格最具代表性的第一伴奏范式，与鼓组与 Bass 深度咬合。',
  },
  groove_comp: {
    id: 'groove_comp',
    cEnumName: 'AUDITION_COMP',
    title: '招牌织体 2 · 对比律动',
    shortLabel: '对比律动',
    description: '第二套反差强烈的伴奏织体（无根呼吸 / 16分碎粒 / 抒情分解 / 五度脉冲）。',
  },
  groove_flow: {
    id: 'groove_flow',
    cEnumName: 'AUDITION_FLOW',
    title: '招牌织体 3 · 流动留白',
    shortLabel: '流动留白',
    description: '第三套氛围与空间感织体（飘浮琶音 / Bossa 切分 / 慢板长音 / 室内乐柔板）。',
  },
};

const STYLE_PIANO_TEXTURES: Record<GrooveStyleBankId, [GroovePianoTextureSpec, GroovePianoTextureSpec, GroovePianoTextureSpec]> = {
  boombap: [
    {
      id: 0,
      signatureId: 'lofi_rhodes_broken',
      code: 'LF-01',
      styleBank: 'boombap',
      auditionId: 'groove_pulse',
      name: 'Rhodes 温暖分解',
      shortLabel: 'Rhodes 分解',
      archetype: 'half_broken',
      archetypeLabel: '温暖滚奏',
      pedalMode: 'syncopated_chord',
      pedalLabel: 'CC64 半踏板',
      strumTicksLabel: '14t / 8t 滚奏',
      pianistReference: '0 步 LH 延音 + RH 14t 慢滚奏，10 步顶音 2 色彩轻触回声',
      rhythmSummary: '0: LH(11步)+RH(9步) · 10: RH顶2音(-12 vel)',
    },
    {
      id: 1,
      signatureId: 'lofi_dusty_stabs',
      code: 'LF-02',
      styleBank: 'boombap',
      auditionId: 'groove_comp',
      name: 'Dusty 切分点奏',
      shortLabel: 'Dusty 点奏',
      archetype: 'pocket_space',
      archetypeLabel: '短促切分',
      pedalMode: 'dry_unpedaled',
      pedalLabel: '干声无踏板',
      strumTicksLabel: '6t / 0t 点奏',
      pianistReference: 'MPC 采样切分口袋：0 步短点奏、6 步 RH 轻回声、10 步同步底鼓切分',
      rhythmSummary: '0: 全声部(2.5步) · 6: RH回声 · 10: RH切分',
    },
    {
      id: 2,
      signatureId: 'lofi_drift_arp',
      code: 'LF-03',
      styleBank: 'boombap',
      auditionId: 'groove_flow',
      name: '雨夜飘浮琶音',
      shortLabel: '雨夜琶音',
      archetype: 'arpeggio',
      archetypeLabel: '飘浮留白',
      pedalMode: 'syncopated_chord',
      pedalLabel: 'CC64 延留',
      strumTicksLabel: '0t 颗粒琶音',
      pianistReference: 'LH 整和弦温暖铺底，RH 八分循环上行琶音并带 28% 确定性休止留白',
      rhythmSummary: '0: LH长音 · RH 每2步上行琶音 (28% 呼吸休止)',
    },
  ],
  jazz: [
    {
      id: 3,
      signatureId: 'jazz_charleston',
      code: 'JZ-01',
      styleBank: 'jazz',
      auditionId: 'groove_pulse',
      name: 'Charleston 经典切分',
      shortLabel: 'Charleston',
      archetype: 'pocket_space',
      archetypeLabel: '爵士切分',
      pedalMode: 'dry_unpedaled',
      pedalLabel: '干声干脆',
      strumTicksLabel: '8t / 6t / 4t',
      pianistReference: 'Red Garland / Wynton Kelly 招牌切分：0 步附点四分 + 6 步反拍 + 14 步 75% 抢拍推进',
      rhythmSummary: '0: 全声部(3.5步) · 6: RH切分 · 14: 75%抢拍',
    },
    {
      id: 4,
      signatureId: 'jazz_bill_evans',
      code: 'JZ-02',
      styleBank: 'jazz',
      auditionId: 'groove_comp',
      name: 'Bill Evans 无根声部',
      shortLabel: 'Bill Evans',
      archetype: 'block',
      archetypeLabel: '无根呼吸',
      pedalMode: 'syncopated_chord',
      pedalLabel: 'CC64 浅踏板',
      strumTicksLabel: '10t / 8t 温润',
      pianistReference: '纯无根 Rootless 导音呼吸：0 步绵长铺垫，10 步轻柔应答，把低音完全让给 Walking Bass',
      rhythmSummary: '0: 纯RH无根(10步) · 10: 柔和应答(-8 vel)',
    },
    {
      id: 5,
      signatureId: 'jazz_bossa_comp',
      code: 'JZ-03',
      styleBank: 'jazz',
      auditionId: 'groove_flow',
      name: 'Bossa 拉丁切分',
      shortLabel: 'Bossa Clave',
      archetype: 'pocket_space',
      archetypeLabel: '2-3 Clave',
      pedalMode: 'dry_unpedaled',
      pedalLabel: '干声颗粒',
      strumTicksLabel: '4t 紧凑切分',
      pianistReference: 'Jobim 原汁 2-3 Bossa Clave 步点 [0, 3, 6, 10, 12]，每击 1.8 步干脆咬合边击与心跳贝斯',
      rhythmSummary: '严格紧扣 [0, 3, 6, 10, 12] 拉丁切分步点',
    },
  ],
  rnb: [
    {
      id: 6,
      signatureId: 'rnb_gospel_swells',
      code: 'RB-01',
      styleBank: 'rnb',
      auditionId: 'groove_pulse',
      name: 'Gospel 柱式呼吸',
      shortLabel: 'Gospel 呼吸',
      archetype: 'block',
      archetypeLabel: '厚重推动',
      pedalMode: 'snare_lift_pocket',
      pedalLabel: '军鼓抬踏板',
      strumTicksLabel: '12t / 10t / 8t',
      pianistReference: '0 步宽厚柱式 + 6 步 RH 推进 + 12 步第 4 拍强转折，带出浓厚福音张力',
      rhythmSummary: '0: 全声部(6步) · 6: RH推进 · 12: 第4拍强转折',
    },
    {
      id: 7,
      signatureId: 'rnb_neosoul_cluster',
      code: 'RB-02',
      styleBank: 'rnb',
      auditionId: 'groove_comp',
      name: 'Neo-Soul 16分碎粒',
      shortLabel: 'Neo-Soul 碎粒',
      archetype: 'hybrid',
      archetypeLabel: '16分滑音',
      pedalMode: 'snare_lift_pocket',
      pedalLabel: '口袋半踏板',
      strumTicksLabel: '10t + 9→10滑音',
      pianistReference: 'Robert Glasper / D’Angelo 口袋：0 步簇和弦 + 9→10 步次高音 16 分倚音丝滑滑向顶音',
      rhythmSummary: '0: LH长音+RH簇和弦 · 9→10: 16分倚音滑向顶音',
    },
    {
      id: 8,
      signatureId: 'rnb_ep_pocket',
      code: 'RB-03',
      styleBank: 'rnb',
      auditionId: 'groove_flow',
      name: '电钢慢板长音',
      shortLabel: 'EP 慢板',
      archetype: 'half_broken',
      archetypeLabel: '丝绒慢滚',
      pedalMode: 'syncopated_chord',
      pedalLabel: 'CC64 柔延音',
      strumTicksLabel: '16t / 8t 丝滑',
      pianistReference: '0 步 16t 丝滑慢滚奏撑满全和弦，12 步顶音 2 音极轻内声部呼吸回应',
      rhythmSummary: '0: 全声部16t慢滚 · 12: RH顶2音极轻呼吸(-14 vel)',
    },
  ],
  pop: [
    {
      id: 9,
      signatureId: 'pop_driving_8th',
      code: 'PP-01',
      styleBank: 'pop',
      auditionId: 'groove_pulse',
      name: '八分柱式推动',
      shortLabel: '8分推动',
      archetype: 'block',
      archetypeLabel: '直拍驱动',
      pedalMode: 'dry_unpedaled',
      pedalLabel: '干脆直拍',
      strumTicksLabel: '0t 零滚奏刀切',
      pianistReference: '零滚奏精准 8 分驱动：正拍全声部重音(+4 vel)，反拍仅 RH 轻拍(-10 vel)，瞬态极脆',
      rhythmSummary: '每2步一击：正拍全声部(+4) / 反拍仅RH(-10)',
    },
    {
      id: 10,
      signatureId: 'pop_ballad_arp',
      code: 'PP-02',
      styleBank: 'pop',
      auditionId: 'groove_comp',
      name: '抒情流水分解',
      shortLabel: '抒情流水',
      archetype: 'arpeggio',
      archetypeLabel: '流水分解',
      pedalMode: 'syncopated_chord',
      pedalLabel: 'CC64 换和弦踏板',
      strumTicksLabel: '0t 流畅8分',
      pianistReference: 'LH 延音托底，[LH底音 + RH各音] 每 2 步循环流水分解，正反拍自然呼吸起伏',
      rhythmSummary: '0: LH托底 · [LH0, ...RH] 每2步流水循环',
    },
    {
      id: 11,
      signatureId: 'pop_anthem_lift',
      code: 'PP-03',
      styleBank: 'pop',
      auditionId: 'groove_flow',
      name: '大歌切分托举',
      shortLabel: '大歌托举',
      archetype: 'hybrid',
      archetypeLabel: '3-3-2 托举',
      pedalMode: 'syncopated_chord',
      pedalLabel: 'CC64 饱满延音',
      strumTicksLabel: '6t 饱满微滚',
      pianistReference: '经典流行大歌 [0, 6, 12] 切分骨架（半小节 [0, 4]），连贯撑满至下一击前 0.4 步',
      rhythmSummary: '大歌骨架 [0, 6, 12] 饱满连贯托举',
    },
  ],
  pianosong: [
    {
      id: 12,
      signatureId: 'piano_alberti_cantabile',
      code: 'PS-01',
      styleBank: 'pianosong',
      auditionId: 'groove_pulse',
      name: '歌唱性流动分解',
      shortLabel: '歌唱 1-5-10',
      archetype: 'wide_10th',
      archetypeLabel: '宽十度流水',
      pedalMode: 'syncopated_chord',
      pedalLabel: 'CC64 歌唱踏板',
      strumTicksLabel: '18t RH 宽广光晕',
      pianistReference: '独奏钢琴王牌：LH 以 1-5-10-5 每 2 步宽广流动，RH 在 0 步铺开 18t 慢滚光晕',
      rhythmSummary: 'LH: 1-5-10-5 每2步流动 · RH: 0步18t宽滚奏',
    },
    {
      id: 13,
      signatureId: 'piano_cinematic_fifths',
      code: 'PS-02',
      styleBank: 'pianosong',
      auditionId: 'groove_comp',
      name: '影视空灵五度脉冲',
      shortLabel: '影视五度脉冲',
      archetype: 'arpeggio',
      archetypeLabel: '渐强脉冲',
      pedalMode: 'syncopated_chord',
      pedalLabel: 'CC64 剧场共鸣',
      strumTicksLabel: '10t LH / 0t 脉冲',
      pianistReference: '久石让 / Hans Zimmer 质感：LH 长共鸣，RH 底部五度/三度核 8 分脉冲随小节线性渐强 (-12→0)',
      rhythmSummary: '0: LH共鸣 · RH底2音 8分脉冲线性渐强',
    },
    {
      id: 14,
      signatureId: 'piano_intimate_chords',
      code: 'PS-03',
      styleBank: 'pianosong',
      auditionId: 'groove_flow',
      name: '室内乐柔板和声',
      shortLabel: '室内乐柔板',
      archetype: 'half_broken',
      archetypeLabel: '超慢温润滚奏',
      pedalMode: 'syncopated_chord',
      pedalLabel: 'CC64 温暖深踏',
      strumTicksLabel: '24t / 14t 超慢滚',
      pianistReference: '0 步全声部 24t 超慢温润滚奏撑满全和弦，8 步 RH 顶 2 音极轻耳语回应 (-14 vel)',
      rhythmSummary: '0: 全声部24t超慢滚 · 8: RH顶2音耳语回应',
    },
  ],
};

export const SIGNATURE_15_PIANO_TEXTURES: GroovePianoTextureSpec[] = [
  ...STYLE_PIANO_TEXTURES.boombap,
  ...STYLE_PIANO_TEXTURES.jazz,
  ...STYLE_PIANO_TEXTURES.rnb,
  ...STYLE_PIANO_TEXTURES.pop,
  ...STYLE_PIANO_TEXTURES.pianosong,
];

export const GROOVE_PIANO_TEXTURE_BANK: Record<GrooveModeId, GroovePianoTextureSpec[]> = {
  boombap: STYLE_PIANO_TEXTURES.boombap,
  lofi_halftime: STYLE_PIANO_TEXTURES.boombap,
  jazz: STYLE_PIANO_TEXTURES.jazz,
  jazz_bossa: STYLE_PIANO_TEXTURES.jazz,
  rnb: STYLE_PIANO_TEXTURES.rnb,
  rnb_halftime: STYLE_PIANO_TEXTURES.rnb,
  pop: STYLE_PIANO_TEXTURES.pop,
  pop_16th_ballad: STYLE_PIANO_TEXTURES.pop,
  pianosong: STYLE_PIANO_TEXTURES.pianosong,
  pianosong_cinematic: STYLE_PIANO_TEXTURES.pianosong,
};

/** Default best-matched signature texture when switching into each of the 10 sub-grooves */
export const DEFAULT_AUDITION_BY_GROOVE: Record<GrooveModeId, GrooveAuditionTextureId> = {
  boombap: 'groove_pulse',            // lofi_rhodes_broken
  lofi_halftime: 'groove_flow',       // lofi_drift_arp
  jazz: 'groove_pulse',               // jazz_charleston
  jazz_bossa: 'groove_flow',          // jazz_bossa_comp
  rnb: 'groove_comp',                 // rnb_neosoul_cluster
  rnb_halftime: 'groove_flow',        // rnb_ep_pocket
  pop: 'groove_pulse',                // pop_driving_8th
  pop_16th_ballad: 'groove_comp',     // pop_ballad_arp
  pianosong: 'groove_pulse',          // piano_alberti_cantabile
  pianosong_cinematic: 'groove_comp', // piano_cinematic_fifths
};

export function getGroovePianoTexture(
  groove: GrooveModeId,
  auditionTexture: GrooveAuditionTextureId
): GroovePianoTextureSpec {
  const list = GROOVE_PIANO_TEXTURE_BANK[groove] ?? STYLE_PIANO_TEXTURES.boombap;
  return list.find((pt) => pt.auditionId === auditionTexture) ?? list[0];
}

// ============================================================================
// DETERMINISTIC SUB-SEED RNG & NATIVE BASS-AWARE VOICE-LED COMP VOICING
// ============================================================================

function createPianoRng(seed: number): () => number {
  let state = (seed >>> 0) || 0x5049414e;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normPc(n: number): number {
  return ((n % 12) + 12) % 12;
}

function toPitchInRange(pc: number, minMidi: number, maxMidi: number, targetMidi?: number): number {
  const p = normPc(pc);
  let best = -1;
  let bestDist = 999;
  const center = targetMidi ?? (minMidi + maxMidi) / 2;
  for (let m = minMidi; m <= maxMidi; m++) {
    if (normPc(m) !== p) continue;
    const d = Math.abs(m - center);
    if (d < bestDist) {
      bestDist = d;
      best = m;
    }
  }
  if (best >= 0) return best;
  // Widen search by ±12 semitones while STRICTLY preserving pitch class `p`!
  for (let m = Math.max(24, minMidi - 12); m <= Math.min(96, maxMidi + 12); m++) {
    if (normPc(m) !== p) continue;
    const d = Math.abs(m - center);
    if (d < bestDist) {
      bestDist = d;
      best = m;
    }
  }
  return best >= 0 ? best : 60 + p;
}

export interface VoiceLedCompVoicing {
  lh: number[];      // Band mode: C3-B3 (48..59) Root+7th shell | Solo mode: D2-E3 (38..52) Root+5th (+10th for Piano Song)
  rh: number[];      // F3-Eb5 (53..75), Rootless 3-5-7-9 when bassActiveInBar && tones>=4, voice-led around Eb4 (63)
  lhAlberti: number[]; // [1, 5, 10, 5] wide pattern for Piano Song cantabile
  newRhCenter: number;
  isRootless: boolean;
}

/**
 * Native Bass-Aware Voice-Leading Engine (Reference Spec §5.1):
 * - Band Mode (`bassActiveInBar === true`):
 *   - RH strips root when chord has >= 4 tones (Rootless 3-5-7-9/13), voice-led inside F3–Eb5 (53..75) around `prevRhCenter` (init Eb4=63).
 *   - LH lifts cleanly to C3–B3 (48..59) Root + 7th (or 3rd/6th) 2-note Shell so it NEVER crowds Bass (A1–B2, 33..47).
 * - Solo Mode (`bassActiveInBar === false`):
 *   - RH retains full 4-note voicing inside F3–Eb5 (53..75) around `prevRhCenter`.
 *   - LH drops warmly into D2–E3 (38..52) Root + 5th, plus lush wide 10th (`Root + 12 + 3rd`) for Piano Song.
 */
export function buildVoiceLedCompVoicing(params: {
  chord: ChordEvent;
  groove: GrooveModeId;
  bassActiveInBar: boolean;
  prevRhCenter: number;
}): VoiceLedCompVoicing {
  const { chord, groove, bassActiveInBar, prevRhCenter } = params;
  const intervals = chord.intervals.length > 0 ? chord.intervals : [0, 4, 7];
  const rootPc = normPc(chord.rootPc);
  const bassPc = normPc(chord.bassPc);
  const isSlash = bassPc !== rootPc;

  // Identify canonical chord degrees strictly inside chord.intervals
  const thirdIv = intervals.includes(4)
    ? 4
    : intervals.includes(3)
      ? 3
      : intervals.includes(5)
        ? 5
        : intervals.includes(2)
          ? 2
          : null;
  const fifthIv = intervals.includes(6)
    ? 6
    : intervals.includes(8)
      ? 8
      : intervals.includes(7)
        ? 7
        : null;
  const seventhIv = intervals.includes(11)
    ? 11
    : intervals.includes(10)
      ? 10
      : intervals.includes(9)
        ? 9
        : null;
  const extIvs = intervals.filter(
    (iv) => iv > 11 || (iv === 2 && thirdIv !== 2) || (iv === 9 && seventhIv !== 9)
  );

  // 1. Choose RH pitch classes (Rootless 3-7-9-5 when Bass active and >=4 tones!)
  const useRootless = bassActiveInBar && intervals.length >= 4;
  const rhDesiredIvs: number[] = [];
  if (useRootless) {
    if (thirdIv !== null) rhDesiredIvs.push(thirdIv);
    if (seventhIv !== null) rhDesiredIvs.push(seventhIv);
    for (const ext of extIvs) {
      if (rhDesiredIvs.length < 4 && !rhDesiredIvs.includes(ext)) rhDesiredIvs.push(ext);
    }
    if (fifthIv !== null && rhDesiredIvs.length < 4 && !rhDesiredIvs.includes(fifthIv)) {
      rhDesiredIvs.push(fifthIv);
    }
    // Backfill if still < 3 notes
    for (const iv of intervals) {
      if (rhDesiredIvs.length >= 3) break;
      if (iv !== 0 && !rhDesiredIvs.includes(iv)) rhDesiredIvs.push(iv);
    }
  } else {
    rhDesiredIvs.push(0);
    if (thirdIv !== null) rhDesiredIvs.push(thirdIv);
    if (seventhIv !== null) rhDesiredIvs.push(seventhIv);
    if (extIvs.length > 0 && rhDesiredIvs.length < 4) rhDesiredIvs.push(extIvs[0]);
    if (fifthIv !== null && rhDesiredIvs.length < 4 && !rhDesiredIvs.includes(fifthIv)) {
      rhDesiredIvs.push(fifthIv);
    }
    for (const iv of intervals) {
      if (rhDesiredIvs.length >= 4) break;
      if (!rhDesiredIvs.includes(iv)) rhDesiredIvs.push(iv);
    }
  }

  const rhPcs = Array.from(new Set(rhDesiredIvs.map((iv) => normPc(rootPc + iv))));

  // Voice-lead each RH pitch class into F3–Eb5 (53..75) closest to prevRhCenter (default Eb4=63)
  const rhMidis: number[] = [];
  for (const pc of rhPcs) {
    const candidates: number[] = [];
    for (const oct of [48, 60, 72]) {
      const m = oct + pc;
      if (m >= 53 && m <= 75) candidates.push(m);
    }
    if (candidates.length === 0) {
      candidates.push(toPitchInRange(pc, 53, 75, prevRhCenter));
    }
    candidates.sort((a, b) => Math.abs(a - prevRhCenter) - Math.abs(b - prevRhCenter));
    const picked = candidates.find((c) => !rhMidis.includes(c)) ?? candidates[0];
    if (!rhMidis.includes(picked)) rhMidis.push(picked);
  }
  rhMidis.sort((a, b) => a - b);

  // Prevent ugly minor-2nd crush inside RH when avoidable by gently opening top voice within <= 75
  for (let i = 0; i < rhMidis.length - 1; i++) {
    if (rhMidis[i + 1] - rhMidis[i] === 1 && rhMidis[i] + 12 <= 75 && !rhMidis.includes(rhMidis[i] + 12)) {
      rhMidis[i] += 12;
      rhMidis.sort((a, b) => a - b);
      break;
    }
  }

  const newRhCenter =
    rhMidis.length > 0
      ? rhMidis.reduce((sum, m) => sum + m, 0) / rhMidis.length
      : prevRhCenter;

  // 2. Build Bass-Aware LH Voicing
  const isPianoSong = groove === 'pianosong' || groove === 'pianosong_cinematic';
  const lhMidis: number[] = [];
  let lhAlberti: number[] = [];

  if (bassActiveInBar) {
    // Band Mode: C3–B3 (48..59) clean Root + 7th (or 3rd/5th) Shell — ZERO Bass mud & 100% exact chord pitch classes!
    const lhBase = toPitchInRange(isSlash ? bassPc : rootPc, 48, 56, 51);
    const guideIv = seventhIv ?? thirdIv ?? fifthIv ?? 7;
    const guidePc = normPc(rootPc + guideIv);
    const lhTop = toPitchInRange(guidePc, lhBase + 3, lhBase + 11, lhBase + 7);
    lhMidis.push(lhBase);
    if (lhTop !== lhBase && lhTop <= 64) {
      lhMidis.push(lhTop);
    }
    lhMidis.sort((a, b) => a - b);

    // Band-mode Alberti stays safely above Bass (>= 48) using strictly chord tones
    const fifthSafe =
      fifthIv !== null
        ? toPitchInRange(normPc(rootPc + fifthIv), lhBase + 3, lhBase + 11, lhBase + 7)
        : lhMidis[lhMidis.length - 1];
    const upperSafe = lhBase + 12 <= 67 ? lhBase + 12 : lhTop;
    lhAlberti = [lhBase, fifthSafe, upperSafe, fifthSafe];
  } else {
    // Solo Mode: D2–E3 (38..52) warm Root + 5th, plus Wide 10th for Piano Song!
    const lhRoot = toPitchInRange(isSlash ? bassPc : rootPc, 38, 49, 43);
    const fifthPc = fifthIv !== null ? normPc(rootPc + fifthIv) : null;
    const lhFifth =
      fifthPc !== null ? toPitchInRange(fifthPc, lhRoot + 5, lhRoot + 9, lhRoot + 7) : lhRoot;
    lhMidis.push(lhRoot);
    if (lhFifth > lhRoot && lhFifth <= 58) {
      lhMidis.push(lhFifth);
    }

    const thirdPc = thirdIv !== null ? normPc(rootPc + thirdIv) : null;
    const safeTenth =
      thirdPc !== null
        ? toPitchInRange(thirdPc, lhRoot + 12, Math.min(64, lhRoot + 17), lhRoot + 16)
        : lhRoot + 12;

    if (isPianoSong && safeTenth > lhMidis[lhMidis.length - 1] && safeTenth <= 64) {
      lhMidis.push(safeTenth);
    }

    const albertiMid = lhFifth > lhRoot ? lhFifth : safeTenth;
    lhAlberti = [lhRoot, albertiMid, safeTenth, albertiMid];
  }

  return {
    lh: lhMidis,
    rh: rhMidis,
    lhAlberti,
    newRhCenter,
    isRootless: useRootless,
  };
}

// ============================================================================
// SIGNATURE 15-TEXTURE RENDERER (UNIFIED GROOVE TIMING + HUMANIZE + STRUM)
// ============================================================================

export type PianoWarpFn = (
  straightBeat: number,
  role: RhythmAlignmentRole,
  contract: GrooveContract,
  applyLayback?: boolean,
  tempoBpm?: number
) => number;

export function renderSignaturePianoComp(params: {
  chords: ChordEvent[];
  groove: GrooveModeId;
  auditionTexture: GrooveAuditionTextureId;
  contract: GrooveContract;
  warpBeat: PianoWarpFn;
  bassActiveBars: Set<number>;
  fillBarsSet: Set<number>;
  drumsEnabled: boolean;
  tempoBpm: number;
  barEnergies: number[];
  seed: number;
}): {
  notes: PianoNoteEvent[];
  averageVoiceLeadMovement: number;
} {
  const {
    chords,
    groove,
    auditionTexture,
    contract,
    warpBeat,
    bassActiveBars,
    fillBarsSet,
    drumsEnabled,
    tempoBpm,
    barEnergies,
    seed,
  } = params;

  const spec = getGroovePianoTexture(groove, auditionTexture);
  const sig = spec.signatureId;
  const rng = createPianoRng((seed >>> 0) ^ 0x5049414e);
  const notes: PianoNoteEvent[] = [];

  const humanizeMax = contract.humanizeMaxBeats ?? 0.0125;
  const fillCutBeat = contract.fillStartBeat ?? 2.5;
  let prevRhCenter = 63; // Eb4 reference gravity
  let prevRhNotes: number[] = [];
  let totalVoiceMove = 0;
  let voiceMoveCount = 0;
  let noteCounter = 0;

  chords.forEach((chord) => {
    const barIdx = Math.max(0, chord.bar - 1);
    const sectionEnergy = barEnergies[barIdx] ?? 0.78;
    const bassActiveInBar = bassActiveBars.has(chord.bar);
    const isFillBar = drumsEnabled && fillBarsSet.has(chord.bar);
    const clearOnFill = isFillBar && contract.compFillAction === 'clear_beat4';

    const voicing = buildVoiceLedCompVoicing({
      chord,
      groove,
      bassActiveInBar,
      prevRhCenter,
    });

    if (prevRhNotes.length > 0 && voicing.rh.length > 0) {
      const len = Math.min(prevRhNotes.length, voicing.rh.length);
      let move = 0;
      for (let k = 0; k < len; k++) {
        move += Math.abs(voicing.rh[k] - prevRhNotes[k]);
      }
      totalVoiceMove += move / len;
      voiceMoveCount++;
    }
    prevRhCenter = voicing.newRhCenter;
    prevRhNotes = voicing.rh;

    const totalSteps = Math.max(2, Math.round(chord.durationBeats * 4));
    const chordEnd = chord.beatStart + chord.durationBeats;
    const velBase = Math.max(48, Math.min(96, Math.round(62 + sectionEnergy * 24)));

    // Push a single voicing/cluster with style-authentic strumTicks, top-voice +3 vel, & bounded humanize
    const pushVoicing = (
      midis: number[],
      hand: 'LH' | 'RH',
      stepOffset: number,
      durSteps: number,
      baseVel: number,
      strumTicks = 0
    ) => {
      if (midis.length === 0 || stepOffset >= totalSteps - 0.1) return;
      const relBeat = stepOffset * 0.25;
      const beatInBar = (chord.beatStart + relBeat) % 4;
      if (clearOnFill && hand === 'RH' && beatInBar >= fillCutBeat - 0.01) return;

      const straightAbs = chord.beatStart + relBeat;
      const warpedAbs = warpBeat(straightAbs, hand, contract, true, tempoBpm);
      const humOffset = humanizeMax > 0 ? (rng() * 2 - 1) * humanizeMax : 0;
      const strumBeats = strumTicks / 480;
      const rawDurBeats = durSteps * 0.25;

      const sorted = Array.from(new Set(midis)).sort((a, b) => a - b);
      sorted.forEach((midi, idx) => {
        const isTop = idx === sorted.length - 1 && sorted.length >= 2 && hand === 'RH';
        const startBeat = Math.max(
          0,
          Math.round((warpedAbs + humOffset + idx * strumBeats) * 10000) / 10000
        );
        if (startBeat >= chordEnd - 0.04) return;
        const maxDur = Math.max(0.1, chordEnd - startBeat - 0.02);
        const durBeats = Math.max(
          0.1,
          Math.min(maxDur, Math.round((rawDurBeats - idx * strumBeats * 0.65) * 10000) / 10000)
        );
        const velJitter = Math.round((rng() * 2 - 1) * 4);
        const vel = Math.max(
          38,
          Math.min(100, Math.round(baseVel + (isTop ? 3 : 0) + velJitter))
        );
        notes.push({
          id: `${chord.id}-p-${noteCounter++}`,
          chordId: chord.id,
          midi,
          hand,
          startBeat,
          durationBeats: durBeats,
          velocity: vel,
        });
      });
    };

    const pushFull = (stepOffset: number, durSteps: number, baseVel: number, strumTicks = 0) => {
      pushVoicing(voicing.lh, 'LH', stepOffset, durSteps, baseVel - 5, Math.min(6, strumTicks));
      pushVoicing(voicing.rh, 'RH', stepOffset, durSteps, baseVel, strumTicks);
    };

    const rhTop2 = voicing.rh.slice(-2);
    const rhBot2 = voicing.rh.slice(0, 2);

    // ======================================================================
    // 15 SIGNATURE TEXTURES (EXACT SPEC §5.2 RHYTHMS & STRUMS)
    // ======================================================================
    switch (sig) {
      // --- ① Lo-Fi (3) ---
      case 'lofi_rhodes_broken': {
        pushVoicing(voicing.lh, 'LH', 0, Math.min(11, totalSteps - 0.4), velBase - 6, 4);
        pushVoicing(voicing.rh, 'RH', 0, Math.min(9, totalSteps - 0.4), velBase, 14);
        if (totalSteps >= 12) {
          pushVoicing(rhTop2, 'RH', 10, Math.min(4.5, totalSteps - 10.3), velBase - 12, 8);
        }
        break;
      }

      case 'lofi_dusty_stabs': {
        pushFull(0, Math.min(2.5, totalSteps - 0.4), velBase + 2, 6);
        if (totalSteps >= 8) {
          pushVoicing(voicing.rh, 'RH', 6, Math.min(1.8, totalSteps - 6.3), velBase - 10, 0);
        }
        if (totalSteps >= 12) {
          pushVoicing(voicing.rh, 'RH', 10, Math.min(3.0, totalSteps - 10.3), velBase - 2, 6);
        }
        break;
      }

      case 'lofi_drift_arp': {
        pushVoicing(voicing.lh, 'LH', 0, totalSteps - 0.5, velBase - 8, 4);
        const arpPool = voicing.rh.length > 0 ? voicing.rh : voicing.lh;
        let stepIdx = 0;
        for (let s = 0; s < totalSteps; s += 2) {
          // 28% probabilistic rest for rainy-night breathing (always play step 0)
          if (s > 0 && rng() < 0.28) {
            stepIdx++;
            continue;
          }
          const pitch = arpPool[stepIdx % arpPool.length];
          pushVoicing([pitch], 'RH', s, Math.min(3.2, totalSteps - s - 0.3), velBase - 6, 0);
          stepIdx++;
        }
        break;
      }

      // --- ② Jazz (3) ---
      case 'jazz_charleston': {
        pushFull(0, Math.min(3.5, totalSteps - 0.4), velBase, 8);
        if (totalSteps >= 8) {
          pushVoicing(voicing.rh, 'RH', 6, Math.min(2.5, totalSteps - 6.3), velBase - 4, 6);
        }
        if (totalSteps >= 16 && rng() < 0.75) {
          pushVoicing(voicing.rh, 'RH', 14, 1.8, velBase - 6, 4);
        }
        break;
      }

      case 'jazz_bill_evans': {
        // Pure RH rootless breathing when Bass plays; gentle LH foundation when Solo
        if (!bassActiveInBar) {
          pushVoicing(voicing.lh, 'LH', 0, Math.min(10, totalSteps - 0.4), velBase - 10, 6);
        }
        pushVoicing(voicing.rh, 'RH', 0, Math.min(10, totalSteps - 0.4), velBase - 4, 10);
        if (totalSteps >= 12) {
          pushVoicing(voicing.rh, 'RH', 10, Math.min(5.2, totalSteps - 10.3), velBase - 8, 8);
        }
        break;
      }

      case 'jazz_bossa_comp': {
        const claveSteps = [0, 3, 6, 10, 12].filter((s) => s < totalSteps);
        claveSteps.forEach((s, idx) => {
          const hitDur = Math.min(1.8, totalSteps - s - 0.25);
          if (idx === 0) {
            pushFull(s, hitDur, velBase, 4);
          } else {
            pushVoicing(voicing.rh, 'RH', s, hitDur, velBase - (s >= 10 ? 6 : 4), 4);
          }
        });
        break;
      }

      // --- ③ R&B / Neo-Soul (3) ---
      case 'rnb_gospel_swells': {
        pushFull(0, Math.min(6.0, totalSteps - 0.4), velBase + 4, 12);
        if (totalSteps >= 8) {
          pushVoicing(voicing.rh, 'RH', 6, Math.min(4.0, totalSteps - 6.3), velBase - 2, 10);
        }
        if (totalSteps >= 14) {
          pushFull(12, Math.min(3.2, totalSteps - 12.3), velBase + 2, 8);
        }
        break;
      }

      case 'rnb_neosoul_cluster': {
        pushVoicing(voicing.lh, 'LH', 0, Math.min(10, totalSteps - 0.4), velBase - 6, 4);
        pushVoicing(voicing.rh, 'RH', 0, Math.min(5.5, totalSteps - 0.4), velBase, 10);
        if (totalSteps >= 12 && voicing.rh.length >= 2) {
          const secondTop = voicing.rh[voicing.rh.length - 2];
          const topNote = voicing.rh[voicing.rh.length - 1];
          // 9 -> 10 16th-note grace anticipation sliding into top voice!
          pushVoicing([secondTop], 'RH', 9, 1.35, velBase - 14, 0);
          pushVoicing([topNote, ...(voicing.rh.length >= 3 ? [voicing.rh[voicing.rh.length - 3]] : [])], 'RH', 10, Math.min(4.5, totalSteps - 10.3), velBase - 4, 6);
        }
        break;
      }

      case 'rnb_ep_pocket': {
        pushFull(0, totalSteps - 0.45, velBase - 2, 16);
        if (totalSteps >= 14) {
          pushVoicing(rhTop2, 'RH', 12, Math.min(3.4, totalSteps - 12.3), velBase - 14, 8);
        }
        break;
      }

      // --- ④ Pop (3) ---
      case 'pop_driving_8th': {
        for (let s = 0; s < totalSteps; s += 2) {
          const isQuarterDownbeat = s % 4 === 0;
          const durS = Math.min(1.75, totalSteps - s - 0.2);
          if (isQuarterDownbeat) {
            pushFull(s, durS, velBase + 4, 0);
          } else {
            pushVoicing(voicing.rh, 'RH', s, durS, velBase - 10, 0);
          }
        }
        break;
      }

      case 'pop_ballad_arp': {
        pushVoicing(voicing.lh, 'LH', 0, totalSteps - 0.45, velBase - 6, 4);
        const seq = [voicing.lh[0] ?? 48, ...voicing.rh];
        let k = 0;
        for (let s = 0; s < totalSteps; s += 2) {
          const pitch = seq[k % seq.length];
          const isDownbeat = s % 4 === 0;
          pushVoicing(
            [pitch],
            k % seq.length === 0 ? 'LH' : 'RH',
            s,
            Math.min(3.6, totalSteps - s - 0.3),
            velBase + (isDownbeat ? 6 : -6),
            0
          );
          k++;
        }
        break;
      }

      case 'pop_anthem_lift': {
        const hitSteps = totalSteps >= 12 ? [0, 6, 12] : totalSteps >= 6 ? [0, 4] : [0];
        hitSteps.forEach((s, idx) => {
          const nextS = idx < hitSteps.length - 1 ? hitSteps[idx + 1] : totalSteps;
          const durS = Math.max(1.2, nextS - s - 0.4);
          if (idx === 1 && hitSteps.length === 3) {
            pushVoicing(voicing.rh, 'RH', s, durS, velBase, 6);
          } else {
            pushFull(s, durS, velBase + 2, 6);
          }
        });
        break;
      }

      // --- ⑤ Piano Song (3) ---
      case 'piano_alberti_cantabile': {
        // LH 1-5-10-5 flowing 8th accompaniment + RH wide slow 18t halo roll
        const pat = voicing.lhAlberti;
        let idx = 0;
        for (let s = 0; s < totalSteps; s += 2) {
          const pitch = pat[idx % pat.length];
          const isDown = s === 0;
          pushVoicing(
            [pitch],
            'LH',
            s,
            Math.min(3.8, totalSteps - s - 0.25),
            velBase + (isDown ? 8 : -6),
            0
          );
          idx++;
        }
        pushVoicing(voicing.rh, 'RH', 0, totalSteps - 0.45, velBase, 18);
        if (totalSteps >= 12) {
          pushVoicing(rhTop2, 'RH', 8, Math.min(6.5, totalSteps - 8.3), velBase - 12, 12);
        }
        break;
      }

      case 'piano_cinematic_fifths': {
        pushVoicing(voicing.lh, 'LH', 0, totalSteps - 0.45, velBase - 4, 10);
        const pulseCount = Math.max(1, Math.floor(totalSteps / 2));
        for (let i = 0; i < pulseCount; i++) {
          const s = i * 2;
          const progress = pulseCount > 1 ? i / (pulseCount - 1) : 1;
          // Linear crescendo across bar (-12 -> 0 vel)
          const dynOffset = Math.round(-12 + progress * 12);
          pushVoicing(rhBot2, 'RH', s, Math.min(1.8, totalSteps - s - 0.2), velBase + dynOffset, 0);
        }
        break;
      }

      case 'piano_intimate_chords': {
        pushFull(0, totalSteps - 0.45, velBase - 4, 24);
        if (totalSteps >= 12) {
          pushVoicing(rhTop2, 'RH', 8, Math.min(6.5, totalSteps - 8.3), velBase - 14, 14);
        }
        break;
      }
    }
  });

  notes.sort((a, b) => a.startBeat - b.startBeat || a.midi - b.midi);

  return {
    notes,
    averageVoiceLeadMovement:
      voiceMoveCount > 0 ? Math.round((totalVoiceMove / voiceMoveCount) * 100) / 100 : 0,
  };
}

/**
 * Generates clean Sustain Pedal (CC64) envelopes strictly matched to each signature texture:
 * - `dry_unpedaled`: 0 sustain pedals (crisp Jazz Charleston / Bossa / Pop Driving 8th / Dusty Stabs)
 * - `snare_lift_pocket`: lifts cleanly before Beat 2 & Beat 4 Snare pockets
 * - `syncopated_chord`: clean re-pedaling on every chord change (64 half / 108 deep for Piano Song)
 */
export function generatePedalsForTexture(
  chords: ChordEvent[],
  groove: GrooveModeId,
  auditionTexture: GrooveAuditionTextureId,
  contract: GrooveContract,
  fillBarsSet: Set<number>
): SustainPedalEvent[] {
  const spec = getGroovePianoTexture(groove, auditionTexture);
  if (spec.pedalMode === 'dry_unpedaled') return [];

  const pedals: SustainPedalEvent[] = [];
  const depth: Sam5504PedalDepth =
    groove === 'pianosong' || groove === 'pianosong_cinematic' ? 108 : 64;

  for (const chord of chords) {
    const start = chord.beatStart;
    const dur = chord.durationBeats;
    const isFill = fillBarsSet.has(chord.bar);
    const fillClear = isFill && contract.compFillAction === 'clear_beat4';
    const effectiveEnd = fillClear
      ? Math.min(start + dur - 0.12, Math.floor(start / 4) * 4 + (contract.fillStartBeat ?? 2.5) - 0.08)
      : start + dur - 0.12;

    if (effectiveEnd <= start + 0.25) continue;

    if (spec.pedalMode === 'snare_lift_pocket' && dur >= 3.5) {
      // Lift cleanly around Beat 2 and Beat 4 backbeats
      const seg1End = Math.min(effectiveEnd, start + 1.85);
      if (seg1End > start + 0.25) {
        pedals.push({ startBeat: start + 0.04, endBeat: seg1End, chordId: chord.id, depth });
      }
      if (effectiveEnd > start + 2.35) {
        pedals.push({ startBeat: start + 2.04, endBeat: effectiveEnd, chordId: chord.id, depth });
      }
    } else {
      pedals.push({
        startBeat: start + 0.04,
        endBeat: effectiveEnd,
        chordId: chord.id,
        depth,
      });
    }
  }

  return pedals;
}

/**
 * Compatibility wrapper for single-frame callers if needed.
 */
export function renderAuditionPianoNotes(
  auditionTexture: GrooveAuditionTextureId,
  frame: HarmonyContextFrame,
  contract: GrooveContract,
  warpFn: PianoWarpFn,
  groove: GrooveModeId = 'boombap',
  _drumKitVariant = 0,
  tempoBpm = GROOVE_MODE_META[groove].defaultBpm
): PianoNoteEvent[] {
  const intervals = frame.chordTonePcs.map((pc) => normPc(pc - frame.rootPc));
  if (!intervals.includes(0)) intervals.unshift(0);
  const syntheticChord: ChordEvent = {
    id: frame.chordId,
    cycleIndex: 0,
    cycleLabel: '',
    bar: frame.bar,
    beatStart: frame.beatStart,
    durationBeats: frame.durationBeats,
    symbol: '',
    roman: '',
    functionLabel: '',
    category: 'diatonic',
    rootPc: frame.rootPc,
    bassPc: frame.bassPc,
    intervals,
    lhNotes: [frame.bassMidi],
    rhNotes: frame.rhContractMidis,
  };
  return renderSignaturePianoComp({
    chords: [syntheticChord],
    groove,
    auditionTexture,
    contract,
    warpBeat: warpFn,
    bassActiveBars: new Set<number>(groove === 'pianosong' ? [] : [frame.bar]),
    fillBarsSet: new Set<number>(frame.endsOnDrumFillBar ? [frame.bar] : []),
    drumsEnabled: true,
    tempoBpm,
    barEnergies: [0.8],
    seed: 202604 + frame.bar,
  }).notes;
}
