// Shared score instructions. The C17 exporter encodes these same rows in flash.
import type {
  BarDirective, BarParts, BassTrackMode, ChordQualityId, CompTier, DrumMode, DynamicArc, GrooveModeId,
  GrooveStyleBankId, IntroMode, OutroMode, ResolvedSongFormId, TemplatePartRole
} from './types';

export const FORM_IDS = ['standard', 'compact', 'rondo', 'cycle_arc', 'abcb', 'jazz_blues'] as const;
export const SONG_FORM_SKELETONS = {
  standard: ['A1', 'B1', 'A2', 'C', 'B2'],
  compact: ['A1', 'C', 'B'],
  rondo: ['A1', 'B1', 'C', 'A2'],
  cycle_arc: ['A1', 'A2', 'C', 'A3'],
  abcb: ['A1', 'B1', 'C', 'B2'],
  jazz_blues: ['A1', 'B12', 'C', 'A2'],
} as const satisfies Record<ResolvedSongFormId, readonly string[]>;

// The arranger declares a slot before harmony chooses a score. Only the
// eight-bar slots can repeat a four-bar source. A blues chorus runs once.
export const BODY_SOURCE_BARS = { 8: [4, 8], 12: [12] } as const;
const BODY_VARIANTS: Partial<Record<string, { director: string; bars: keyof typeof BODY_SOURCE_BARS }>> = {
  B12: { director: 'B1', bars: 12 },
};
export function bodySectionLength(profile: string) {
  return BODY_VARIANTS[profile]?.bars ?? 8;
}
export function bodySectionLabel(profile: string) {
  return profile === 'B' ? 'B1' : BODY_VARIANTS[profile]?.director ?? profile;
}
export function roleSectionLength(form: ResolvedSongFormId, role: TemplatePartRole) {
  const profile = SONG_FORM_SKELETONS[form].find(part => part.startsWith(role));
  return profile ? bodySectionLength(profile) : 0;
}

export interface StyleFormOption {
  id: ResolvedSongFormId;
  shortLabel: string;
  label: string;
  summary: string;
}

const formSequence = (id: ResolvedSongFormId) =>
  SONG_FORM_SKELETONS[id].map(bodySectionLabel).join(' → ');

export const STYLE_FORM_OPTIONS: Record<GrooveStyleBankId, readonly StyleFormOption[]> = {
  boombap: [
    { id: 'cycle_arc', shortLabel: 'Beat 循环', label: 'Beat 循环 · ' + formSequence('cycle_arc'), summary: '主 Beat 直接落拍推进，C 段抽鼓 Drop 呼吸后重击回归' },
    { id: 'compact', shortLabel: '紧凑转场', label: '紧凑转场 · ' + formSequence('compact'), summary: '短平快主 Beat → Drop 呼吸 → B 段变奏收束' },
  ],
  jazz: [
    { id: 'rondo', shortLabel: '回旋四段 (ABCA)', label: '回旋四段 (ABCA) · ' + formSequence('rondo'), summary: 'Head 完整摇摆进场 → B 段对比 → C 桥段呼吸 → 主题稳健回归' },
    { id: 'cycle_arc', shortLabel: '标准曲 (AABA)', label: '标准曲 (AABA) · ' + formSequence('cycle_arc'), summary: '经典 32 小节爵士标准曲：两遍主题 → Bridge 桥段 → 主题再现' },
    { id: 'jazz_blues', shortLabel: '12 小节蓝调', label: '12 小节蓝调 · ' + formSequence('jazz_blues'), summary: '8 小节主题 → 12 小节大调或小调蓝调 → 8 小节桥段 → 8 小节主题再现' },
  ],
  rnb: [
    { id: 'standard', shortLabel: '慢热主副歌', label: '慢热主副歌 · ' + formSequence('standard'), summary: '贴地 Pocket 渐入 → 副歌加厚 → Neo-Soul 留白桥 → 终段副歌' },
    { id: 'abcb', shortLabel: '现代四段式', label: '现代四段式 · ' + formSequence('abcb'), summary: '省去二段主歌：主歌 → 副歌 → Breakdown 桥段 → 终段副歌' },
    { id: 'compact', shortLabel: '精炼三段', label: '精炼三段 · ' + formSequence('compact'), summary: '紧凑铺垫 → 灵魂桥段呼吸 → 副歌饱满收束' },
  ],
  pop: [
    { id: 'standard', shortLabel: '标准主副歌', label: '标准主副歌 · ' + formSequence('standard'), summary: '经典流行起承转合：主歌留白 → 副歌打开 → 桥段反差 → 终段爆发' },
    { id: 'abcb', shortLabel: '直推四段', label: '直推四段 · ' + formSequence('abcb'), summary: '高效率流行四段：主歌 → 副歌 → 桥段蓄力 → 终段高潮' },
    { id: 'compact', shortLabel: '单副歌精炼', label: '单副歌精炼 · ' + formSequence('compact'), summary: '主歌引入 → 桥段爬坡 → 单次全力副歌爆发' },
  ],
  pianosong: [
    { id: 'standard', shortLabel: '完整叙事', label: '完整叙事 · ' + formSequence('standard'), summary: '纯钢琴独奏起手 → 渐入乐队/交响 → 桥段转折 → 宏大终章' },
    { id: 'rondo', shortLabel: '抒情回旋', label: '抒情回旋 · ' + formSequence('rondo'), summary: '独奏开篇 → 副歌推开 → 桥段沉淀 → 轻盈独奏回响收束' },
    { id: 'compact', shortLabel: '三段小品', label: '三段小品 · ' + formSequence('compact'), summary: '纯独奏开篇 → 色彩转折 → 一次完整升华' },
  ],
};

export const STYLE_INTRO_POOLS: Record<GrooveStyleBankId, readonly IntroMode[]> = {
  boombap: ['vamp_2x', 'half_strip', 'none'],
  jazz: ['last_4', 'vamp_2x', 'dom_hold', 'none'],
  rnb: ['vamp_2x', 'dom_hold', 'none'],
  pop: ['vamp_2x', 'half_strip', 'none'],
  pianosong: ['vamp_pedal', 'half_strip', 'none'],
};

export const STYLE_OUTRO_POOLS: Record<GrooveStyleBankId, readonly OutroMode[]> = {
  boombap: ['vamp_fade', 'half_strip', 'button', 'none'],
  jazz: ['tag_3x', 'button', 'half_strip', 'none'],
  rnb: ['vamp_fade', 'plagal_cadence', 'button', 'none'],
  pop: ['button', 'plagal_cadence', 'half_strip', 'none'],
  pianosong: ['vamp_pedal_fade', 'plagal_cadence', 'button', 'none'],
};

export const STYLE_ARRANGEMENT_HINT: Record<GrooveStyleBankId, string> = {
  boombap: '电钢短前奏后 A1 直接落核心 Beat；C 段做抽鼓 Drop 呼吸，A3 温暖重击回归。',
  jazz: 'A1 开场即进完整摇摆对话；C 段不断脉搏做桥段呼吸，回归段 A2/A3 保持稳健收束。',
  rnb: 'A1 慢热滑入贴地 Pocket，副歌温润加厚不过爆；C 段做 Neo-Soul 留白呼吸。',
  pop: 'A1 轻律动留白、B1/B2 逐级推高大高潮，跌宕 C 段先抽空再鼓花炸入终段副歌。',
  pianosong: '前奏与 A1 以纯钢琴独奏起手，B1/B2 推开电影感高潮，尾奏回到纯钢琴长呼吸。',
};

export const INTRO_LABELS: Record<IntroMode, string> = {
  none: '无前奏', vamp_2x: '两小节循环', vamp_pedal: '主音持续循环',
  last_4: '尾四小节回转', half_strip: '减配预告', dom_hold: '属音悬停',
};
export const OUTRO_LABELS: Record<OutroMode, string> = {
  button: '主和弦落锤', vamp_fade: '循环渐退', vamp_pedal_fade: '持续低音渐退',
  tag_3x: '终止句三叠', plagal_cadence: '变格终止', half_strip: '尾句回响', none: '无尾奏',
};
export const INTRO_IDS = Object.keys(INTRO_LABELS) as IntroMode[];
export const OUTRO_IDS = Object.keys(OUTRO_LABELS) as OutroMode[];
export const STYLES = ['boombap', 'jazz', 'rnb', 'pop', 'pianosong'] as const;
export const INTRO_WEIGHTS = [
  [20, 40, 0, 0, 40, 0],   // boombap: none / vamp_2x / half_strip
  [15, 30, 0, 45, 0, 10],  // jazz: none / vamp_2x / last_4 / dom_hold
  [25, 50, 0, 0, 0, 25],   // rnb: none / vamp_2x / dom_hold
  [30, 35, 0, 0, 35, 0],   // pop: none / vamp_2x / half_strip
  [20, 0, 45, 0, 35, 0],   // pianosong: none / vamp_pedal / half_strip
];
export const OUTRO_WEIGHTS = [
  [15, 55, 0, 0, 0, 30],   // boombap: button / vamp_fade / half_strip
  [30, 0, 0, 50, 0, 20],   // jazz: button / tag_3x / half_strip
  [20, 50, 0, 0, 30, 0],   // rnb: button / vamp_fade / plagal_cadence
  [35, 0, 0, 0, 35, 30],   // pop: button / plagal_cadence / half_strip
  [20, 0, 45, 0, 35, 0],   // pianosong: button / vamp_pedal_fade / plagal_cadence
];

// Probability of a band stop if L2 actually supplies a two-slot buildup.
export const SPLIT_DROP_PERCENT: Readonly<Record<GrooveStyleBankId, number>> = {
  boombap: 35, jazz: 0, rnb: 35, pop: 35, pianosong: 0,
};

export const DRUM_LABELS: Record<DrumMode, string> = { tacet: '留白', fill_in: '鼓花先进', stripped: '轻律动', groove: '完整律动', drive: '高潮全鼓', drum_drop: '后两拍刹停' };
export const DRUM_IDS = Object.keys(DRUM_LABELS) as DrumMode[];
export const LIGHT_PIECES = ['side_stick', 'ghost_snare', 'closed_hat', 'pedal_hat', 'ride', 'ride_bell', 'shaker', 'brush_swirl', 'brush_tap', 'triangle', 'cabasa', 'maracas'] as const;
const textureSlots = ['groove_pulse', 'groove_comp', 'groove_flow'] as const;
const textureTiers = [[2, 0, 1], [1, 0, 0], [2, 1, 0], [1, 2, 0], [2, 0, 1]] as const;
export function sectionTexture(style: GrooveStyleBankId, groove: GrooveModeId, tier: CompTier) {
  return textureSlots[groove === 'jazz_bossa' && tier > 0 ? 2 : textureTiers[STYLES.indexOf(style)][tier]];
}

// Each cell describes one written bar. Nonnegative source bars wrap within the template.
// Negative source bars count backwards from its end. Cadences use local, relative chords.
export interface LocalChord {
  root: number; bass: number; quality: ChordQualityId; scale: number; roman: string;
}
const local = (root: number, quality: ChordQualityId, scale: number, roman: string, bass = root): LocalChord =>
  ({ root, bass, quality, scale, roman });
const tonic = (minor: boolean, sixth: boolean) => local(0, minor ? sixth ? 'm6_9' : 'm9' : sixth ? 'dom6_9' : 'maj9', minor ? 0x6ad : 0xab5, minor ? 'i' : 'I');
const ii = (minor: boolean) => local(2, minor ? 'm7b5' : 'm9', minor ? 0x56d : 0x6ad, minor ? 'iiø' : 'ii');
const sus = local(7, 'dom9sus4', 0x6b5, 'V9sus4');
const dominant = (minor: boolean, style: GrooveStyleBankId): LocalChord => {
  if (minor) {
    if (style === 'boombap') return local(7, 'dom7sus4', 0x6b5, 'V7sus4');
    if (style === 'pop') return local(7, 'dom7', 0x5b3, 'V7');
    return local(7, 'dom7b9', 0x5b3, 'V7(b9)');
  }
  if (style === 'boombap') return sus;
  if (style === 'pop' || style === 'pianosong') return local(7, 'dom7', 0x6b5, 'V7');
  if (style === 'rnb') return local(7, 'dom9', 0x6b5, 'V9');
  return local(7, 'dom7_b13', 0x5b5, 'V7');
};
export interface SectionBar {
  source: number;
  pedal?: boolean;
  chords?: LocalChord[];
  directive: BarDirective;
}

function bodyBarDirector(
  style: GrooveStyleBankId,
  profile: string,
  arc: DynamicArc,
  b: number
): { drum: DrumMode; tier: CompTier; energy: number; entry?: boolean } {
  const dramatic = arc === 'dramatic';
  const secondHalf = b >= 4;

  switch (style) {
    case 'boombap':
      if (profile === 'A1') {
        // Lo-Fi drops straight into the core boom-bap groove instead of waiting 8 bars.
        return dramatic
          ? { drum: 'groove', tier: 1, energy: 0.76, entry: b === 0 }
          : { drum: 'groove', tier: secondHalf ? 1 : 0, energy: 0.70 };
      }
      if (profile === 'A2') {
        return dramatic
          ? { drum: secondHalf ? 'drive' : 'groove', tier: secondHalf ? 2 : 1, energy: secondHalf ? 0.84 : 0.78 }
          : { drum: 'groove', tier: secondHalf ? 2 : 1, energy: 0.78 };
      }
      if (profile === 'C') {
        // Authentic Beat Drop / switch breathing before returning hard into A3/B.
        // Keep steady stripped pulse through bar 8 (fill = 2 takes over cleanly, never 3-beat dropout!).
        return dramatic
          ? { drum: b < 4 ? 'tacet' : 'stripped', tier: secondHalf ? 1 : 0, energy: 0.44 + b * 0.04 }
          : { drum: 'stripped', tier: 0, energy: 0.54 + (b === 7 ? 0.04 : 0) };
      }
      // A3 / B / B1 / B2: warm, full Lo-Fi headroom (capped <= 0.90)
      return { drum: 'drive', tier: 2, energy: 0.86, entry: b === 0 };

    case 'jazz':
      if (profile === 'A1') {
        // Jazz Head enters with full combo swing (or 4-bar 2-feel brush suspense in dramatic).
        return dramatic
          ? { drum: secondHalf ? 'groove' : 'stripped', tier: secondHalf ? 1 : 0, energy: secondHalf ? 0.74 : 0.60 }
          : { drum: 'groove', tier: secondHalf ? 1 : 0, energy: 0.68 };
      }
      if (profile === 'A2') {
        // Head repeat (AABA) or confident Head Out (ABCA): never collapses to stripped.
        return dramatic
          ? { drum: 'drive', tier: 2, energy: 0.84, entry: b === 0 }
          : { drum: 'groove', tier: 1, energy: 0.78 };
      }
      if (profile === 'C') {
        // Jazz bridge / trading: keeps pulse alive (never dead tacet).
        return dramatic
          ? { drum: secondHalf ? 'groove' : 'stripped', tier: secondHalf ? 1 : 0, energy: secondHalf ? 0.76 : 0.62 }
          : { drum: 'groove', tier: 2, energy: 0.82 };
      }
      if (profile === 'B1') {
        return dramatic
          ? { drum: 'drive', tier: 2, energy: 0.84, entry: b === 0 }
          : { drum: 'groove', tier: secondHalf ? 2 : 1, energy: 0.78 };
      }
      // B / B2 / A3: confident swinging peak / final Head return
      return { drum: 'drive', tier: 2, energy: 0.90, entry: b === 0 };

    case 'rnb':
      if (profile === 'A1') {
        // Slow-burn pocket glide-in on progressive; intimate stripped verse on dramatic.
        return dramatic
          ? { drum: 'stripped', tier: 0, energy: 0.58 }
          : { drum: secondHalf ? 'groove' : 'stripped', tier: secondHalf ? 1 : 0, energy: secondHalf ? 0.68 : 0.58 };
      }
      if (profile === 'A2') {
        return dramatic
          ? { drum: secondHalf ? 'groove' : 'stripped', tier: secondHalf ? 1 : 0, energy: secondHalf ? 0.74 : 0.64 }
          : { drum: 'groove', tier: 1, energy: 0.72 };
      }
      if (profile === 'C') {
        // Neo-Soul breakdown & glide back (keep steady stripped pulse into bar-8 turnaround)
        return dramatic
          ? { drum: b < 4 ? 'tacet' : 'stripped', tier: secondHalf ? 1 : 0, energy: 0.45 + b * 0.04 }
          : { drum: 'stripped', tier: secondHalf ? 1 : 0, energy: 0.60 };
      }
      if (profile === 'B1') {
        return dramatic
          ? { drum: 'drive', tier: 2, energy: 0.83, entry: b === 0 }
          : { drum: 'groove', tier: 1, energy: 0.77 };
      }
      // B / B2 / A3: lush, controlled R&B climax (clearly above B1)
      return { drum: 'drive', tier: 2, energy: 0.91, entry: b === 0 };

    case 'pianosong':
      if (profile === 'A1') {
        // Genuine solo piano opening! Progressive eases pulse in on bars 5-8; dramatic holds solo 7 bars then swells bar 8.
        return dramatic
          ? { drum: b === 7 ? 'fill_in' : 'tacet', tier: secondHalf ? 1 : 0, energy: 0.48 + b * 0.02 }
          : { drum: secondHalf ? 'stripped' : 'tacet', tier: 0, energy: secondHalf ? 0.60 : 0.50 };
      }
      if (profile === 'A2') {
        // Lyrical verse 2 (standard) or intimate solo/stripped reprise (rondo).
        return dramatic
          ? { drum: secondHalf ? 'stripped' : 'tacet', tier: 0, energy: secondHalf ? 0.64 : 0.54 }
          : { drum: 'stripped', tier: secondHalf ? 1 : 0, energy: 0.62 };
      }
      if (profile === 'C') {
        // Solo interlude -> cinematic crescendo into finale (keep stripped pulse on bar 8).
        return dramatic
          ? { drum: b < 4 ? 'tacet' : 'stripped', tier: secondHalf ? 1 : 0, energy: 0.44 + b * 0.05 }
          : { drum: secondHalf ? 'groove' : 'stripped', tier: 1, energy: secondHalf ? 0.76 : 0.66 };
      }
      if (profile === 'B1') {
        return dramatic
          ? { drum: 'drive', tier: 2, energy: 0.85, entry: b === 0 }
          : { drum: 'groove', tier: 1, energy: 0.76 };
      }
      // B / B2 / A3: full cinematic climax (clearly above B1)
      return { drum: 'drive', tier: 2, energy: 0.94, entry: b === 0 };

    case 'pop':
    default:
      if (profile === 'A1') {
        return !dramatic && secondHalf
          ? { drum: 'groove', tier: 1, energy: 0.66 }
          : { drum: 'stripped', tier: 0, energy: 0.58 };
      }
      if (profile === 'A2') {
        return dramatic
          ? { drum: 'groove', tier: secondHalf ? 1 : 0, energy: secondHalf ? 0.74 : 0.66 }
          : { drum: 'groove', tier: 1, energy: 0.72 };
      }
      if (profile === 'C') {
        return dramatic
          ? { drum: b < 4 ? 'tacet' : 'stripped', tier: secondHalf ? 1 : 0, energy: 0.44 + b * 0.04 }
          : { drum: 'stripped', tier: 0, energy: 0.64 };
      }
      if (profile === 'B1') {
        return dramatic
          ? { drum: 'drive', tier: 2, energy: 0.87, entry: b === 0 }
          : { drum: 'groove', tier: 1, energy: 0.81 };
      }
      return { drum: 'drive', tier: 2, energy: 0.94, entry: b === 0 };
  }
}

export function sectionBars(profile: string, arc: DynamicArc, minor: boolean, style: GrooveStyleBankId): SectionBar[] {
  const intro = profile.startsWith('in_'), outro = profile.startsWith('out_');
  const mode = profile.slice(intro ? 3 : 4);
  const count = intro || outro ? mode === 'none' ? 0 : ['button', 'dom_hold'].includes(mode) ? 2 : 4 : bodySectionLength(profile);
  return Array.from({ length: count }, (_, b) => {
    let source = b, pedal = false, chords: LocalChord[] | undefined;
    let drum: DrumMode = 'groove', tier: CompTier = 1, energy = 0.72, entry = false;
    if (intro) {
      tier = 0;
      if (style === 'pianosong') {
        // Pure solo piano intro leading gently into solo A1 (no premature drum roll).
        drum = 'tacet';
        energy = 0.42 + b * 0.02;
      } else if (style === 'jazz') {
        // Only use fill_in after tacet (dom_hold); stripped intros stay stripped into bar-end fill!
        drum = (mode === 'last_4' || mode === 'vamp_2x') ? 'stripped' : (b === count - 1 ? 'fill_in' : 'tacet');
        energy = mode === 'last_4' ? 0.56 : mode === 'vamp_2x' ? 0.54 : 0.52;
      } else {
        drum = mode === 'last_4' ? 'stripped' : (b === count - 1 ? 'fill_in' : 'tacet');
        energy = style === 'rnb' ? 0.48 : 0.46;
      }
      if (mode.startsWith('vamp')) { source = b % 2; pedal = mode === 'vamp_pedal'; }
      if (mode === 'last_4') source = b - 4;
      if (mode === 'dom_hold') chords = [b ? dominant(minor, style) : sus];
    } else if (outro) {
      tier = 0;
      if (style === 'pianosong') {
        drum = 'tacet';
        energy = [0.60, 0.52, 0.44, 0.36][b];
      } else if (style === 'jazz') {
        drum = mode === 'tag_3x' ? (b < 3 ? 'stripped' : 'tacet')
          : b < 2 && ['vamp_fade', 'half_strip'].includes(mode) ? 'stripped' : 'tacet';
        energy = mode === 'tag_3x' ? [0.68, 0.62, 0.56, 0.48][b] : [0.64, 0.56, 0.48, 0.42][b];
      } else {
        drum = b < 2 && ['vamp_fade', 'half_strip', 'tag_3x'].includes(mode) ? 'stripped' : 'tacet';
        energy = [0.64, 0.56, 0.46, 0.38][b];
      }
      pedal = mode === 'vamp_pedal_fade';
      if (mode === 'half_strip') source = b - 4;
      if (mode === 'button' || b === 3 || (mode !== 'half_strip' && mode !== 'tag_3x' && b === 2)) chords = [tonic(minor, style === 'jazz' || mode === 'tag_3x')];
      else if (mode === 'tag_3x') chords = [ii(minor), dominant(minor, style)];
      else if (mode === 'plagal_cadence') chords = [b === 0
        ? local(5, minor ? 'm9' : 'maj9', minor ? 0x6ad : 0xad5, minor ? 'iv' : 'IV')
        : local(5, minor ? 'dom9' : 'm6_9', minor ? 0x6b5 : 0xaad, minor ? 'IV9' : 'iv6/9')];
    } else {
      const dir = bodyBarDirector(style, BODY_VARIANTS[profile]?.director ?? profile, arc, b);
      drum = dir.drum;
      tier = dir.tier;
      energy = dir.energy;
      entry = !!dir.entry;
      // Gentle second-half phrase lift when energy wasn't already explicitly stepped across halves.
      const steppedHalf = (style === 'boombap' && (profile === 'A2' || profile === 'C') && arc === 'dramatic')
        || (style === 'jazz' && (profile === 'A1' || profile === 'C') && arc === 'dramatic')
        || (style === 'rnb' && ((profile === 'A1' && arc === 'progressive') || ((profile === 'A2' || profile === 'C') && arc === 'dramatic')))
        || (style === 'pop' && (profile === 'A2' || profile === 'C') && arc === 'dramatic')
        || (style === 'pianosong' && (profile === 'A1' || (profile === 'A2' && arc === 'dramatic') || profile === 'C'));
      if (b >= 4 && !steppedHalf) energy = Math.min(0.98, energy + 0.035);
    }
    energy = Math.round(Math.min(0.98, energy) * 1000) / 1000;
    const fill =
      drum === 'fill_in' ||
      ((drum === 'drive' || (drum === 'stripped' && (intro || profile === 'C'))) && b === count - 1)
        ? 2
        : (drum === 'drive' || drum === 'groove') && b % 4 === 3
          ? 1
          : 0;
    // A two-bar button keeps one attack and lets the instrument ring.
    const hold = outro && mode === 'button' ? (b ? 2 : 1) : 0;
    return { source, pedal, chords, directive: { drum, tier, energy, fill, hold, entry } };
  });
}

// Style vocabulary for the inspector. The planner also checks the actual phrase,
// the active tonal domain and enabled harmony modules before admitting a candidate.
export const BRIDGE_LABELS = {
  classic: '属和弦推进', dom_pedal: '属踏板', backdoor: '后门进行', epic: '降六降七上行',
  dim: '经过减七', walk: '低音下行', common: '同根属化',
} as const;
export type Bridge = keyof typeof BRIDGE_LABELS;
export const BRIDGE_POOLS: Record<GrooveStyleBankId, Bridge[]> = {
  boombap: ['classic', 'common', 'backdoor'],
  jazz: ['classic', 'common', 'backdoor', 'dim'],
  rnb: ['classic', 'dom_pedal', 'common', 'backdoor', 'dim', 'walk'],
  pop: ['classic', 'dom_pedal', 'common', 'epic', 'dim', 'walk'],
  pianosong: ['classic', 'dom_pedal', 'common', 'epic', 'dim', 'walk'],
};

// Regular Pop and Ballad scores with existing short, stepwise chord connections.
// Fill, solo, manual and narrow companions do not inherit this permission.
export const COMP_CONNECT_PATTERNS: readonly number[] = [
  1060, 1061, 1062, 1063, 1064, 1065, 1070, 1071, 1072, 1073, 1074,
];

// Auto Bass begins at this zero-based song bar. A negative index means
// that the automatic arrangement leaves the low register to the piano.
export function autoBassStart(groove: GrooveModeId, energy: number) {
  if (groove === 'pianosong') return -1;
  return groove === 'pianosong_cinematic' && energy < 0.6 ? 4 : 0;
}

// L1b orchestrates the band once. The C17 exporter evaluates this function for
// both complexity settings, both grooves and the final reprise at build time.
export function arrangeParts(style: GrooveStyleBankId, groove: GrooveModeId, profile: string,
  arc: DynamicArc, barInSec: number, secBars: number, isFinalBodySection: boolean,
  simple: boolean, dir: BarDirective, bassMode: BassTrackMode, songBar: number): BarParts {
  const intro = profile.startsWith('in_'), outro = profile.startsWith('out_');
  const peak = profile === 'B2' || profile === 'A3' || profile === 'B';
  const reprise = profile === 'A2' && barInSec >= 4;
  const expand = peak || reprise || ((profile === 'B1' || profile === 'B12') && barInSec >= 4);
  // Separate the three choices here. A silent drum part carries no implicit
  // instructions for either pitched player once this row has been published.
  const solo = dir.drum === 'tacet' && (style === 'pianosong' || profile === 'C');
  const bassStart = autoBassStart(groove, dir.energy);
  const restBass = solo || ((intro || outro) && dir.drum === 'tacet') || bassMode === 'off' ||
    (bassMode === 'auto' && (bassStart < 0 || songBar < bassStart));
  const pad = resolveSectionPadPlan({ style, groove, profile, barInSec, secBars,
    isFinalBodySection, dramatic: arc === 'dramatic', barIdx: barInSec, totalBars: secBars });
  return Object.freeze({
    drumSparse: simple && !expand,
    bass: restBass ? 'off' : simple && !expand && !(style === 'jazz' && profile !== 'A1') ? 'support' : 'full',
    compSolo: solo,
    compSparse: simple && !expand,
    allowPassing: !simple && !intro && !outro && !solo,
    pad: Object.freeze({ ...pad, tier: simple ? (pad.tier && (peak || profile === 'C') ? 1 : 0) : pad.tier }),
  });
}

/** Section-level PAD orchestration. The PAD player only solves safe sustained voices. */
export function resolveSectionPadPlan(params: {
  style: GrooveStyleBankId;
  groove: GrooveModeId;
  profile: string | null;
  barInSec: number;
  secBars: number;
  isFinalBodySection: boolean;
  dramatic: boolean;
  barIdx: number;
  totalBars: number;
}): BarParts['pad'] {
  const {
    style,
    groove,
    profile,
    barInSec,
    secBars,
    isFinalBodySection,
    dramatic,
    barIdx,
    totalBars,
  } = params;

  if (profile === null) {
    if (totalBars >= 8 && barIdx < 4) {
      return { tier: 0, swell: 0, cutBeforeFill: false };
    }
    const lastBar = barIdx === totalBars - 1;
    if (style === 'boombap') {
      return { tier: 2, swell: 0, cutBeforeFill: lastBar };
    }
    return { tier: 2, swell: lastBar ? 2 : 0, cutBeforeFill: false };
  }

  const isIntro = profile.startsWith('in_');
  const isOutro = profile.startsWith('out_');
  const lastOfSec = barInSec === secBars - 1;
  const lastTwo = barInSec >= secBars - 2;
  const secondHalf = barInSec >= 4;

  if (style === 'jazz') {
    if (isIntro || isOutro || profile === 'A1') return { tier: 0, swell: 0, cutBeforeFill: false };
    return { tier: 2, swell: 0, cutBeforeFill: false };
  }

  if (style === 'boombap') {
    if (isIntro || profile === 'A1' || profile === 'A2') {
      return { tier: 0, swell: 0, cutBeforeFill: false };
    }
    if (profile === 'C') {
      return { tier: 2, swell: barInSec === 0 ? 1 : 0, cutBeforeFill: lastOfSec };
    }
    if (isOutro) {
      if (profile === 'out_vamp_fade' && barInSec < 2) {
        return { tier: 2, swell: 3, cutBeforeFill: false };
      }
      return { tier: 0, swell: 0, cutBeforeFill: false };
    }
    return { tier: 2, swell: 0, cutBeforeFill: lastOfSec };
  }

  if (style === 'rnb') {
    if (isIntro) {
      return profile === 'in_dom_hold'
        ? { tier: 2, swell: 1, cutBeforeFill: false }
        : { tier: 0, swell: 0, cutBeforeFill: false };
    }
    if (profile === 'A1' || profile === 'A2') {
      return { tier: 0, swell: 0, cutBeforeFill: false };
    }
    if (profile === 'B1') {
      return { tier: 2, swell: barInSec === 0 ? 1 : 0, cutBeforeFill: false };
    }
    if (profile === 'C') {
      return { tier: 2, swell: lastOfSec ? 2 : 0, cutBeforeFill: false };
    }
    if (isOutro) {
      if (profile === 'out_half_strip') return { tier: 0, swell: 0, cutBeforeFill: false };
      return barInSec < 2
        ? { tier: 2, swell: 3, cutBeforeFill: false }
        : { tier: 0, swell: 0, cutBeforeFill: false };
    }
    return { tier: 3, swell: 0, cutBeforeFill: false };
  }

  if (style === 'pianosong') {
    if (isIntro) return { tier: 0, swell: 0, cutBeforeFill: false };
    if (profile === 'A1') {
      if (groove === 'pianosong_cinematic' && dramatic && lastTwo) {
        return { tier: 2, swell: 1, cutBeforeFill: false };
      }
      return { tier: 0, swell: 0, cutBeforeFill: false };
    }
    if (profile === 'A2') {
      if (isFinalBodySection) {
        return secondHalf
          ? { tier: 0, swell: 0, cutBeforeFill: false }
          : { tier: 2, swell: barInSec === 3 ? 3 : 0, cutBeforeFill: false };
      }
      if (groove === 'pianosong') {
        return { tier: 1, swell: 0, cutBeforeFill: false };
      }
      return secondHalf
        ? { tier: 2, swell: barInSec === 4 ? 1 : 0, cutBeforeFill: false }
        : { tier: 0, swell: 0, cutBeforeFill: false };
    }
    if (profile === 'B1') {
      return { tier: 2, swell: barInSec === 0 ? 1 : 0, cutBeforeFill: false };
    }
    if (profile === 'C') {
      return { tier: 2, swell: lastOfSec ? 2 : 0, cutBeforeFill: false };
    }
    if (isOutro) {
      if (profile === 'out_half_strip') return { tier: 0, swell: 0, cutBeforeFill: false };
      if (profile === 'out_vamp_pedal_fade' && barInSec >= 3) {
        return { tier: 0, swell: 0, cutBeforeFill: false };
      }
      return { tier: 2, swell: 3, cutBeforeFill: false };
    }
    return { tier: 3, swell: 0, cutBeforeFill: false };
  }

  // Pop
  if (isIntro) return { tier: 0, swell: 0, cutBeforeFill: false };
  if (profile === 'A1') {
    return !dramatic && lastTwo
      ? { tier: 2, swell: 1, cutBeforeFill: false }
      : { tier: 0, swell: 0, cutBeforeFill: false };
  }
  if (profile === 'A2') {
    return secondHalf
      ? { tier: 2, swell: barInSec === 4 ? 1 : 0, cutBeforeFill: false }
      : { tier: 0, swell: 0, cutBeforeFill: false };
  }
  if (profile === 'B1') {
    return { tier: 2, swell: barInSec === 0 ? 1 : 0, cutBeforeFill: false };
  }
  if (profile === 'C') {
    return { tier: 2, swell: lastOfSec ? 2 : 0, cutBeforeFill: false };
  }
  if (isOutro) {
    if (profile === 'out_half_strip') return { tier: 0, swell: 0, cutBeforeFill: false };
    return { tier: 2, swell: 3, cutBeforeFill: false };
  }
  return { tier: 3, swell: 0, cutBeforeFill: false };
}
