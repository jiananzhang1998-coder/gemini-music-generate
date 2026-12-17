import { BORROW_LABEL, countBorrowedSlots } from './modalBorrowing';
import { resolveSeedToConfig } from './seedFunnel';
import { lineBassMidi } from './bassPadEngine';
import {
  CHORD_QUALITY_REGISTRY,
  formatModalDomainLabel,
  generateProgression,
  KEY_OPTIONS,
  finalizeHarmonyScore,
} from './harmonyEngine';
import { performComp, renderAfeComp } from './afeComp';
import { closeNoteGates } from './midiNotes';
import { activeTonicization, type RuntimeTonalOpTag } from './tonalContext';
import {
  BassNoteEvent,
  BorrowScope,
  ChordCategory,
  ChordEvent,
  ChordQualityId,
  GeneratorConfig,
  GrooveModeId,
  HarmonyStep2Module,
  ProgressionResult,
  SustainPedalEvent,
} from './types';

export type HarmonyLabTechniqueId =
  | 'v3_overlay'
  | 'live_5style_4536251'
  | 'm2_phrase'
  | 'm2_section'
  | 'm2_borrow_major'
  | 'm1_tonicize_4536251'
  | 'm3_passing_and_step3'
  | 'm2_borrow_minor';

export type HarmonyLabTimbreId = 'grand_piano' | 'rhodes_ep';

export interface LabChordSpec {
  durationBeats: number;
  relRoot: number; // semitones above keyRootPc (0..11)
  relBass?: number; // optional slash bass (0..11); defaults to relRoot
  qualityId: ChordQualityId;
  roman: string;
  functionLabel: string;
  category: ChordCategory;
  highlight?: boolean; // marks V3 Step-2 or Step-3 chords produced by the rule
  harmonyStep?: 1 | 2 | 3;
  step2Module?: HarmonyStep2Module;
  modalShiftSemitones?: number; // M2.3 段落借用偏移半音（不改曲子主调）
  note?: string; // plain-Chinese explanation shown on card
}

export interface HarmonyLabExample {
  id: string;
  techniqueId: HarmonyLabTechniqueId;
  title: string;
  subtitle: string;
  defaultKeyPc: number;
  isMinorKey: boolean;
  defaultBpm: number;
  defaultTimbre: HarmonyLabTimbreId;
  suitableStyles: string[];
  codeRef: string; // exact rule location in V3 engine
  howItWorks: string;
  /** When set, chords are pulled LIVE from real `generateProgression({ template: '4536251', groove, harmonyL2Mask: 7 })`! */
  liveEngineGroove?: GrooveModeId;
  liveEngineSeed?: number;
  excerpt?: { seed: number; firstBar: number; bars: 4 | 8 };
  plainChords: LabChordSpec[];
  coloredChords: LabChordSpec[];
}

export interface HarmonyLabTechniqueMeta {
  id: HarmonyLabTechniqueId;
  indexLabel: string;
  title: string;
  shortTitle: string;
  tagline: string;
  plainTheory: string;
  recommendedStyles: string;
}

const NOTE_NAMES_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const NOTE_NAMES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const SHARP_KEY_PCS = new Set([2, 4, 7, 9, 11]);

function pcToName(pc: number, useSharps: boolean): string {
  const n = ((pc % 12) + 12) % 12;
  return useSharps ? NOTE_NAMES_SHARP[n] : NOTE_NAMES_FLAT[n];
}

// Canonical 8-bar 4536251 skeleton (100% identical to `buildBaseBlueprints('4536251')` in harmonyEngine.ts!)
const SKELETON_4536251: LabChordSpec[] = [
  { durationBeats: 4, relRoot: 5, relBass: 5, qualityId: 'maj9', roman: 'IVmaj9', functionLabel: '前4小节：下属起点', category: 'diatonic' },
  { durationBeats: 4, relRoot: 7, relBass: 5, qualityId: 'add9_paren', roman: 'V(add9)/IV', functionLabel: '持续低音属推进', category: 'diatonic' },
  { durationBeats: 4, relRoot: 4, relBass: 4, qualityId: 'm7', roman: 'iiim7', functionLabel: '中音平稳过渡', category: 'diatonic' },
  { durationBeats: 4, relRoot: 9, relBass: 9, qualityId: 'm9', roman: 'vim9', functionLabel: '关系小调情绪点', category: 'diatonic' },
  { durationBeats: 4, relRoot: 2, relBass: 2, qualityId: 'm9', roman: 'iim9', functionLabel: '后4小节：二五准备', category: 'diatonic' },
  { durationBeats: 4, relRoot: 7, relBass: 7, qualityId: 'dom9sus4', roman: 'V9sus4', functionLabel: '属悬留张力', category: 'diatonic' },
  { durationBeats: 4, relRoot: 0, relBass: 0, qualityId: 'maj9', roman: 'Imaj9', functionLabel: '主和弦明澈解决', category: 'diatonic' },
  { durationBeats: 4, relRoot: 0, relBass: 4, qualityId: 'maj9', roman: 'Imaj9/3', functionLabel: '一转位低音回流下属', category: 'diatonic' },
];

// Variant with Bar 5 = IV (for paired IV -> iv -> I)
const SKELETON_4536451: LabChordSpec[] = [
  SKELETON_4536251[0],
  SKELETON_4536251[1],
  SKELETON_4536251[2],
  SKELETON_4536251[3],
  { durationBeats: 4, relRoot: 5, relBass: 5, qualityId: 'maj9', roman: 'IVmaj9', functionLabel: '后4小节：下属铺垫 (IV)', category: 'diatonic' },
  SKELETON_4536251[5],
  SKELETON_4536251[6],
  SKELETON_4536251[7],
];

// Variant with root-position Bar 2 = G9sus4 (to audition 1st-inv G->G#->A and passing dim7 F->F#°7->G)
const SKELETON_4536251_ROOTPOS_BAR2: LabChordSpec[] = [
  SKELETON_4536251[0],
  { durationBeats: 4, relRoot: 7, relBass: 7, qualityId: 'dom9sus4', roman: 'V9sus4', functionLabel: '原位五级（低音 G）', category: 'diatonic' },
  SKELETON_4536251[2],
  SKELETON_4536251[3],
  SKELETON_4536251[4],
  SKELETON_4536251[5],
  SKELETON_4536251[6],
  SKELETON_4536251[7],
];

// Classic pop_8_ballad_arc skeleton for M3-B safe downward slash-bass walkdown (Cadd9 | Gsus2 -> G(add9)/B | Am9)
const SKELETON_BALLAD_WALKDOWN: LabChordSpec[] = [
  { durationBeats: 4, relRoot: 0, relBass: 0, qualityId: 'add9', roman: 'Iadd9', functionLabel: '主和弦起点', category: 'diatonic' },
  { durationBeats: 4, relRoot: 7, relBass: 7, qualityId: 'sus2', roman: 'Vsus2', functionLabel: '原位五级挂二', category: 'diatonic' },
  { durationBeats: 4, relRoot: 9, relBass: 9, qualityId: 'm9', roman: 'vim9', functionLabel: '六级情绪落点', category: 'diatonic' },
  { durationBeats: 4, relRoot: 4, relBass: 4, qualityId: 'm7', roman: 'iiim7', functionLabel: '三级过渡', category: 'diatonic' },
  { durationBeats: 4, relRoot: 5, relBass: 5, qualityId: 'maj9', roman: 'IVmaj9', functionLabel: '下属推进', category: 'diatonic' },
  { durationBeats: 4, relRoot: 0, relBass: 0, qualityId: 'add9', roman: 'Iadd9', functionLabel: '主和弦呼应', category: 'diatonic' },
  { durationBeats: 4, relRoot: 2, relBass: 2, qualityId: 'm9', roman: 'iim9', functionLabel: '二级准备', category: 'diatonic' },
  { durationBeats: 4, relRoot: 7, relBass: 7, qualityId: 'dom7sus4', roman: 'V7sus4', functionLabel: '属悬留收尾', category: 'diatonic' },
];

// Canonical 8-bar Minor skeleton (A minor default) for M2-D Minor Brightening rules
const SKELETON_MINOR_8: LabChordSpec[] = [
  { durationBeats: 4, relRoot: 0, relBass: 0, qualityId: 'm9', roman: 'im9', functionLabel: '小调主和弦', category: 'diatonic' },
  { durationBeats: 4, relRoot: 5, relBass: 5, qualityId: 'm9', roman: 'ivm9', functionLabel: '小调下属（后接 v，非 bVI）', category: 'diatonic' },
  { durationBeats: 4, relRoot: 7, relBass: 7, qualityId: 'm7', roman: 'vm7', functionLabel: '自然小调五级', category: 'diatonic' },
  { durationBeats: 4, relRoot: 0, relBass: 0, qualityId: 'm9', roman: 'im9', functionLabel: '回归小主', category: 'diatonic' },
  { durationBeats: 4, relRoot: 8, relBass: 8, qualityId: 'maj9', roman: 'bVImaj9', functionLabel: '小调降六', category: 'diatonic' },
  { durationBeats: 4, relRoot: 5, relBass: 5, qualityId: 'm9', roman: 'ivm9', functionLabel: '下属准备', category: 'diatonic' },
  { durationBeats: 4, relRoot: 7, relBass: 7, qualityId: 'm7', roman: 'vm7', functionLabel: '自然五级', category: 'diatonic' },
  { durationBeats: 4, relRoot: 0, relBass: 0, qualityId: 'm9', roman: 'im9', functionLabel: '小主收尾', category: 'diatonic' },
];

// Canonical 8-bar 1645 × 2 skeleton (starts on Home Tonic I -> demonstrates M2.3 keep Bar-1 I!)
const SKELETON_1645_X2: LabChordSpec[] = [
  { durationBeats: 4, relRoot: 0, relBass: 0, qualityId: 'add9', roman: 'Iadd9', functionLabel: '主和弦起点 (I)', category: 'diatonic' },
  { durationBeats: 4, relRoot: 9, relBass: 9, qualityId: 'm9', roman: 'vim9', functionLabel: '六级情绪过渡', category: 'diatonic' },
  { durationBeats: 4, relRoot: 5, relBass: 5, qualityId: 'maj9', roman: 'IVmaj9', functionLabel: '四级温暖托底', category: 'diatonic' },
  { durationBeats: 4, relRoot: 7, relBass: 7, qualityId: 'dom6_9', roman: 'V6(9)', functionLabel: '五级回归准备', category: 'diatonic' },
  { durationBeats: 4, relRoot: 0, relBass: 0, qualityId: 'maj9', roman: 'Imaj9', functionLabel: '第二遍主和弦', category: 'diatonic' },
  { durationBeats: 4, relRoot: 9, relBass: 9, qualityId: 'm9', roman: 'vim9', functionLabel: '六级延续', category: 'diatonic' },
  { durationBeats: 4, relRoot: 5, relBass: 5, qualityId: 'maj9', roman: 'IVmaj9', functionLabel: '四级铺垫', category: 'diatonic' },
  { durationBeats: 4, relRoot: 7, relBass: 7, qualityId: 'dom6_9', roman: 'V6(9)', functionLabel: '五级收束', category: 'diatonic' },
];

// Canonical 12-bar Two-Part skeleton (Part 1: 4-bar 1645 -> Part 2: 8-bar 4536251) to audition M2.3 Sustain across Parts!
const SKELETON_TWO_PART_12: LabChordSpec[] = [
  { durationBeats: 4, relRoot: 0, relBass: 0, qualityId: 'add9', roman: 'Iadd9', functionLabel: 'Part 1 · 一级起手', category: 'diatonic' },
  { durationBeats: 4, relRoot: 9, relBass: 9, qualityId: 'm9', roman: 'vim9', functionLabel: 'Part 1 · 六级', category: 'diatonic' },
  { durationBeats: 4, relRoot: 5, relBass: 5, qualityId: 'maj9', roman: 'IVmaj9', functionLabel: 'Part 1 · 四级', category: 'diatonic' },
  { durationBeats: 4, relRoot: 7, relBass: 7, qualityId: 'dom9sus4', roman: 'V9sus4', functionLabel: 'Part 1 · 衔接下 Part', category: 'diatonic' },
  ...SKELETON_4536251.map((ch, idx) => ({
    ...ch,
    functionLabel: `Part 2 · ${idx === 0 ? '四级开副歌' : idx === 6 ? '主和弦落点' : idx === 7 ? '终段回主' : ch.functionLabel}`,
  })),
];

// Canonical 8-bar Minor 1-b6-b3-b7 × 2 skeleton (starts on Minor Home Tonic i -> demonstrates Minor M2.3 symmetry!)
const SKELETON_MINOR_1637_X2: LabChordSpec[] = [
  { durationBeats: 4, relRoot: 0, relBass: 0, qualityId: 'm9', roman: 'im9', functionLabel: '小调一级起手 (i)', category: 'diatonic' },
  { durationBeats: 4, relRoot: 8, relBass: 8, qualityId: 'maj9', roman: 'bVImaj9', functionLabel: '小调降六', category: 'diatonic' },
  { durationBeats: 4, relRoot: 3, relBass: 3, qualityId: 'maj9', roman: 'bIIImaj9', functionLabel: '关系大调明亮点', category: 'diatonic' },
  { durationBeats: 4, relRoot: 10, relBass: 10, qualityId: 'dom9sus4', roman: 'bVII9sus4', functionLabel: '自然降七过渡', category: 'diatonic' },
  { durationBeats: 4, relRoot: 0, relBass: 0, qualityId: 'm9', roman: 'im9', functionLabel: '第二遍小主', category: 'diatonic' },
  { durationBeats: 4, relRoot: 8, relBass: 8, qualityId: 'maj9', roman: 'bVImaj9', functionLabel: '降六展开', category: 'diatonic' },
  { durationBeats: 4, relRoot: 3, relBass: 3, qualityId: 'maj9', roman: 'bIIImaj9', functionLabel: '降三展开', category: 'diatonic' },
  { durationBeats: 4, relRoot: 10, relBass: 10, qualityId: 'dom9sus4', roman: 'bVII9sus4', functionLabel: '降七收尾', category: 'diatonic' },
];

export const HARMONY_LAB_TECHNIQUES: HarmonyLabTechniqueMeta[] = [
  {
    id: 'v3_overlay',
    indexLabel: 'V3 · 整曲选段',
    title: '借用确定落点，副属和二五负责引导',
    shortTitle: '叠加对听',
    tagline: '同一首歌的四小节，切换借用版与完整和声版。',
    plainTheory: 'A 只启用局部或整段借用。B 在同一位置加入 M1 的引导与 M3 的连接。两版从整曲生成结果中取和弦，用相同的钢琴与贝斯织体重奏，便于听清和声变化。',
    recommendedStyles: 'Pop · R&B · Jazz · Lo-Fi · 钢琴曲',
  },
  {
    id: 'live_5style_4536251',
    indexLabel: 'V3 · 五风格',
    title: '同一套 4536251 的五种编配',
    shortTitle: '4536251 五风格直出',
    tagline: '听同一套原谱如何随风格改变副属、借用和收尾。',
    plainTheory: '五组都采用种子 #202604。比较第 3、4 小节，听副属是引向六级，还是延后引向借用的小四级。第 5、6 小节可对比后门终止与小调二五。',
    recommendedStyles: 'Lo-Fi · Jazz · R&B · Pop · 钢琴曲',
  },
  {
    id: 'm1_tonicize_4536251',
    indexLabel: 'M1 离调引导',
    title: '轴 1 · M1 离调 2-5-1 与纯净单副属（五度重力 · 保 J-Pop 卡农 4b→2+2→4b 呼吸）',
    shortTitle: 'M1 离调 / 副属',
    tagline: '拆听自然五度整拍纯净 E7、一转低音 <=2 半音门禁、顺低音线 ii-V、防连续劈拍与零 subV7→dom7 撞车。',
    plainTheory:
      '轴 1 专管「五度重力与局部 2-5-1 推力」，与轴 2 色温完全正交：① 遇到斜杠目标（如 G/F）自动跳过不撞低音；② 根音天然在目标上方五度时优先整拍 4 拍柔和属化，Pop/钢琴曲用纯净 E7（大调零 b13/b9/subV7）；③ 保留 J-Pop 卡农式 4b→2+2→4b 交替呼吸，仅拦住非爵士连续背靠背劈拍；④ 彻底禁止 subV7 指向属七目标（消除 F13→E13 半音硬撞）。',
    recommendedStyles: '全 5 风格（subV7 严格 Jazz/极少 R&B 专属，禁撞属七目标）',
  },
  {
    id: 'm3_passing_and_step3',
    indexLabel: 'M3 和声连接',
    title: 'M3 经过和弦与段末连接',
    shortTitle: 'M3 经过与连接',
    tagline: '先听低音级进，再听最后一小节如何转入下一段。',
    plainTheory: '整曲片段用相同的钢琴和贝斯重奏。A、B 都保留 M1 和 M2，仅切换 M3。第二小节是段尾，第三小节进入下一段。听听挂留解决、内声变化和低音级进怎样引出下一句。',
    recommendedStyles: 'Pop · R&B · 钢琴曲 · Jazz · Lo-Fi',
  },
  {
    id: 'm2_borrow_major',
    indexLabel: BORROW_LABEL[BorrowScope.Local],
    title: '大调中的局部借用',
    shortTitle: '大调局部借用',
    tagline: '只改一两个和弦，听小四级、后门终止和小调二五。',
    plainTheory: 'M2.1 沿用原调域。R&B 和 Jazz 可以给后门终止的两个和弦各留四拍。钢琴曲可用小调二五回到大调主和弦。小四级借用时留意 IV → iv → I 的半音下行。',
    recommendedStyles: 'R&B · Jazz · Pop · 钢琴曲',
  },
  {
    id: 'm2_borrow_minor',
    indexLabel: BORROW_LABEL[BorrowScope.Local],
    title: '小调中的局部借用与 M1 终止',
    shortTitle: '小调局部借用',
    tagline: '比较大四级的明亮感和五级导音的牵引力。',
    plainTheory: 'M2.1 可借用同主大调的 IVmaj9 或多利亚的 IV9、IV13。M1 负责五级回主，保留原谱的 V7，也能让挂四先解决到三音。',
    recommendedStyles: '五种风格的小调曲目',
  },
  {
    id: 'm2_phrase',
    indexLabel: BORROW_LABEL[BorrowScope.Phrase],
    title: '桥段后四小节换色',
    shortTitle: '四小节乐句借用',
    tagline: '前四小节相同，从第 5 小节开始比较两版和声。',
    plainTheory: 'A 保留八小节原谱。B 只开 M2，保留前四小节，将后四小节一起移入借用调域。两版都关闭 M1 和 M3，方便听清换色的位置。',
    recommendedStyles: 'Pop · R&B · Jazz · 钢琴曲',
  },
  {
    id: 'm2_section',
    indexLabel: BORROW_LABEL[BorrowScope.Section],
    title: '段落借用与跨段延续',
    shortTitle: '整段与跨段借用',
    tagline: '听整段进入新调域、保留开头主和弦，以及借用延续到下一段的差别。',
    plainTheory: 'M2.3 与乐句借用共用桥段调域表（仅在桥段 C 触发，不破坏主副歌调性重心）。大调可平移 +3（同主小调）、+5（下属桥段）、+8（电影感降六）半音，小调可平移 +5（小下属桥段）、+9（同主大调）、+2（爵士专属）半音。原谱已有平行借用时保留原色，整曲中 M1 与 M3 负责平滑接入与回归。',
    recommendedStyles: 'Pop · R&B · 钢琴曲 · Jazz',
  },
];

function songExcerpt(seed: number, firstBar: number, title: string, howItWorks: string,
  techniqueId: 'v3_overlay' | 'm2_phrase' | 'm3_passing_and_step3' = 'v3_overlay'): HarmonyLabExample {
  const phrase = techniqueId === 'm2_phrase';
  const seam = techniqueId === 'm3_passing_and_step3';
  const bars = phrase ? 8 : 4;
  const cfg = resolveSeedToConfig(seed);
  return {
    id: (phrase ? 'phrase-' : seam ? 'seam-' : 'overlay-') + seed, techniqueId, title, howItWorks,
    subtitle: `#${seed} · 第 ${firstBar}–${firstBar + bars - 1} 小节`,
    defaultKeyPc: cfg.keyRootPc, defaultBpm: cfg.tempoBpm, isMinorKey: !!cfg.songMinor,
    defaultTimbre: cfg.groove.startsWith('rnb') || cfg.groove.includes('lofi') ? 'rhodes_ep' : 'grand_piano',
    suitableStyles: [cfg.groove], codeRef: phrase ? '原谱 → M2.2 乐句借用' : seam ? 'M1 + M2 → M1 + M2 + M3' : 'M2 → M2 + M1 + M3',
    excerpt: { seed, firstBar, bars }, plainChords: [], coloredChords: [],
  };
}

export const HARMONY_LAB_EXAMPLES: HarmonyLabExample[] = [
  songExcerpt(117, 24, '副属进入后门终止', '听第一小节后半的副属如何引向小四级。后面的两个借用和弦各占四拍。'),
  songExcerpt(96, 21, '保留主和弦再进入借用调域', '听第一小节后半如何用三全音替代引向下一小节的新调域小和弦。'),
  songExcerpt(34, 31, '从桥段后半句进入新调域', '第二小节后半的属和弦为第三小节的新调域提前做准备。'),
  songExcerpt(277, 17, '局部二五引出降二级', '第二小节用二五引导第三小节的降二级，观察两个引导和弦的局部中心。'),
  songExcerpt(8, 17, '借用与副属共用一小节', '第三小节先保留两拍借用和弦，再用两拍属和弦推向下一小节。'),
  songExcerpt(49, 7, '小调五级挂四解决', '第二小节先听挂四，再听三音如何引向小主和弦。'),
  songExcerpt(7, 13, '三和弦低音下行', '打开贝斯，比较后面三个和弦的低音方向。'),

  // ==================== TAB 1: V3 真实引擎 4536251 × 5 风格直出 ====================
  {
    id: 'live-4536251-pop',
    techniqueId: 'live_5style_4536251',
    title: 'Pop · V3 真实直出',
    subtitle: '第 3 小节 E7 → Am9，第 5、6 小节 Abmaj9 → Bbadd9，第 8 小节 C7/E',
    defaultKeyPc: 0,
    isMinorKey: false,
    defaultBpm: 92,
    defaultTimbre: 'grand_piano',
    suitableStyles: ['Pop 引擎生成'],
    codeRef: 'M1 · 整小节副属 + M2 · 史诗降六降七',
    howItWorks: '听第 3 小节的 E7 怎样推向 Am9。第 5、6 小节借用 Abmaj9 → Bbadd9 史诗感回主，最后用 C7/E 接回 Fmaj9。',
    liveEngineGroove: 'pop',
    liveEngineSeed: 202604,
    plainChords: SKELETON_4536251,
    coloredChords: SKELETON_4536251,
  },
  {
    id: 'live-4536251-rnb',
    techniqueId: 'live_5style_4536251',
    title: 'R&B · V3 真实直出',
    subtitle: '第 4 小节后半 F#9(#11) → Fm9 → Bb13',
    defaultKeyPc: 0,
    isMinorKey: false,
    defaultBpm: 86,
    defaultTimbre: 'rhodes_ep',
    suitableStyles: ['R&B 引擎生成'],
    codeRef: 'M1 → M2 · 三全音替代接入后门终止',
    howItWorks: '第 3 小节保留 Em7，第 4 小节后半用 F#9(#11) 半音滑向 Fm9，随后经 Bb13 回到 Cmaj9，第 8 小节用 C13 循环回 Fmaj9。',
    liveEngineGroove: 'rnb',
    liveEngineSeed: 202604,
    plainChords: SKELETON_4536251,
    coloredChords: SKELETON_4536251,
  },
  {
    id: 'live-4536251-pianosong',
    techniqueId: 'live_5style_4536251',
    title: '钢琴曲 · V3 真实直出',
    subtitle: '第 3 小节 E7，第 5、6 小节 Dm7(b5) → G7(b9)',
    defaultKeyPc: 0,
    isMinorKey: false,
    defaultBpm: 80,
    defaultTimbre: 'grand_piano',
    suitableStyles: ['钢琴曲 引擎生成'],
    codeRef: 'M2 · 小调二五回大调',
    howItWorks: '先听前半段的低音 F → E → A，再听后半段 Dm7(b5) 与 G7(b9) 共有的降 A 如何落向 Cmaj9 的五音 G。',
    liveEngineGroove: 'pianosong',
    liveEngineSeed: 202604,
    plainChords: SKELETON_4536251,
    coloredChords: SKELETON_4536251,
  },
  {
    id: 'live-4536251-jazz',
    techniqueId: 'live_5style_4536251',
    title: 'Jazz · V3 真实直出',
    subtitle: '第 4 小节后半 F#13(#11) → Fm9 → Bb9(#11)',
    defaultKeyPc: 0,
    isMinorKey: false,
    defaultBpm: 102,
    defaultTimbre: 'rhodes_ep',
    suitableStyles: ['Jazz 引擎生成'],
    codeRef: 'M1 → M2 · 利底亚属替代 + 后门终止',
    howItWorks: '第 4 小节后半用 F#13(#11)（Lydian Dominant）半音滑入 Fm9，随后以 Bb9(#11) 回到 Cmaj9。对比 R&B 版的和声张力。',
    liveEngineGroove: 'jazz',
    liveEngineSeed: 202604,
    plainChords: SKELETON_4536251,
    coloredChords: SKELETON_4536251,
  },
  {
    id: 'live-4536251-lofi',
    techniqueId: 'live_5style_4536251',
    title: 'Lo-Fi · V3 真实直出',
    subtitle: '第 3 小节 E7(b13) → Am9，第 5、6 小节 Fm9 → Bb13，第 8 小节 C9',
    defaultKeyPc: 0,
    isMinorKey: false,
    defaultBpm: 78,
    defaultTimbre: 'rhodes_ep',
    suitableStyles: ['Lo-Fi 引擎生成'],
    codeRef: 'M1 · 温暖降十三副属 + M2 · Lo-Fi 后门终止',
    howItWorks: '第 3 小节用温暖的 E7(b13) 整拍引向 Am9，第 5、6 小节顺滑接入 Fm9 → Bb13 后门终止，结尾以 C9 回到 Fmaj9。',
    liveEngineGroove: 'boombap',
    liveEngineSeed: 202604,
    plainChords: SKELETON_4536251,
    coloredChords: SKELETON_4536251,
  },

  // M2.2 · complete bridges, comparing the written score with borrowing alone
  songExcerpt(126, 21, '大调 · +3 半音', '第 25 小节开始借用同主自然小调的关系大调（Aeolian）。比较前后两句的色彩反差。', 'm2_phrase'),
  songExcerpt(34, 29, '大调 · +5 半音', '对比第 29 和 33 小节的起点。前四小节保持不变，后四小节移入柔和的下属调域（Mixolydian）。', 'm2_phrase'),
  songExcerpt(1106, 11, '小调 · +9 半音', '听第 14 小节的 Dm7 如何用共同音 A、C 接入 Am7。后四小节转入 E 小调，与 G 大调共享音阶。', 'm2_phrase'),

  // M2.3 · section and cross-section examples
  {
    id: 'rule-m2-section-1645-keep-i-eb',
    techniqueId: 'm2_section',
    title: 'M2.3 · 保留一级 + 互换 Eb (+3) 后回归（1645 × 2）',
    subtitle: 'Bar 1 留 Cadd9 → Bar 2–7 整循环切入 Eb 域 [Cm9 | Abmaj9 | Bb6(9) | Ebmaj9 | Cm9 | Abmaj9] → G9sus4 回归',
    defaultKeyPc: 0,
    isMinorKey: false,
    defaultBpm: 86,
    defaultTimbre: 'grand_piano',
    suitableStyles: ['Pop', '钢琴曲', 'R&B'],
    codeRef: 'M2.3 · C Aeolian → Eb 大调 (+3), keepBar1Tonic=true, Return',
    howItWorks:
      '最经典的电影感/日系抒情调式互换：Bar 1 保留主调 Cadd9 稳住调性坐标，Bar 2 顺着同主音小调直接滑进 Cm9（Eb 域六级），随后整个 1645 循环全部在 Eb 域展开（Abmaj9 → Bb6(9) → Ebmaj9），Bar 8 经 Step 3 G9sus4 温柔回归 C 调！',
    plainChords: SKELETON_1645_X2,
    coloredChords: [
      { ...SKELETON_1645_X2[0], functionLabel: '保留主调一级 (I)', note: '保留一级开头作听觉坐标（主调 C 域，不移动）' },
      { durationBeats: 4, relRoot: 0, relBass: 0, qualityId: 'm9', roman: 'vim9', functionLabel: '调式互换 · Eb 域 vi', category: 'diatonic', highlight: true, harmonyStep: 2, step2Module: 'M2_borrow', modalShiftSemitones: 3, note: 'Bar 2 起整循环切换至 C Aeolian → Eb (+3)：原 Am9 → Cm9' },
      { durationBeats: 4, relRoot: 8, relBass: 8, qualityId: 'maj9', roman: 'IVmaj9', functionLabel: '调式互换 · Eb 域 IV', category: 'diatonic', highlight: true, harmonyStep: 2, step2Module: 'M2_borrow', modalShiftSemitones: 3, note: '原 Fmaj9 整体移至 Eb 域四级 Abmaj9（贴纸功能 S）' },
      { durationBeats: 4, relRoot: 10, relBass: 10, qualityId: 'dom6_9', roman: 'V6(9)', functionLabel: '调式互换 · Eb 域 V', category: 'diatonic', highlight: true, harmonyStep: 2, step2Module: 'M2_borrow', modalShiftSemitones: 3, note: '原 G6(9) 移至 Eb 域五级 Bb6(9)（贴纸功能 D）' },
      { durationBeats: 4, relRoot: 3, relBass: 3, qualityId: 'maj9', roman: 'Imaj9', functionLabel: '调式互换 · Eb 域 I', category: 'diatonic', highlight: true, harmonyStep: 2, step2Module: 'M2_borrow', modalShiftSemitones: 3, note: '第二遍彻底落在 Eb 域主和弦 Ebmaj9（视野豁然开朗！）' },
      { durationBeats: 4, relRoot: 0, relBass: 0, qualityId: 'm9', roman: 'vim9', functionLabel: '调式互换 · Eb 域 vi', category: 'diatonic', highlight: true, harmonyStep: 2, step2Module: 'M2_borrow', modalShiftSemitones: 3, note: '延续 Eb 域六级 Cm9' },
      { durationBeats: 4, relRoot: 8, relBass: 8, qualityId: 'maj9', roman: 'IVmaj9', functionLabel: '调式互换 · Eb 域 IV', category: 'diatonic', highlight: true, harmonyStep: 2, step2Module: 'M2_borrow', modalShiftSemitones: 3, note: '延续 Eb 域四级 Abmaj9' },
      { durationBeats: 4, relRoot: 7, relBass: 7, qualityId: 'dom9sus4', roman: 'V/I', functionLabel: '回归连接器 → C', category: 'secondary_dominant', highlight: true, harmonyStep: 3, note: 'Step 3 回归模式：Bar 8 用 G9sus4 平滑拉回主调 Cadd9' },
    ],
  },
  {
    id: 'rule-m2-section-two-part-sustain-eb',
    techniqueId: 'm2_section',
    title: 'M2.3 · 两段连续借用 Eb 调域（12 小节）',
    subtitle: 'Part 1 (1645 保留一级入 Eb) → Part 2 (4536251 不回归，整段维持 Eb 域：Ab | Bb/Ab | Gm | Cm | Fm | Bb | Eb) → 终段回主',
    defaultKeyPc: 0,
    isMinorKey: false,
    defaultBpm: 88,
    defaultTimbre: 'grand_piano',
    suitableStyles: ['Pop', '钢琴曲', 'R&B', 'Jazz'],
    codeRef: 'M2.3 · 跨段保持 +3 半音，终段回归',
    howItWorks:
      '完整演示「不回归维持下一 Part」：Bar 1–4 保留 Cadd9 切入 Eb 域，Bar 4 用 Eb9sus4 直接推入 Part 2（Bar 5–11），整个 Part 2 的 4536251 不跳回 C 调而是继续留在 Eb 域展开，直到 Bar 12 才借 Step 3 G9sus4 回到主调！',
    plainChords: SKELETON_TWO_PART_12,
    coloredChords: [
      { ...SKELETON_TWO_PART_12[0], functionLabel: 'Part 1 · 保留一级 (C 域)', note: 'Part 1 Bar 1 保留主调 Cadd9 定锚' },
      { durationBeats: 4, relRoot: 0, relBass: 0, qualityId: 'm9', roman: 'vim9', functionLabel: 'Part 1 · 切入 Eb 域', category: 'diatonic', highlight: true, harmonyStep: 2, step2Module: 'M2_borrow', modalShiftSemitones: 3, note: 'Part 1 Bar 2 起切入 Eb (+3) 域：Cm9' },
      { durationBeats: 4, relRoot: 8, relBass: 8, qualityId: 'maj9', roman: 'IVmaj9', functionLabel: 'Part 1 · Eb 域 IV', category: 'diatonic', highlight: true, harmonyStep: 2, step2Module: 'M2_borrow', modalShiftSemitones: 3, note: 'Part 1 Eb 域四级 Abmaj9' },
      { durationBeats: 4, relRoot: 3, relBass: 3, qualityId: 'dom9sus4', roman: 'V/IV', functionLabel: '衔接下 Part · 维持 Eb', category: 'secondary_dominant', highlight: true, harmonyStep: 3, modalShiftSemitones: 3, note: 'Step 3 检测到下 Part 维持 Eb 域（首和弦 Ab），自动生成 Eb9sus4 丝滑推入！' },
      { durationBeats: 4, relRoot: 8, relBass: 8, qualityId: 'maj9', roman: 'IVmaj9', functionLabel: 'Part 2 · 延续 Eb 域 IV', category: 'diatonic', highlight: true, harmonyStep: 2, step2Module: 'M2_borrow', modalShiftSemitones: 3, note: '下 Part 不回归！Bar 5 起直接维持 Eb 域走 4536251：Abmaj9' },
      { durationBeats: 4, relRoot: 10, relBass: 8, qualityId: 'add9_paren', roman: 'V(add9)/IV', functionLabel: 'Part 2 · 延续 Eb 域 V/IV', category: 'diatonic', highlight: true, harmonyStep: 2, step2Module: 'M2_borrow', modalShiftSemitones: 3, note: '原 G/F 整体维持在 Eb 域：Bb(add9)/Ab' },
      { durationBeats: 4, relRoot: 7, relBass: 7, qualityId: 'm7', roman: 'iiim7', functionLabel: 'Part 2 · 延续 Eb 域 iii', category: 'diatonic', highlight: true, harmonyStep: 2, step2Module: 'M2_borrow', modalShiftSemitones: 3, note: 'Eb 域三级 Gm7' },
      { durationBeats: 4, relRoot: 0, relBass: 0, qualityId: 'm9', roman: 'vim9', functionLabel: 'Part 2 · 延续 Eb 域 vi', category: 'diatonic', highlight: true, harmonyStep: 2, step2Module: 'M2_borrow', modalShiftSemitones: 3, note: 'Eb 域六级 Cm9' },
      { durationBeats: 4, relRoot: 5, relBass: 5, qualityId: 'm9', roman: 'iim9', functionLabel: 'Part 2 · 延续 Eb 域 ii', category: 'diatonic', highlight: true, harmonyStep: 2, step2Module: 'M2_borrow', modalShiftSemitones: 3, note: 'Eb 域二级 Fm9' },
      { durationBeats: 4, relRoot: 10, relBass: 10, qualityId: 'dom9sus4', roman: 'V9sus4', functionLabel: 'Part 2 · 延续 Eb 域 V', category: 'diatonic', highlight: true, harmonyStep: 2, step2Module: 'M2_borrow', modalShiftSemitones: 3, note: 'Eb 域五级 Bb9sus4' },
      { durationBeats: 4, relRoot: 3, relBass: 3, qualityId: 'maj9', roman: 'Imaj9', functionLabel: 'Part 2 · 延续 Eb 域 I', category: 'diatonic', highlight: true, harmonyStep: 2, step2Module: 'M2_borrow', modalShiftSemitones: 3, note: 'Part 2 稳落 Eb 域主和弦 Ebmaj9' },
      { durationBeats: 4, relRoot: 7, relBass: 7, qualityId: 'dom9sus4', roman: 'V/I', functionLabel: '终段回归连接器 → C', category: 'secondary_dominant', highlight: true, harmonyStep: 3, note: 'Step 3 终段前用 G9sus4 温柔回归主调 C！' },
    ],
  },
  {
    id: 'rule-m2-section-ballad-keep-i-ab',
    techniqueId: 'm2_section',
    title: 'M2.3 · 保留一级 + 互换 Ab (+8) Phrygian 亲戚大调',
    subtitle: 'Bar 1 留 Cadd9 → Bar 2–7 切入 Ab (+8) 域 [Ebsus2 | Fm9 | Cm7 | Dbmaj9 | Abadd9 | Bbm9] → G7sus4 回归',
    defaultKeyPc: 0,
    isMinorKey: false,
    defaultBpm: 80,
    defaultTimbre: 'grand_piano',
    suitableStyles: ['钢琴曲', 'Pop', 'R&B'],
    codeRef: 'M2.3 · C Phrygian → Ab 大调 (+8), keepBar1Tonic=true, Return',
    howItWorks:
      '把同主音 C 弗里吉亚调式的关系大调 Ab(+8) 搬进来：Bar 1 留住 Cadd9，Bar 2 滑进 Ebsus2 → Fm9 → Cm7 → Dbmaj9 → Abadd9，色彩比 Eb 更辽阔、更有电影感！',
    plainChords: SKELETON_BALLAD_WALKDOWN,
    coloredChords: [
      { ...SKELETON_BALLAD_WALKDOWN[0], functionLabel: '保留主调一级 (I)', note: '保留主调 Cadd9 作听觉坐标' },
      { durationBeats: 4, relRoot: 3, relBass: 3, qualityId: 'sus2', roman: 'Vsus2', functionLabel: '调式互换 · Ab 域 V', category: 'diatonic', highlight: true, harmonyStep: 2, step2Module: 'M2_borrow', modalShiftSemitones: 8, note: 'Bar 2 切入 C Phrygian → Ab (+8)：原 Gsus2 → Ebsus2' },
      { durationBeats: 4, relRoot: 5, relBass: 5, qualityId: 'm9', roman: 'vim9', functionLabel: '调式互换 · Ab 域 vi', category: 'diatonic', highlight: true, harmonyStep: 2, step2Module: 'M2_borrow', modalShiftSemitones: 8, note: '原 Am9 → Ab 域六级 Fm9' },
      { durationBeats: 4, relRoot: 0, relBass: 0, qualityId: 'm7', roman: 'iiim7', functionLabel: '调式互换 · Ab 域 iii', category: 'diatonic', highlight: true, harmonyStep: 2, step2Module: 'M2_borrow', modalShiftSemitones: 8, note: '原 Em7 → Ab 域三级 Cm7' },
      { durationBeats: 4, relRoot: 1, relBass: 1, qualityId: 'maj9', roman: 'IVmaj9', functionLabel: '调式互换 · Ab 域 IV', category: 'diatonic', highlight: true, harmonyStep: 2, step2Module: 'M2_borrow', modalShiftSemitones: 8, note: '原 Fmaj9 → Ab 域四级 Dbmaj9（极富电影宽银幕色彩！）' },
      { durationBeats: 4, relRoot: 8, relBass: 8, qualityId: 'add9', roman: 'Iadd9', functionLabel: '调式互换 · Ab 域 I', category: 'diatonic', highlight: true, harmonyStep: 2, step2Module: 'M2_borrow', modalShiftSemitones: 8, note: '原 Cadd9 → Ab 域主和弦 Abadd9' },
      { durationBeats: 4, relRoot: 10, relBass: 10, qualityId: 'm9', roman: 'iim9', functionLabel: '调式互换 · Ab 域 ii', category: 'diatonic', highlight: true, harmonyStep: 2, step2Module: 'M2_borrow', modalShiftSemitones: 8, note: '原 Dm9 → Ab 域二级 Bbm9' },
      { durationBeats: 4, relRoot: 7, relBass: 7, qualityId: 'dom7sus4', roman: 'V/I', functionLabel: '回归连接器 → C', category: 'secondary_dominant', highlight: true, harmonyStep: 3, note: 'Step 3 用 G7sus4 平滑回归主调 Cadd9' },
    ],
  },
  {
    id: 'rule-m2-section-minor-keep-i-fshm',
    techniqueId: 'm2_section',
    title: 'M2.3 · 小调镜像对称：A 小调 → A Ionian → F# 小调 (+9)',
    subtitle: 'Bar 1 留 Am9 → Bar 2–7 切入 F#m (+9) 域 [Dmaj9 | Amaj9 | E9sus4 | F#m9 | Dmaj9 | Amaj9] → E7(b9) 回归',
    defaultKeyPc: 9,
    isMinorKey: true,
    defaultBpm: 84,
    defaultTimbre: 'grand_piano',
    suitableStyles: ['钢琴曲', 'Pop', 'R&B', 'Jazz'],
    codeRef: 'M2.3 Minor Mirror (12-shift)：A Ionian → F# 小调 (+9), keepBar1Tonic=true',
    howItWorks:
      '严格对称的小调路径：先找同主音大调（A Ionian），再取其关系小调（F# 小调，即 +9 = 12 - 3）！Bar 1 保留小主 Am9，Bar 2 豁然亮进 Dmaj9 → Amaj9 → E9sus4 → F#m9，暗中透亮极有史诗感！',
    plainChords: SKELETON_MINOR_1637_X2,
    coloredChords: [
      { ...SKELETON_MINOR_1637_X2[0], functionLabel: '保留小调一级 (i)', note: '保留小调主和弦 Am9 作坐标' },
      { durationBeats: 4, relRoot: 5, relBass: 5, qualityId: 'maj9', roman: 'bVImaj9', functionLabel: '调式互换 · F#m 域 bVI', category: 'diatonic', highlight: true, harmonyStep: 2, step2Module: 'M2_borrow', modalShiftSemitones: 9, note: '切入 A Ionian → F#m (+9)：原 Fmaj9 亮化为 Dmaj9（多利亚大四感！）' },
      { durationBeats: 4, relRoot: 0, relBass: 0, qualityId: 'maj9', roman: 'bIIImaj9', functionLabel: '调式互换 · F#m 域 bIII', category: 'diatonic', highlight: true, harmonyStep: 2, step2Module: 'M2_borrow', modalShiftSemitones: 9, note: '原 Cmaj9 → F#m 域降三 Amaj9（同主音大调豁然开朗！）' },
      { durationBeats: 4, relRoot: 7, relBass: 7, qualityId: 'dom9sus4', roman: 'bVII9sus4', functionLabel: '调式互换 · F#m 域 bVII', category: 'diatonic', highlight: true, harmonyStep: 2, step2Module: 'M2_borrow', modalShiftSemitones: 9, note: '原 G9sus4 → F#m 域降七 E9sus4' },
      { durationBeats: 4, relRoot: 9, relBass: 9, qualityId: 'm9', roman: 'im9', functionLabel: '调式互换 · F#m 域 i', category: 'diatonic', highlight: true, harmonyStep: 2, step2Module: 'M2_borrow', modalShiftSemitones: 9, note: '第二遍落在 F#m 域小主 F#m9（贴纸功能 T）' },
      { durationBeats: 4, relRoot: 5, relBass: 5, qualityId: 'maj9', roman: 'bVImaj9', functionLabel: '调式互换 · F#m 域 bVI', category: 'diatonic', highlight: true, harmonyStep: 2, step2Module: 'M2_borrow', modalShiftSemitones: 9, note: '延续 F#m 域 Dmaj9' },
      { durationBeats: 4, relRoot: 0, relBass: 0, qualityId: 'maj9', roman: 'bIIImaj9', functionLabel: '调式互换 · F#m 域 bIII', category: 'diatonic', highlight: true, harmonyStep: 2, step2Module: 'M2_borrow', modalShiftSemitones: 9, note: '延续 F#m 域 Amaj9' },
      { durationBeats: 4, relRoot: 7, relBass: 7, qualityId: 'dom7b9', roman: 'V/i', functionLabel: '回归连接器 → Am', category: 'secondary_dominant', highlight: true, harmonyStep: 3, note: 'Step 3 用强导音 E7(b9) 丝滑拉回主调 Am9' },
    ],
  },
  {
    id: 'rule-m2-section-4536251-whole-eb',
    techniqueId: 'm2_section',
    title: 'M2.3 · 4536251（非一级起手）整段互换 Eb (+3) 后回归',
    subtitle: '四级开头的 4536251 整段切入 Eb 域 [Ab | Bb/Ab | Gm | Cm | Fm | Bb | Eb] → Bar 8 C7/E 回归 Fmaj9',
    defaultKeyPc: 0,
    isMinorKey: false,
    defaultBpm: 88,
    defaultTimbre: 'rhodes_ep',
    suitableStyles: ['R&B', 'Pop', '钢琴曲', 'Jazz'],
    codeRef: 'M2.3 · 非一级起手 keepBar1Tonic=false → 整段移至 Eb (+3) + Step 3 回归',
    howItWorks:
      '当段落骨架不是一级起手（如 4536251 从 IV 开始），M2.3 直接整段切换至 Eb (+3) 域，Bar 8 经 Step 3 C7/E（E→F 半音低音）无比自然地滑回主调 4536251 的 Fmaj9！',
    plainChords: SKELETON_4536251,
    coloredChords: [
      { durationBeats: 4, relRoot: 8, relBass: 8, qualityId: 'maj9', roman: 'IVmaj9', functionLabel: '调式互换 · Eb 域 IV', category: 'diatonic', highlight: true, harmonyStep: 2, step2Module: 'M2_borrow', modalShiftSemitones: 3, note: '非一级起手：Bar 1 起整段切入 Eb (+3) 域 Abmaj9' },
      { durationBeats: 4, relRoot: 10, relBass: 8, qualityId: 'add9_paren', roman: 'V(add9)/IV', functionLabel: '调式互换 · Eb 域 V/IV', category: 'diatonic', highlight: true, harmonyStep: 2, step2Module: 'M2_borrow', modalShiftSemitones: 3, note: '原 G(add9)/F → Bb(add9)/Ab（保留持续低音线）' },
      { durationBeats: 4, relRoot: 7, relBass: 7, qualityId: 'm7', roman: 'iiim7', functionLabel: '调式互换 · Eb 域 iii', category: 'diatonic', highlight: true, harmonyStep: 2, step2Module: 'M2_borrow', modalShiftSemitones: 3, note: '原 Em7 → Gm7' },
      { durationBeats: 4, relRoot: 0, relBass: 0, qualityId: 'm9', roman: 'vim9', functionLabel: '调式互换 · Eb 域 vi', category: 'diatonic', highlight: true, harmonyStep: 2, step2Module: 'M2_borrow', modalShiftSemitones: 3, note: '原 Am9 → Cm9（与主调同主音呼应！）' },
      { durationBeats: 4, relRoot: 5, relBass: 5, qualityId: 'm9', roman: 'iim9', functionLabel: '调式互换 · Eb 域 ii', category: 'diatonic', highlight: true, harmonyStep: 2, step2Module: 'M2_borrow', modalShiftSemitones: 3, note: '原 Dm9 → Fm9' },
      { durationBeats: 4, relRoot: 10, relBass: 10, qualityId: 'dom9sus4', roman: 'V9sus4', functionLabel: '调式互换 · Eb 域 V', category: 'diatonic', highlight: true, harmonyStep: 2, step2Module: 'M2_borrow', modalShiftSemitones: 3, note: '原 G9sus4 → Bb9sus4' },
      { durationBeats: 4, relRoot: 3, relBass: 3, qualityId: 'maj9', roman: 'Imaj9', functionLabel: '调式互换 · Eb 域 I', category: 'diatonic', highlight: true, harmonyStep: 2, step2Module: 'M2_borrow', modalShiftSemitones: 3, note: '落入 Eb 域主和弦 Ebmaj9' },
      { durationBeats: 4, relRoot: 0, relBass: 4, qualityId: 'dom7', roman: 'V/IV', functionLabel: '回归连接器 → F', category: 'secondary_dominant', highlight: true, harmonyStep: 3, note: 'Step 3 回归连接器：C7/E 以 E→F 低音半音滑回主调 Fmaj9！' },
    ],
  },

  // ==================== TAB 2: M2 大调同主音借用单规则拆听 ====================
  {
    id: 'rule-m2-backdoor-8beat',
    techniqueId: 'm2_borrow_major',
    title: 'M2.1 · 两整小节从容后门（Fm9 | Bb13 → Cmaj9）',
    subtitle: '4536251 Bar 5–6：Dm9 | G9sus4 → [Fm9 (4拍) | Bb13 (4拍)] → Cmaj9',
    defaultKeyPc: 0,
    isMinorKey: false,
    defaultBpm: 86,
    defaultTimbre: 'rhodes_ep',
    suitableStyles: ['R&B', 'Jazz'],
    codeRef: 'Step 2A · M2-B kind === 1 (style=1/2)',
    howItWorks:
      '对比旧版把 4 拍硬劈成 2+2 赶工，V3 把连续的 ii(4拍)|V(4拍) 作为同功能 S|D 整体借换为 8 拍舒展后门 Fm9(4拍) | Bb13(4拍)，呼吸感立刻对标库内名谱 rnb_backdoor_answer_8。',
    plainChords: SKELETON_4536251,
    coloredChords: [
      SKELETON_4536251[0],
      SKELETON_4536251[1],
      SKELETON_4536251[2],
      SKELETON_4536251[3],
      { durationBeats: 4, relRoot: 5, relBass: 5, qualityId: 'm9', roman: 'iv9', functionLabel: 'R&B 整拍后门前置', category: 'modal_interchange', highlight: true, harmonyStep: 2, step2Module: 'M2_borrow', note: '整 4 拍 Fm9 替代 Dm9（S → S\' 功能等价），贴 parallel minor iv' },
      { durationBeats: 4, relRoot: 10, relBass: 10, qualityId: 'full_dom13', roman: 'bVII13', functionLabel: 'R&B 整拍后门借用', category: 'modal_interchange', highlight: true, harmonyStep: 2, step2Module: 'M2_borrow', note: '整 4 拍 Bb13 温暖滑回 Cmaj9，贴 backdoor_dominant + 需解决' },
      SKELETON_4536251[6],
      SKELETON_4536251[7],
    ],
  },
  {
    id: 'rule-m2-piano-minor-iiv',
    techniqueId: 'm2_borrow_major',
    title: 'M2.1 · 钢琴曲成对小二五（Dm7(b5) | G7(b9) → Cmaj9）',
    subtitle: '4536251 Bar 5–6：Dm9 | G9sus4 → [Dm7(b5) (4拍) | G7(b9) (4拍)] → Cmaj9',
    defaultKeyPc: 0,
    isMinorKey: false,
    defaultBpm: 80,
    defaultTimbre: 'grand_piano',
    suitableStyles: ['钢琴曲', 'Jazz (30%)'],
    codeRef: 'Step 2A · M2-C kind === 1 (style=4 / style=1)',
    howItWorks:
      '如果单把 Dm9 改成 Dm7(b5) 却留着 G9sus4，Ab 会直接撞上 G9 的还原 A；V3 成对替换成 Dm7(b5) | G7(b9)，让降六音 Ab 连贯走过两整小节再半音叹息落入 Cmaj9 的 G！',
    plainChords: SKELETON_4536251,
    coloredChords: [
      SKELETON_4536251[0],
      SKELETON_4536251[1],
      SKELETON_4536251[2],
      SKELETON_4536251[3],
      { durationBeats: 4, relRoot: 2, relBass: 2, qualityId: 'm7b5', roman: 'iim7b5', functionLabel: '抒情小调二级借用', category: 'modal_interchange', highlight: true, harmonyStep: 2, step2Module: 'M2_borrow', note: '引入降六音 Ab，制造细腻微酸涩铺垫' },
      { durationBeats: 4, relRoot: 7, relBass: 7, qualityId: 'dom7b9', roman: 'V7(b9)', functionLabel: '抒情降九属解决', category: 'modal_interchange', highlight: true, harmonyStep: 2, step2Module: 'M2_borrow', note: '延续同一个 Ab 音（G7 的 b9），半音滑进 Cmaj9 五音 G' },
      SKELETON_4536251[6],
      SKELETON_4536251[7],
    ],
  },
  {
    id: 'rule-m2-paired-iv-sigh',
    techniqueId: 'm2_borrow_major',
    title: 'M2.1 · 成对小四级叹息（必须有前置 IV 才接 iv → I）',
    subtitle: 'Bar 5 为 Fmaj9 时触发：Fmaj9 (4拍) → [Fm6(9) (4拍)] → Cmaj9',
    defaultKeyPc: 0,
    isMinorKey: false,
    defaultBpm: 82,
    defaultTimbre: 'grand_piano',
    suitableStyles: ['Pop', '钢琴曲', 'Lo-Fi'],
    codeRef: 'Step 2A · M2-A kind === 10 / kind === 2 (需前置 IV)',
    howItWorks:
      'V3 严格要求小四级必须承接大四级（IV→iv→I）：当 Bar 5 是 Fmaj9（如 1645 或 4536451），Bar 6 整拍换成 Fm6(9)，大三度 A → 小三度 Ab → 属音 G 三音半音下行极度温柔自然。',
    plainChords: SKELETON_4536451,
    coloredChords: [
      SKELETON_4536451[0],
      SKELETON_4536451[1],
      SKELETON_4536451[2],
      SKELETON_4536451[3],
      SKELETON_4536451[4],
      { durationBeats: 4, relRoot: 5, relBass: 5, qualityId: 'm6_9', roman: 'iv6(9)', functionLabel: '成对小四级叹息', category: 'modal_interchange', highlight: true, harmonyStep: 2, step2Module: 'M2_borrow', note: '前面有 Fmaj9 铺垫，内声部走出 A → Ab → G 经典半音叹息线' },
      SKELETON_4536451[6],
      SKELETON_4536451[7],
    ],
  },
  {
    id: 'rule-m2-clean-bvi',
    techniqueId: 'm2_borrow_major',
    title: 'M2.1 · 清澈降六级借用（vi → bVImaj9，去掉刺耳 #11）',
    subtitle: '4536251 Bar 4：Am9 → [Abmaj9 (4拍)]（Pop / Lo-Fi 禁用）',
    defaultKeyPc: 0,
    isMinorKey: false,
    defaultBpm: 82,
    defaultTimbre: 'grand_piano',
    suitableStyles: ['Jazz', 'R&B', '钢琴曲（Pop 禁用）'],
    codeRef: 'Step 2A · M2-C kind === 5 (洁净 maj9, prev !== ii)',
    howItWorks:
      '旧版用尖锐的 Abmaj7(#11) 太刺耳，V3 改为清澈宽广的 Abmaj9（仅 Jazz/R&B/钢琴曲启用，且守卫前面绝不能是 Dm 防三全音硬跳）。',
    plainChords: SKELETON_4536251,
    coloredChords: [
      SKELETON_4536251[0],
      SKELETON_4536251[1],
      SKELETON_4536251[2],
      { durationBeats: 4, relRoot: 8, relBass: 8, qualityId: 'maj9', roman: 'bVImaj9', functionLabel: '降六级宽广借用', category: 'modal_interchange', highlight: true, harmonyStep: 2, step2Module: 'M2_borrow', note: '清澈宽银幕 Abmaj9 替代 Am9，贴 parallel minor bVI' },
      SKELETON_4536251[4],
      SKELETON_4536251[5],
      SKELETON_4536251[6],
      SKELETON_4536251[7],
    ],
  },

  // ==================== TAB 3: M1 离调 2-5-1 与单副属 ====================
  {
    id: 'rule-m1-clean-fullbar-v',
    techniqueId: 'm1_tonicize_4536251',
    title: 'M1-A · 自然五度整拍纯净副属（Em7 → E7 → Am9）',
    subtitle: '4536251 Bar 3：整 4 拍纯净 E7（低音 F → E → A，无 b13/b9、不乱劈 2+2）',
    defaultKeyPc: 0,
    isMinorKey: false,
    defaultBpm: 88,
    defaultTimbre: 'grand_piano',
    suitableStyles: ['Pop', '钢琴曲', 'R&B (E7alt)', 'Lo-Fi (E7(b13))'],
    codeRef: 'Step 2B · M1-A naturalFifth && placement === 0',
    howItWorks:
      'Em7 根音 E 本来就在 Am9 上方纯五度：直接整小节（4 拍）转为纯净 E7，既不破坏 4 拍一换的抒情呼吸，又让低音走出丝滑的 F → E → A，并自动贴上「局部调 → A (小调·链长 2)」。',
    plainChords: SKELETON_4536251,
    coloredChords: [
      SKELETON_4536251[0],
      SKELETON_4536251[1],
      { durationBeats: 4, relRoot: 4, relBass: 4, qualityId: 'dom7', roman: 'V/vi', functionLabel: '离调整拍纯净副属', category: 'secondary_dominant', highlight: true, harmonyStep: 2, step2Module: 'M1_tonicize', note: '整 4 拍纯净 E7 推向 Am9（自动贴局部调中心 A，链长 2）' },
      SKELETON_4536251[3],
      SKELETON_4536251[4],
      SKELETON_4536251[5],
      SKELETON_4536251[6],
      SKELETON_4536251[7],
    ],
  },
  {
    id: 'rule-m1-first-inv-gated',
    techniqueId: 'm1_tonicize_4536251',
    title: 'M1-A · 一转导音低音门禁（G → G# → A 半音顺接才放行）',
    subtitle: '当 Bar 2 为原位 G9sus4 时放行 E7/G#：低音 G → G# → A 丝滑半音爬升',
    defaultKeyPc: 0,
    isMinorKey: false,
    defaultBpm: 80,
    defaultTimbre: 'grand_piano',
    suitableStyles: ['钢琴曲专属（需前低音距导音 <= 2 半音）'],
    codeRef: 'Step 2B · allows1stInvBass(stepDist <= 2)',
    howItWorks:
      '在原版 G/F 后，F→G# 是 3 半音增二度硬跳会被自动拦掉；而当 Bar 2 是原位 G（低音 G）时，G→G# 仅 1 半音，门禁放行纯净 E7/G#（大调绝不加刺耳 b9），低音走 G→G#→A 极度歌唱！',
    plainChords: SKELETON_4536251_ROOTPOS_BAR2,
    coloredChords: [
      SKELETON_4536251_ROOTPOS_BAR2[0],
      SKELETON_4536251_ROOTPOS_BAR2[1],
      { durationBeats: 4, relRoot: 4, relBass: 8, qualityId: 'dom7', roman: 'V/vi (1转)', functionLabel: '一转导音低音副属', category: 'secondary_dominant', highlight: true, harmonyStep: 2, step2Module: 'M1_tonicize', note: '前低音 G 距 G# 仅 1 半音 → 放行纯净 E7/G#，低音 G → G# → A！' },
      SKELETON_4536251_ROOTPOS_BAR2[3],
      SKELETON_4536251_ROOTPOS_BAR2[4],
      SKELETON_4536251_ROOTPOS_BAR2[5],
      SKELETON_4536251_ROOTPOS_BAR2[6],
      SKELETON_4536251_ROOTPOS_BAR2[7],
    ],
  },
  {
    id: 'rule-m1-stepwise-iiv',
    techniqueId: 'm1_tonicize_4536251',
    title: 'M1-B · 顺低音线离调 2-5-1（C → Bm7(b5) - E7 → Am）',
    subtitle: '仅当低音级进下行切入（1~2 半音）才拆 ii/X → V/X，彻底消灭三全音硬跳',
    defaultKeyPc: 0,
    isMinorKey: false,
    defaultBpm: 88,
    defaultTimbre: 'rhodes_ep',
    suitableStyles: ['Jazz', 'R&B（Pop/钢琴极克制，Lo-Fi 禁用）'],
    codeRef: 'Step 2B · M1-B placement === 2 (dDown === 1 || 2)',
    howItWorks:
      '非爵士风格严格校验低音下行级进：例如 Bar 1 Cadd9（低音 C）后 Bar 2 拆成 Bm7(b5) → E7(#9) 落向 Bar 3 Am9，低音走 C → B → E → A，且自动贴齐副属链长 3（ii-V-I 砖块）！',
    plainChords: SKELETON_BALLAD_WALKDOWN,
    coloredChords: [
      SKELETON_BALLAD_WALKDOWN[0],
      { durationBeats: 2, relRoot: 11, relBass: 11, qualityId: 'm7b5', roman: 'ii/vi', functionLabel: '顺低音小二五前置', category: 'passing_chromatic', highlight: true, harmonyStep: 2, step2Module: 'M1_tonicize', note: '低音 C → B 半音下行切入 Bm7(b5)，自动贴 secondary_ii_v → A' },
      { durationBeats: 2, relRoot: 4, relBass: 4, qualityId: 'dom7_sh9', roman: 'V/vi', functionLabel: '顺低音小二五属解决', category: 'secondary_dominant', highlight: true, harmonyStep: 2, step2Module: 'M1_tonicize', note: 'E7(#9) 解决至 Am9，自动升级为副属链长 3（ii-V-I）！' },
      SKELETON_BALLAD_WALKDOWN[2],
      SKELETON_BALLAD_WALKDOWN[3],
      SKELETON_BALLAD_WALKDOWN[4],
      SKELETON_BALLAD_WALKDOWN[5],
      SKELETON_BALLAD_WALKDOWN[6],
      SKELETON_BALLAD_WALKDOWN[7],
    ],
  },
  {
    id: 'rule-m1-jazz-subv7',
    techniqueId: 'm1_tonicize_4536251',
    title: 'M1-C · 爵士专属三全音替代（subV7 半音下行滑入）',
    subtitle: '4536251 Bar 6：Dm9 | [Db13 (4拍)] → Cmaj9（Pop / 钢琴曲 / Lo-Fi 已彻底移除）',
    defaultKeyPc: 0,
    isMinorKey: false,
    defaultBpm: 98,
    defaultTimbre: 'rhodes_ep',
    suitableStyles: ['Jazz 主力', 'R&B 极少 (≤10%)'],
    codeRef: 'Step 2B · M1-C placement === 3 (Jazz/R&B 专属)',
    howItWorks:
      '三全音替代已彻底从 Pop/钢琴曲/Lo-Fi 移除，只留在纯正爵士与极少 R&B 中：用 Db13 替代 G7，低音走 D → Db → C 半音滑行，并贴上 chromatic_color + 局部中心 C。',
    plainChords: SKELETON_4536251,
    coloredChords: [
      SKELETON_4536251[0],
      SKELETON_4536251[1],
      SKELETON_4536251[2],
      SKELETON_4536251[3],
      SKELETON_4536251[4],
      { durationBeats: 4, relRoot: 1, relBass: 1, qualityId: 'full_dom13', roman: 'subV7', functionLabel: '三全音替代滑入主', category: 'secondary_dominant', highlight: true, harmonyStep: 2, step2Module: 'M1_tonicize', note: '低音 D → Db → C 半音丝滑回主，贴 tritone substitution → C' },
      SKELETON_4536251[6],
      SKELETON_4536251[7],
    ],
  },

  // M3: the second bar is the seam, the last two bars belong to the next phrase.
  songExcerpt(86, 17, '借调段回到副歌', '听第二小节的第三拍。B 保留原和弦两拍，再插入属十三副属和弦平稳引出下一段副歌。', 'm3_passing_and_step3'),
  songExcerpt(42, 31, '钢琴曲的跨调域连接', '第二小节先保留原小九和弦两拍，后半加入纯净副属和弦引向关系小调。比较两版进入第三小节时的走向。', 'm3_passing_and_step3'),
  songExcerpt(3, 7, '保留跨调域的共同音', '两版都保留原谱。听第二、三小节之间跨越调域的自然过渡。', 'm3_passing_and_step3'),
  songExcerpt(101, 11, 'R&B 的后门终止', 'B 在第二小节用小四级九和弦起步，经降七级属十三进入副歌。', 'm3_passing_and_step3'),
  songExcerpt(462, 3, 'R&B 前奏的属踏板', '听 B 的第二小节。贝斯保持五级，上方两个和弦各占两拍，再落到主歌的小主和弦。', 'm3_passing_and_step3'),
  songExcerpt(60, 11, '钢琴曲的降六、降七上行', 'A 留在原和弦。B 从第二小节开始用降六级和降七级逐级上行，第三小节落到小主和弦。', 'm3_passing_and_step3'),
  songExcerpt(9, 3, '属悬留解决', '留意第二小节的属低音。上方的挂四落到三音，再进入第三小节的主和弦。', 'm3_passing_and_step3'),
  songExcerpt(223, 3, '小调属踏板', '比较第二小节的两半。低音保持在五级，上方由小四级转为带降九音的属七。', 'm3_passing_and_step3'),
  songExcerpt(2749, 19, '后门进行回主', '第二小节借用小四级九和弦，再经降七级属十三回到大调主和弦。', 'm3_passing_and_step3'),
  songExcerpt(71, 3, '降六、降七上行', '听第二小节的两个大和弦逐级抬升，第三小节落到小主和弦。', 'm3_passing_and_step3'),
  songExcerpt(13, 11, '半音低音进入新段', '打开贝斯。第二小节的低音升高半音，下一小节再升半音。谱面上的减七和弦与前一个属十三和弦有三个共同音。', 'm3_passing_and_step3'),
  songExcerpt(8, 7, '保留和弦，低音下行', '第二小节的和弦音保持不变。后两拍换成七音作低音，再向下走到下一段。', 'm3_passing_and_step3'),
  songExcerpt(176, 23, '重复尾的整小节属化', '前两小节根音相同。第二小节改成属七，引出下一段四级和弦，整曲调性保持不变。', 'm3_passing_and_step3'),
  songExcerpt(2, 43, '保留原谱的同根转色', '这里两版相同。前句与下一段同根衔接，直接保留原谱的色彩过渡。', 'm3_passing_and_step3'),
  {
    id: 'rule-m3-walkdown-safe',
    techniqueId: 'm3_passing_and_step3',
    title: 'M3-B · 安全下行斜杠低音（Vsus2 → G(add9)/B，绝不撞 sus4）',
    subtitle: 'pop_8_ballad_arc Bar 2：Cadd9 | [G(add9)/B] | Am9（低音 C → B → A）',
    defaultKeyPc: 0,
    isMinorKey: false,
    defaultBpm: 88,
    defaultTimbre: 'grand_piano',
    suitableStyles: ['Pop', '钢琴曲', 'R&B'],
    codeRef: 'Step 2C · M3-B Safe Walkdown (独立经过配额)',
    howItWorks:
      '不改和声大骨架，只用第一转位把低音连成丝滑下行线 C→B→A；遇到 Vsus2 自动转为纯净 G(add9)/B，若遇到 sus4 则严格跳过，绝不硬塞大三度低音制造小九度碰撞！',
    plainChords: SKELETON_BALLAD_WALKDOWN,
    coloredChords: [
      SKELETON_BALLAD_WALKDOWN[0],
      { durationBeats: 4, relRoot: 7, relBass: 11, qualityId: 'add9_paren', roman: 'V/3', functionLabel: '经过斜杠低音下行', category: 'diatonic', highlight: true, harmonyStep: 2, step2Module: 'M3_passing', note: '低音走出 C → B → A 歌唱下行线，零功能破坏、零 sus4 冲突' },
      SKELETON_BALLAD_WALKDOWN[2],
      SKELETON_BALLAD_WALKDOWN[3],
      SKELETON_BALLAD_WALKDOWN[4],
      SKELETON_BALLAD_WALKDOWN[5],
      SKELETON_BALLAD_WALKDOWN[6],
      SKELETON_BALLAD_WALKDOWN[7],
    ],
  },
  {
    id: 'rule-m3-passing-dim7',
    techniqueId: 'm3_passing_and_step3',
    title: 'M3-A · 上行半音经过减七（IV → #iv°7 → V）',
    subtitle: 'Bar 2 原位时触发：Fmaj9 (2拍) → [F#dim7 (2拍)] → G9sus4（Lo-Fi 禁用）',
    defaultKeyPc: 0,
    isMinorKey: false,
    defaultBpm: 84,
    defaultTimbre: 'grand_piano',
    suitableStyles: ['R&B', 'Jazz', '钢琴曲', 'Pop（Lo-Fi 禁用）'],
    codeRef: 'Step 2C · M3-A Passing Dim7 (独立轻配额)',
    howItWorks:
      '与离调/借用彻底分家，仅在前后原位低音且全音上行（如 F→G）时轻插 F#dim7 润滑低音爬坡线；遇到斜杠和弦（如 G/F）或 Lo-Fi 风格自动禁用。',
    plainChords: SKELETON_4536251_ROOTPOS_BAR2,
    coloredChords: [
      { durationBeats: 2, relRoot: 5, relBass: 5, qualityId: 'maj9', roman: 'IVmaj9', functionLabel: '前半拍下属', category: 'diatonic' },
      { durationBeats: 2, relRoot: 6, relBass: 6, qualityId: 'dim7', roman: '#dim7→', functionLabel: '经过减七桥接', category: 'passing_chromatic', highlight: true, harmonyStep: 2, step2Module: 'M3_passing', note: '低音 F → F# → G 半音上行润滑（归属独立 M3 经过模块）' },
      SKELETON_4536251_ROOTPOS_BAR2[1],
      SKELETON_4536251_ROOTPOS_BAR2[2],
      SKELETON_4536251_ROOTPOS_BAR2[3],
      SKELETON_4536251_ROOTPOS_BAR2[4],
      SKELETON_4536251_ROOTPOS_BAR2[5],
      SKELETON_4536251_ROOTPOS_BAR2[6],
      SKELETON_4536251_ROOTPOS_BAR2[7],
    ],
  },
  {
    id: 'rule-step3-bar8-c7e',
    techniqueId: 'm3_passing_and_step3',
    title: '4536251 末小节保留转位',
    subtitle: '第 8 小节 Cmaj9/E → C7/E，接回 Fmaj9',
    defaultKeyPc: 0,
    isMinorKey: false,
    defaultBpm: 88,
    defaultTimbre: 'grand_piano',
    suitableStyles: ['Pop', '钢琴曲'],
    codeRef: 'M3 · 同根属化',
    howItWorks:
      '第 8 小节沿用原谱的 E 低音，后两拍由 M1 提供 C7/E。循环时听 E 怎样上行半音回到 F。',
    plainChords: SKELETON_4536251,
    coloredChords: [
      SKELETON_4536251[0],
      SKELETON_4536251[1],
      SKELETON_4536251[2],
      SKELETON_4536251[3],
      SKELETON_4536251[4],
      SKELETON_4536251[5],
      SKELETON_4536251[6],
      { ...SKELETON_4536251[7], durationBeats: 2 },
      { durationBeats: 2, relRoot: 0, relBass: 4, qualityId: 'dom7', roman: 'V/IV (1转)', functionLabel: '同根属化', category: 'secondary_dominant', highlight: true, harmonyStep: 3, note: '后两拍由 C7/E 引向下一遍的 Fmaj9。' },
    ],
  },

  // ==================== TAB 5: M2-D 小调专属借亮规则 ====================
  {
    id: 'rule-minor-warm-ivmaj9',
    techniqueId: 'm2_borrow_minor',
    title: 'M2.1 · Pop / 钢琴曲清澈借亮（iv → IVmaj9 + V7）',
    subtitle: 'A 小调：Bar 2 Dm9 → [Dmaj9 (4拍)] · Bar 7 Em7 → [E7(b9)] → Am9',
    defaultKeyPc: 9,
    isMinorKey: true,
    defaultBpm: 82,
    defaultTimbre: 'grand_piano',
    suitableStyles: ['Pop', '钢琴曲小调曲目'],
    codeRef: 'M2 · IVmaj9 + M1 · V7',
    howItWorks:
      'Pop 和抒情钢琴曲在小调里不用带蓝调属七味的 D9，而是借用同主大调清澈温暖的 Dmaj9（贴 parallel major IV），尾拍用和声小调强导音回归 Am9。',
    plainChords: SKELETON_MINOR_8,
    coloredChords: [
      SKELETON_MINOR_8[0],
      { durationBeats: 4, relRoot: 5, relBass: 5, qualityId: 'maj9', roman: 'IVmaj9', functionLabel: '同主大调温暖大四', category: 'modal_interchange', highlight: true, harmonyStep: 2, step2Module: 'M2_borrow', note: 'Pop/钢琴曲专属清澈借亮 Dmaj9，贴 parallel major IV' },
      SKELETON_MINOR_8[2],
      SKELETON_MINOR_8[3],
      SKELETON_MINOR_8[4],
      SKELETON_MINOR_8[5],
      { durationBeats: 4, relRoot: 7, relBass: 7, qualityId: 'dom7b9', roman: 'V7(b9)', functionLabel: '小调导音终止', category: 'diatonic', highlight: true, harmonyStep: 2, step2Module: 'M1_tonicize', note: 'M1 将自然小调五级引向小主和弦' },
      SKELETON_MINOR_8[7],
    ],
  },
  {
    id: 'rule-minor-dorian-neapolitan',
    techniqueId: 'm2_borrow_minor',
    title: '两种借用的独立谱例 · IV13 与 bIImaj7(#11)',
    subtitle: 'A 小调：Bar 2 Dm9 → [D13 Dorian] · Bar 6 Dm9 → [Bbmaj7#11] → Em7',
    defaultKeyPc: 9,
    isMinorKey: true,
    defaultBpm: 86,
    defaultTimbre: 'rhodes_ep',
    suitableStyles: ['Jazz', 'R&B', 'Lo-Fi (IV9)'],
    codeRef: 'Step 2A · M2-D kind === 11 (dorian IV) & kind === 13 (phrygian bII)',
    howItWorks:
      '这条手写谱例把两种来源放在一起比较。第 2 小节用多利亚的 D13 提亮，第 6 小节用弗里几亚的 Bbmaj7(#11) 引向五级。整曲自动生成时，同段只选一种借用来源。',
    plainChords: SKELETON_MINOR_8,
    coloredChords: [
      SKELETON_MINOR_8[0],
      { durationBeats: 4, relRoot: 5, relBass: 5, qualityId: 'full_dom13', roman: 'IV13 (Dorian)', functionLabel: '小调多利亚借亮', category: 'modal_interchange', highlight: true, harmonyStep: 2, step2Module: 'M2_borrow', note: 'Dorian D13 提亮，贴 dorian IV' },
      SKELETON_MINOR_8[2],
      SKELETON_MINOR_8[3],
      SKELETON_MINOR_8[4],
      { durationBeats: 4, relRoot: 1, relBass: 1, qualityId: 'maj7_sh11', roman: 'bIImaj7#11', functionLabel: '那不勒斯降二级借用', category: 'modal_interchange', highlight: true, harmonyStep: 2, step2Module: 'M2_borrow', note: '弗里几亚 Bbmaj7(#11) 引向五级，贴 phrygian bII' },
      SKELETON_MINOR_8[6],
      SKELETON_MINOR_8[7],
    ],
  },
];

function renderChordsToLabProgression(
  chords: ChordEvent[],
  keyRootPc: number,
  tempoBpm: number,
  timbre: HarmonyLabTimbreId,
  bassEnabled: boolean,
  minor: boolean
): ProgressionResult {
  const rawBass: BassNoteEvent[] = [];
  const pedals: SustainPedalEvent[] = [];

  let totalBeats = 0;
  for (const [index, ch] of chords.entries()) {
    const dur = ch.durationBeats;
    const isHl = ch.harmonyStep === 2 || ch.harmonyStep === 3;
    const start = ch.beatStart;
    totalBeats = Math.max(totalBeats, start + dur);

    pedals.push({
      startBeat: start + 0.03,
      endBeat: start + Math.max(0.22, dur - 0.08),
      chordId: ch.id,
      depth: timbre === 'grand_piano' ? 64 : 24,
    });

    if (bassEnabled) {
      let bassRoot = 36 + ch.bassPc;
      if (bassRoot > 46) bassRoot -= 12;
      rawBass.push({
        id: `${ch.id}-b-0`,
        chordId: ch.id,
        midi: lineBassMidi(chords, index, 33, 47) ?? bassRoot,
        startBeat: start,
        durationBeats: Math.max(0.35, dur - 0.12),
        velocity: isHl ? 82 : 76,
        role: 'root',
        intent: 'anchor',
      });
    }
  }

  const cleanBass = closeNoteGates(rawBass, () => 0, totalBeats, 1, tempoBpm);
  const totalBars = Math.max(1, Math.ceil(totalBeats / 4));

  const config: GeneratorConfig = {
    template: '4536251',
    groove: timbre === 'grand_piano' ? 'pianosong' : 'rnb_halftime',
    auditionTexture: 'groove_comp',
    keyRootPc,
    tempoBpm,
    secondaryDominantProb: 0.3,
    modalInterchangeProb: 0.3,
    rhythmicDisplacement: false,
    drumsEnabled: false,
    drumFillEnabled: false,
    bassMode: bassEnabled ? 'on' : 'off',
    padEnabled: false,
    seed: 202604,
  };

  const comp = renderAfeComp(config, chords, cleanBass, new Set(), minor);
  const cleanNotes = closeNoteGates(performComp(comp.notes, beat => beat, tempoBpm), n => n.midi, totalBeats, 1, tempoBpm);
  const step2PassingCount = chords.filter(c => c.step2Module === 'M3_passing').length;
  const step2TonicizeCount = chords.filter(c => c.step2Module === 'M1_tonicize').length;
  const step3ConnectorCount = chords.filter((c) => c.harmonyStep === 3).length;

  return {
    config,
    chords,
    notes: cleanNotes,
    compPatterns: comp.patterns,
    drumProgram: 0,
    bassNotes: cleanBass,
    bassTimbre: timbre === 'grand_piano' ? 'upright_acoustic' : 'fretless',
    pianoProgram: timbre === 'grand_piano' ? 0 : 4,
    bassProgram: timbre === 'grand_piano' ? 32 : 35,
    activeBassEnabled: bassEnabled,
    padNotes: [],
    padCcEvents: [],
    padProgram: 89,
    padModeLabel: '已断开',
    activePadEnabled: false,
    drums: [],
    fillBars: [],
    pedals,
    totalBeats,
    totalBars,
    stats: {
      totalChords: chords.length,
      secondaryDominantCount: chords.filter((c) => c.category === 'secondary_dominant' || c.category === 'passing_chromatic').length,
      modalInterchangeCount: chords.filter((c) => c.category === 'modal_interchange').length,
      averageVoiceLeadMovement: comp.averageVoiceLeadMovement,
      step1BaseCount: chords.filter(c => c.harmonyStep === 1).length,
      step1AuthoredColorCount: 0,
      ...countBorrowedSlots(chords),
      step2TonicizeCount,
      step2PassingCount,
      step3ConnectorCount,
    },
  };
}

export interface BuildLabProgressionOptions {
  example: HarmonyLabExample;
  variant: 'plain' | 'colored';
  keyRootPc: number;
  tempoBpm: number;
  timbre: HarmonyLabTimbreId;
  bassEnabled: boolean;
}

// The hand-written lessons have no generated blueprints. Only the marked
// ii/V and V/subV examples supply an intent. Finalization checks the landing.
function lessonOperation(chords: ChordEvent[], i: number, key: number): RuntimeTonalOpTag | undefined {
  const ch = chords[i];
  const prep = ch.step2Module === 'M1_tonicize' && ch.category === 'passing_chromatic';
  if (!prep && ch.category !== 'secondary_dominant') return;
  const offset = prep ? 2 : 1;
  const target = chords[(i + offset) % chords.length];
  const delta = (target.rootPc - ch.rootPc + 12) % 12;
  if (prep ? delta !== 10 : delta !== 5 && delta !== 11) return;
  return {
    kind: 'tonicization', source: ch.harmonyStep === 3 ? 'connector' : 'M1_tonicize',
    relTarget: (target.rootPc - key + 12) % 12,
    targetMinor: target.intervals.includes(3) && !target.intervals.includes(4),
    phase: prep ? 'prep_ii' : delta === 5 ? 'dom_v' : 'sub_v',
    chainLen: prep ? 3 : 2, targetOffset: offset,
  };
}

// The excerpt is a new, non-wrapping score. Clip environments, discard
// outgoing obligations beyond its end and forget arrivals before its start.
function rebaseLabExcerpt(chord: ChordEvent, i: number, first: number, count: number): void {
  const ctx = chord.tonalContext!;
  const ton = activeTonicization(ctx);
  const outside = !!ton && ton.endSlot >= first + count;
  const layers = ctx.tempLayers
    .filter(layer => !(outside && layer.kind === 'tonicization'))
    .map(layer => Object.freeze({
      ...layer, startSlot: Math.max(0, layer.startSlot - first),
      endSlot: Math.min(count - 1, layer.endSlot - first),
      chainLen: layer.chainLen === 3 && layer.startSlot < first ? 2 as const : layer.chainLen,
    }));
  const arrival = i > 0 ? ctx.arrival : undefined;
  chord.tonalContext = Object.freeze({
    ...ctx, tempLayers: Object.freeze(layers), tempDepth: layers.length as 0 | 1 | 2,
    departure: outside ? undefined : ctx.departure,
    arrival: i === 1 && arrival?.fromChainLen === 3
      ? Object.freeze({ ...arrival, fromChainLen: 2 as const }) : arrival,
  });
  if (i === 0 && chord.appliedLength === 3) chord.appliedLength = 2;
  if (outside || i + (chord.borrowedSource === 'secondary_ii_v' ? 2 : 1) >= count) {
    chord.localTonalCenterPc = undefined;
    chord.mustResolve = false;
    chord.appliedLength = 0;
    chord.appliedTargetMinor = false;
    if (chord.borrowedSource === 'secondary_ii_v') chord.borrowedSource = 'none';
  }
}

export function buildHarmonyLabProgression(opts: BuildLabProgressionOptions): ProgressionResult {
  const { example, variant, keyRootPc, tempoBpm, timbre, bassEnabled } = opts;

  if (example.excerpt) {
    const { seed, firstBar, bars } = example.excerpt;
    const phrase = example.techniqueId === 'm2_phrase';
    const seam = example.techniqueId === 'm3_passing_and_step3';
    const live = generateProgression({ ...resolveSeedToConfig(seed), keyRootPc, tempoBpm,
      harmonyL2Mask: phrase ? (variant === 'colored' ? 2 : 0) : (variant === 'colored' ? 7 : seam ? 3 : 2) });
    const start = (firstBar - 1) * 4;
    const first = live.chords.findIndex(c => c.bar >= firstBar);
    const excerpt = live.chords.filter(c => c.bar >= firstBar && c.bar < firstBar + bars).map(c => ({
      ...c, id: `lab-${seed}-${variant}-${c.id}`, bar: c.bar - firstBar + 1,
      beatStart: c.timing!.scoreStart - start, durationBeats: c.timing!.scoreDuration,
      timing: undefined, directive: undefined, compTexture: undefined, sectionEnergy: undefined,
      afePatterns: undefined, lhNotes: [], rhNotes: [],
    }));
    excerpt.forEach((ch, i) => rebaseLabExcerpt(ch, i, first, excerpt.length));
    return renderChordsToLabProgression(excerpt, keyRootPc, tempoBpm, timbre, bassEnabled, example.isMinorKey);
  }

  // Live mode: pull ACTUAL chords directly from V3 `generateProgression` on `4536251` (full M1+M2+M3+Step3, mask=7)!
  if (example.liveEngineGroove) {
    const live = generateProgression({
      template: '4536251',
      groove: example.liveEngineGroove,
      auditionTexture: 'groove_comp',
      keyRootPc,
      tempoBpm,
      secondaryDominantProb: 0.3,
      modalInterchangeProb: 0.3,
      rhythmicDisplacement: false, // straight written beats so A/B stay 100% phase-locked and easy to hear!
      drumsEnabled: false,
      drumFillEnabled: false,
      bassMode: bassEnabled ? 'on' : 'off',
      padEnabled: false,
      harmonyLayer: variant === 'colored' ? 'borrowed_connector' : 'core',
      harmonyL2Mask: variant === 'colored' ? 7 : 0,
      seed: example.liveEngineSeed ?? 202604,
    });

    const cleanChords: ChordEvent[] = live.chords.map((c, idx) => ({
      ...c, id: `lab-live-${example.liveEngineGroove}-${variant}-${idx}`,
      lhNotes: [], rhNotes: [], harmonyStep: variant === 'colored' ? c.harmonyStep : 1,
    }));

    return renderChordsToLabProgression(cleanChords, keyRootPc, tempoBpm, timbre, bassEnabled, example.isMinorKey);
  }

  // Isolated single-rule breakdown mode on 4536251 (or ballad/minor counterpart)
  const specs = variant === 'colored' ? example.coloredChords : example.plainChords;
  const useSharps =
    SHARP_KEY_PCS.has(((keyRootPc % 12) + 12) % 12) && !example.isMinorKey
      ? true
      : example.isMinorKey && (keyRootPc === 9 || keyRootPc === 4 || keyRootPc === 11 || keyRootPc === 6);

  const chords: ChordEvent[] = [];
  let currentBeat = 0;
  specs.forEach((spec, idx) => {
    const qSpec = CHORD_QUALITY_REGISTRY[spec.qualityId];
    const rootPc = ((keyRootPc + spec.relRoot) % 12 + 12) % 12;
    const bassPc = ((keyRootPc + (spec.relBass ?? spec.relRoot)) % 12 + 12) % 12;
    const mShift = variant === 'colored' ? (spec.modalShiftSemitones ?? 0) : 0;
    const domPc = ((keyRootPc + mShift) % 12 + 12) % 12;
    const chordSharps =
      mShift > 0
        ? (example.isMinorKey ? (domPc === 1 || domPc === 4 || domPc === 6 || domPc === 8 || domPc === 9 || domPc === 11) : false)
        : useSharps;
    const rootName = pcToName(rootPc, chordSharps);
    const bassName = pcToName(bassPc, chordSharps);
    const symbol = bassPc !== rootPc ? `${rootName}${qSpec.suffix}/${bassName}` : `${rootName}${qSpec.suffix}`;

    const isHl = variant === 'colored' && !!spec.highlight;
    chords.push({
      id: `lab-${example.id}-${variant}-${idx}`,
      cycleIndex: 0,
      cycleLabel: variant === 'colored' ? `B · ${example.title}` : 'A · 原版顺阶骨架',
      bar: Math.floor(currentBeat / 4) + 1,
      beatStart: currentBeat,
      durationBeats: spec.durationBeats,
      sectionEnergy: isHl ? 0.84 : 0.72,
      symbol,
      roman: spec.roman,
      functionLabel: spec.functionLabel,
      category: spec.category,
      rootPc,
      bassPc,
      qualityId: qSpec.id,
      intervals: [...qSpec.intervals],
      lhNotes: [],
      rhNotes: [],
      harmonyStep: isHl ? (spec.harmonyStep ?? 2) : 1,
      step2Module: isHl ? spec.step2Module : undefined,
      borrowScope: mShift ? BorrowScope.Section :
        isHl && spec.step2Module === 'M2_borrow' ? BorrowScope.Local : BorrowScope.None,
      mutationReason: spec.note,
      modalShiftSemitones: mShift > 0 ? mShift : undefined,
      modalDomainLabel: mShift > 0 ? formatModalDomainLabel(keyRootPc, mShift, example.isMinorKey) : undefined,
    });

    currentBeat += spec.durationBeats;
  });

  finalizeHarmonyScore(chords, keyRootPc, example.isMinorKey, false,
    chords.map((_, i) => ({ tonalOp: lessonOperation(chords, i, keyRootPc) })));

  return renderChordsToLabProgression(chords, keyRootPc, tempoBpm, timbre, bassEnabled, example.isMinorKey);
}

export { KEY_OPTIONS };
