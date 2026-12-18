import type { H44TemplateId } from './h44Catalog';
import type { SongFormId } from './songForms';

export type TemplateId =
  | H44TemplateId
  | SongFormId
  | '1645'
  | '4536251'
  | 'canon'
  | 'take_a_train'
  | 'blue_bossa'
  | 'rhythm_changes_a'
  | 'minor_blues_sad'
  | 'bossa_girl_ipanema'
  | 'neo_soul_chromatic'
  | 'andalusian_epic'
  | 'gospel_plagal_walk';

export type ChordQualityId =
  | 'dom13sus4' | 'dom7_sh9' | 'h44_alt' | 'dom7_b13' | 'madd9' | 'maj13' | 'h44_sus2'
  | 'sus2' | 'full_dom13' | 'dom7_sh5_sh9' | 'maj7_sh11'
  | 'maj'
  | 'min'
  | 'add9'
  | 'add9_paren'
  | 'maj7'
  | 'maj9'
  | 'maj9_sh11'
  | 'm7'
  | 'm9'
  | 'm11'
  | 'm6'
  | 'm6_9'
  | 'm_maj7'
  | 'm7b5'
  | 'dim7'
  | 'dom7'
  | 'dom9'
  | 'dom13'
  | 'dom7_13'
  | 'dom7sus4'
  | 'dom9sus4'
  | 'dom6_9'
  | 'dom7b9'
  | 'dom13_sh11'
  | 'dom9_sh11'
  | 'dom9_b13'
  | 'dom7_alt';

export type GrooveStyleBankId =
  | 'boombap'
  | 'jazz'
  | 'rnb'
  | 'pop'
  | 'pianosong';

export type GrooveModeId =
  | 'boombap'
  | 'lofi_halftime'
  | 'jazz'
  | 'jazz_bossa'
  | 'rnb'
  | 'rnb_halftime'
  | 'pop'
  | 'pop_16th_ballad'
  | 'pianosong'
  | 'pianosong_cinematic';

export type GrooveAuditionTextureId =
  | 'groove_pulse' // Slot 1: 风格招牌织体 1
  | 'groove_comp'  // Slot 2: 风格招牌织体 2
  | 'groove_flow'; // Slot 3: 风格招牌织体 3

/** DREAM SAM5504 strict 3-tier CC64 damper values (NO 0, NO 127): 24=dry/lift floor, 64=half-pedal, 108=deep */
export type Sam5504PedalDepth = 24 | 64 | 108;

export type GrooveGridMode = 'eighth' | 'sixteenth';

export interface Gm128CcProfile {
  drumCc7Volume: number;       // Ch10 CC7: Drum channel volume (0..127)
  drumCc72Release: number;     // Ch10 CC72: Drum envelope release/gate tightness (36=ultra-tight MPC, 64=natural)
  drumCc74Brightness: number;  // Ch10 CC74: Drum low-pass filter cutoff (48=warm Lo-Fi, 96=crisp studio)
  drumCc91Reverb: number;      // Ch10 CC91: Drum studio room reverb send (8=dry pocket, 32=cinematic)
  pianoCc7Volume: number;      // COMP CC7: Piano channel volume (0..127)
  pianoCc72Release: number;    // COMP CC72: Piano comping/bass release tightness (40=tight stabs, 74=lyrical)
  pianoCc74Brightness: number; // COMP CC74: Piano low-pass warmth cutoff (52=warm felt, 92=bright grand)
  pianoCc91Reverb: number;     // COMP CC91: Piano reverb send (14=dry studio, 46=concert hall)
}


export type BassFeelMode =
  | 'kick_lock'
  | 'walking_4'
  | 'two_feel'
  | 'root_5_pulse'
  | 'pedal_ballad';

export type FillArchetypeId =
  | 'FILL_LOFI_CHOP_2_4'
  | 'FILL_LOFI_HALFTIME_DROP'
  | 'FILL_JAZZ_4FEEL_COMP'
  | 'FILL_JAZZ_2FEEL_BRUSH'
  | 'FILL_RNB_LINEAR_POCKET'
  | 'FILL_RNB_HALFTIME_SWELL'
  | 'FILL_POP_8TH_TOM'
  | 'FILL_POP_16TH_LINEAR'
  | 'FILL_PIANO_NEGATIVE_SPACE';

export type CompFillAction =
  | 'continue_phrase'
  | 'clear_beat4'
  | 'hold_pad_through'
  | 'solo_piano_turnaround';

export type RhythmAlignmentRole =
  | 'HARMONY'
  | 'LH'
  | 'RH'
  | 'BASS'
  | 'DRUM_KICK'
  | 'DRUM_SNARE'
  | 'DRUM_HAT'
  | 'DRUM_GHOST';

export interface BpmAlignedPocketMetrics {
  tempoBpm: number;
  effectiveSwingRatio: number;
  rhLaybackBeats: number;
  snareLaybackBeats: number;
  hatOffsetBeats: number;
  bassPocketOffsetBeats: number;
  rhLaybackMs: number;
  snareLaybackMs: number;
  hatOffsetMs: number;
  bassPocketMs: number;
}

export interface GrooveContract {
  chordChanges: {
    /** Written destination bars within a four-bar phrase (1..4). */
    pickupBars: readonly number[];
    pickupBeats: number;
    bassEntry: 'with_piano' | 'written_beat';
    /** On an eligible 3&, the band can move together or Comp can answer the bass. */
    halfBarDelay: 'none' | 'band' | 'after_bass';
  };
  grid: GrooveGridMode;
  swingRatio: number;     // 0.50 = straight, 0.54..0.6667 = AFE 2.0 8th/16th swing
  rhLaybackBeats: number; // Piano RH pocket offset relative to Kick downbeat
  snareBackbeatLaybackBeats?: number; // Drummer snare pocket layback
  hatOffsetBeats?: number; // Hi-hat / Ride micro-timing offset
  bassPocketOffsetBeats: number; // Bassline micro-timing offset
  humanizeMaxBeats?: number; // Bounded deterministic micro-timing humanize
  pianoProgram?: number; // 0-indexed GM Program Change for COMP (0=Grand, 4=Rhodes EP, 5=DX EP)
  label: string;
  bassFeel: BassFeelMode;
  bass_follow_mask: number;       // Canonical 16-step bitmask (bit 0..15) where Bass locks to Groove
  bass_follow_mask_a: number;     // Odd-bar 16-step bitmask where Bass locks
  bass_follow_mask_b: number;     // Even-bar 16-step bitmask where Bass locks
  drum_only_kick_mask: number;    // Canonical 16-step bitmask for drummer-only kick hits (Bass MUST NOT double)
  drum_only_kick_mask_a: number;  // Odd-bar 16-step bitmask for drummer-only kick hits
  drum_only_kick_mask_b: number;  // Even-bar 16-step bitmask for drummer-only kick hits
  bassRegisterMidi: [number, number]; // Anchors and ordinary answers 33..47. Short octave accents reach 52, Jazz 4-Feel walks to 55.
  compAvoidBeats: number[]; // Backbeat/breath zones where COMP RH leaves space
  fillArchetype: FillArchetypeId; // Bar-4 -> Bar-5 drum fill archetype
  fillStartBeat: number; // Beat in Bar 4 where turnaround seam begins (3.0)
  compFillAction: CompFillAction; // COMP Piano behavior on Bar-4 fill seam
}

export type SoundEngineMode = 'gm128';

export type DrumPiece =
  | 'kick'
  | 'snare'
  | 'ghost_snare'
  | 'side_stick'
  | 'clap'
  | 'closed_hat'
  | 'open_hat'
  | 'ride'
  | 'ride_bell'
  | 'pedal_hat'
  | 'shaker'
  | 'maracas'
  | 'cabasa'
  | 'tambourine'
  | 'triangle'
  | 'surdo_mute'
  | 'surdo_open'
  | 'brush_tap'
  | 'brush_slap'
  | 'brush_swirl'
  | 'tom_hi'
  | 'tom_mid'
  | 'tom_low'
  | 'crash'
  | 'crash2'
  | 'reverse_cymbal';

export interface DrumEvent {
  id: string;
  bar: number;          // 1-based bar number
  beatInBar: number;    // 0..4 relative beat within bar
  piece: DrumPiece;
  startBeat: number;
  durationBeats: number;
  velocity: number;     // 1..127
  isFill: boolean;
}

export type ChordCategory =
  | 'diatonic'
  | 'secondary_dominant'
  | 'modal_interchange'
  | 'passing_chromatic';

export type HarmonyTsdFunction = 'T' | 'S' | 'D';

export type HarmonyBorrowedSource =
  | 'none'
  | 'secondary_dominant'
  | 'secondary_ii_v'
  | 'modal_interchange'
  | 'backdoor_dominant'
  | 'chromatic_color';

export type HarmonyStep2Module = 'M1_tonicize' | 'M2_borrow' | 'M3_passing';

/** Stable values mirrored by BorrowScope in the GNU C17 export. */
export enum BorrowScope {
  None = 0,
  Local = 1,
  Phrase = 2,
  Section = 3,
}

/** Canonical 7-note diatonic / modal parent scales (1:1 mirrorable to C17 uint8_t enum). */
export type TonalModeId =
  | 'ionian'
  | 'dorian'
  | 'phrygian'
  | 'lydian'
  | 'mixolydian'
  | 'aeolian'
  | 'locrian';

export type TonalLayerKind = 'mode_shift' | 'tonicization';

export type TonalLayerSource =
  | 'authored'     // Step 1: 原谱自带临时调性（如 So What / Dorian Vamp / Autumn Leaves 关系大调 251 / 原谱副属）
  | 'M2_domain'    // Step 2: M2.2 乐句 / M2.3 段落调式互换
  | 'M1_tonicize'  // Step 2: M1 离调 / 副属 / 临时 2-5-1
  | 'connector';   // Step 3: 段落连接器 / 跨段 2-5-1

export type TonicizationPhase = 'none' | 'prep_ii' | 'dom_v' | 'sub_v';

export type TonalTargetQuality = 'major' | 'minor' | 'neutral';

/** +0-layer local harmonic color / passing categories (do NOT push a temporary tonal layer). */
export type LocalColorKind =
  | 'none'
  | 'borrowed_chord'    // 单和弦借用（iv, bVI, bVII, Dorian IV, Phrygian bII, im6/9, im(maj7)）
  | 'backdoor_cadence'  // 后门进行（iv -> bVII7 -> I）
  | 'aeolian_cadence'   // 史诗/自然小调变格（bVI -> bVII -> I）
  | 'special_dominant'  // 特殊功能属 / 假解决副属 / 悬浮重属 II7->ii7 / 蓝调 I7,IV7
  | 'tritone_sub_home'  // 主属三全音替代（subV7/I -> I，目标仍是当前环境主音）
  | 'passing_chromatic';// 减七经过 / 半音低音 / Line Cliché / 共同音平行

export interface TonalHomeKey {
  readonly tonicPc: number;     // 0..11
  readonly mode: TonalModeId;   // 'ionian' | 'aeolian'
  readonly isMinor: boolean;
  readonly scaleMask12: number; // 12-bit absolute pitch-class mask
}

export interface TonalLayer {
  readonly kind: TonalLayerKind;
  readonly source: TonalLayerSource;
  readonly tonicPc: number;          // 0..11 本层临时主音（环境层=新调域一级；趋向层=目标根音）
  readonly mode: TonalModeId;        // 本层调式（绝不偷用全曲 isMinor）
  readonly isMinor: boolean;         // 本层大小调性质（neutral 目标时按环境顺阶或 false 回退）
  readonly targetQuality: TonalTargetQuality; // 明确区分 major / minor / neutral(sus 等无三度目标)
  readonly scaleMask12: number;      // 12-bit 绝对音级掩码（本层调性参照系）
  readonly startSlot: number;        // 生效起始槽（谱面绝对槽索引）
  readonly endSlot: number;          // 结束槽（mode_shift=调域末槽；tonicization=目标落点槽，循环尾可绕回 0）
  readonly phase: TonicizationPhase; // mode_shift 恒为 'none'；tonicization 标明 prep_ii / dom_v / sub_v
  readonly chainLen: 0 | 2 | 3;      // mode_shift 恒为 0；tonicization 标明 V-I(2) 或 ii-V-I(3)
}

export interface TonalArrival {
  readonly resolvedTargetPc: number;
  readonly resolvedMinor: boolean;
  readonly resolvedQuality: TonalTargetQuality;
  readonly fromSource: Exclude<TonalLayerSource, 'M2_domain'>;
  readonly fromChainLen: 2 | 3;
}

export interface TonalDeparture {
  readonly nextTargetPc: number;
  readonly nextTargetMinor: boolean;
  readonly nextTargetQuality: TonalTargetQuality;
  readonly role: Exclude<TonicizationPhase, 'none'>;
  readonly source: Exclude<TonalLayerSource, 'M2_domain'>;
}

/** Fixed max-3-layer tonal context (Home + up to 2 homogeneous temporary tonal layers). */
export interface SlotTonalContext {
  readonly home: TonalHomeKey;
  readonly tempLayers: readonly TonalLayer[]; // length strictly 0 | 1 | 2
  readonly tempDepth: 0 | 1 | 2;
  readonly localColor: LocalColorKind;        // +0 层局部色彩/经过标记（忠实当前和弦内音）
  readonly localBorrow: boolean;              // true for borrowed_chord / backdoor_cadence / aeolian_cadence
  readonly isPassing: boolean;                // true for passing_chromatic
  readonly arrival?: TonalArrival;            // 来向（接住上一组离调的解决）
  readonly departure?: TonalDeparture;        // 去向（开启/推进下一组离调，与 arrival 互不覆盖）
}

export interface ChordEvent {
  qualityId?: ChordQualityId;
  directive?: BarDirective;
  compTexture?: GrooveAuditionTextureId;
  afePatterns?: string[];
  id: string;
  cycleIndex: number; // 0-based cycle/stage index
  cycleLabel: string; // e.g. "第一遍 · 铺垫"
  bar: number; // written destination bar, 1-based
  beatStart: number; // performed harmonic boundary, with swing applied exactly once
  durationBeats: number; // until the next performed boundary
  sectionEnergy?: number; // Dynamics at the written chord entrance (0..1)
  chordScaleIntervals?: number; // H44 scale relative to the chord root, finalized before rendering
  timing?: {
    scoreStart: number;
    scoreDuration: number;
    gridStart: number; // harmonic boundary, before swing and instrument pocket
    compGridStart: number; // first permitted Comp attack, never extends the previous harmony
    bassGridStart: number;
  };
  symbol: string; // e.g. "Fmaj7", "E7/Ab", "Fm6"
  roman: string; // e.g. "IVmaj7", "V7/vi", "iv6"
  functionLabel: string; // e.g. "顺阶下属", "副属离调", "同主音借用"
  category: ChordCategory;
  rootPc: number; // 0..11 pitch class relative to C=0
  bassPc: number; // 0..11 actual bass pitch class (for slash chords)
  intervals: number[]; // chord intervals above rootPc
  lhNotes: number[]; // Left-hand playable lower notes (Root + 5th, <= 9 semitones span)
  rhNotes: number[]; // Right-hand upper notes completing the C3-C4 wide-10th spread
  harmonyStep?: 1 | 2 | 3; // 1=原谱骨架/固有色彩, 2=段内着色(M1离调/M2借用/M3经过), 3=段落连接器
  step2Module?: HarmonyStep2Module; // 最后改写该槽的模块
  borrowScope?: BorrowScope; // M1/M3 叠加后仍保留 M2.2 或 M2.3 的调域
  compGuide?: number; // low nibble = desired interval, bit 4 = approach from one semitone above
  bassPivot?: true; // Hold this root on the groove pulses, then step to the new dominant.
  bassDirection?: -1 | 1; // M3 middle slot. Jointly voice the three bass roots in range.
  mutationReason?: string; // explanation of why this chord was inserted/mutated
  // AFE Contract 1 downstream stickers (供 H44 assemble / Direct 主旋律 / 15 键接管 / audit 识别局部调与功能)
  tsdFunction?: HarmonyTsdFunction;
  mustResolve?: boolean;
  localTonalCenterPc?: number; // 0..11 applied target PC (undefined = no local target, domain remains active)
  appliedLength?: 0 | 2 | 3; // on V/X only: 2=(V-I), 3=(ii-V-I)
  appliedTargetMinor?: boolean; // ABI 标志。false 也包含无三度目标，展示时优先看 departure.nextTargetQuality
  borrowedSource?: HarmonyBorrowedSource;
  borrowedFrom?: string;
  // M2.2 / M2.3 domain stickers (大纸条：不改曲子主调，仅告知下游当前调域中心)
  modalShiftSemitones?: number; // 0=主调; 大调 3(Eb)/8(Ab)/10(Bb); 小调 9(F#m)/4(C#m)/2(Bm)
  tonalDomainPc?: number; // 0..11 当前生效的调域中心 (= (keyRootPc + modalShiftSemitones) % 12)
  modalDomainLabel?: string; // e.g. 'C Aeolian → Eb 大调 (+3)'
  // Unified fixed-depth 3-layer tonal context (Home + <=2 temporary tonal layers + +0 color + arrival/departure)
  tonalContext?: SlotTonalContext;
}

export type BassTrackMode = 'auto' | 'on' | 'off';
export type BassProgramId = 32 | 33 | 34 | 35 | 38;
export type TextureComplexity = 'simple' | 'complex';

export type BassStyleTimbre =
  | 'fretless'
  | 'sub_sine'
  | 'upright_acoustic'
  | 'finger_electric'
  | 'pick_electric';

export interface TrackInstrumentWhitelist {
  readonly comp?: readonly number[];
  readonly bass?: readonly BassProgramId[];
  readonly drum?: readonly number[];
  readonly pad?: readonly PadProgramId[];
}

export type BassNoteRole =
  | 'root'
  | 'fifth'
  | 'octave'
  | 'walking_step'
  | 'pickup_4a'
  | 'pedal';

// Stable order for the native score. A display role describes how a note is
// presented. Its intent names the decision that produced the actual pitch.
export const BASS_INTENTS = ['anchor', 'answer', 'walk', 'approach', 'chromatic'] as const;
export type BassNoteIntent = typeof BASS_INTENTS[number];
export type BassAction = { role: BassNoteRole } & (
  | { intent: 'anchor' | 'answer' | 'walk'; targetSlot?: never; targetMidi?: never }
  | { intent: 'approach' | 'chromatic'; targetSlot: number; targetMidi: number }
);

export type BassNoteEvent = BassAction & {
  id: string;
  chordId: string;
  midi: number;
  startBeat: number;
  durationBeats: number;
  velocity: number; // 1..127
};

/** Curated native GM128 (Bank 0) Pad / Strings / Choir / Organ / Cello programs for Ch4 (SAM5504 native). */
export type PadProgramId = 16 | 42 | 48 | 49 | 50 | 51 | 52 | 53 | 88 | 89 | 90 | 91 | 92 | 94 | 95;

export type PadVoicingMode =
  | 'silent'
  | 'halo_line'
  | 'guide_dyad'
  | 'open_triad'
  | 'cello_counter';

/** Section movement is independent of the number of pitches that survived voicing. */
export type PadMotion = 'pedal' | 'line' | 'bloom' | 'block';

export interface PadNoteEvent {
  id: string;
  chordId: string;
  midi: number;
  startBeat: number;
  durationBeats: number;
  velocity: number; // 1..127
  mode: PadVoicingMode;
  motion: PadMotion;
  isPassing?: boolean;
}

export interface PadCcEvent {
  beat: number;
  cc: number; // 11 = Expression (swell/breath), 74 = Cutoff warmth
  value: number; // 0..127
}

export interface PianoNoteEvent {
  compFlags?: number; // GA_NOTE_* from the straight Comp score
  compGateTick?: number; // original key release, before phrase edits and retrigger protection
  compEndTick?: number; // exclusive end of this Comp window on the straight grid
  groupId?: number;
  rollOffsetMs?: number;
  jitterTicks?: number;
  gridTick?: number; // straight 480 PPQN attack before the host clock
  articulation?: 'passing';
  id: string;
  chordId: string;
  midi: number;
  hand: 'LH' | 'RH';
  startBeat: number;
  durationBeats: number;
  velocity: number; // 1..127
}

export interface SustainPedalEvent {
  startBeat: number;
  endBeat: number;
  chordId: string;
  depth: Sam5504PedalDepth; // SAM5504 3-tier CC64 depth: 24 (light) | 64 (half) | 108 (deep), release = 0
}

export type DrumKitVariantIndex = 0 | 1; // 0 = 鼓织体 A (经典主律动), 1 = 鼓织体 B (对比真实乐手打法)

/**
 * Two-layer harmony architecture:
 * - 'core': Layer 1 (基础和声走向 / 纯骨架，不叠加动态离调与连接器)
 * - 'borrowed_connector': Layer 2 (在基础走向上叠加按 5 风格定制的离调借用与句内/句尾连接器)
 */
export type HarmonyLayerMode = 'core' | 'borrowed_connector';

export const HARMONY_L2_TONICIZE = 1;  // bit 0: 离调 (V/X, ii/X-V/X, subV7)
export const HARMONY_L2_BORROW = 2;    // bit 1: 借调 (同主调明暗借用)
export const HARMONY_L2_CONNECTOR = 4; // bit 2: 连接器 (段中搭桥 / 首尾回接 / 经过减七)
export const HARMONY_L2_ALL = 7;

export type TemplatePartRole = 'A' | 'B' | 'C';
export type TemplateCadenceEnd = 'OPEN' | 'CLOSED';

/**
 * Clean Zone & Macro Purity Classification for stratified Layer 2 harmony:
 * - 'pure_clean': 100% diatonic core (0 authored non-diatonic slots) -> full Layer 2 budgets
 * - 'semi_clean': 1-2 authored highlights + >= 2 true clean slots -> complementary light color in Clean Zone only
 * - 'rich_colored': >= 3 authored highlights or dense chromatic/slash-bass work -> freeze core, connectors handle seams only
 */
export type HarmonyPurityTier = 'pure_clean' | 'semi_clean' | 'rich_colored';

export const CLEAN_ZONE_CLEAN  = 0; // True Clean Zone: open to all Layer 2 operations
export const CLEAN_ZONE_ANCHOR = 1; // Bar-1 Beat-1 identity anchor: no borrow / no full replacement
export const CLEAN_ZONE_BUFFER = 2; // 1-slot breathing buffer after a color island: no borrow / no full replacement
export const CLEAN_ZONE_FROZEN = 3; // Protected Color Island: authored color, resolution anchor, IV->iv setup, slash-bass walk

export type CleanZoneCode = 0 | 1 | 2 | 3;

export interface CleanZoneAnalysis {
  tier: HarmonyPurityTier;
  zones: CleanZoneCode[];
  authoredColorSlots: number;
  authoredTonicize: number;
  authoredBorrow: number;
  authoredChromatic: number;
  cleanSlots: number;
  hasNativeTurnaround: boolean;
}

export type ResolvedSongFormId = 'standard' | 'compact' | 'rondo' | 'cycle_arc' | 'abcb' | 'jazz_blues';
export type SongFormArchitecture = 'single' | 'auto' | ResolvedSongFormId | 'jazz_head' | 'lofi_arc';
export type SongSectionSlotRef = 'intro' | TemplatePartRole | 'outro';
export type IntroMode = 'none' | 'vamp_2x' | 'vamp_pedal' | 'last_4' | 'half_strip' | 'dom_hold';
export type OutroMode = 'button' | 'vamp_fade' | 'vamp_pedal_fade' | 'tag_3x' | 'plagal_cadence' | 'half_strip' | 'none';
export type DynamicArc = 'progressive' | 'dramatic';
export type DrumMode = 'tacet' | 'fill_in' | 'stripped' | 'groove' | 'drive' | 'drum_drop';
export type CompTier = 0 | 1 | 2;
/** L1b owns participation. These are musical instructions, never performed notes. */
export interface BarParts {
  readonly drumSparse: boolean;
  readonly bass: 'off' | 'support' | 'full';
  readonly compSolo: boolean;
  readonly compSparse: boolean;
  readonly allowPassing: boolean;
  readonly pad: Readonly<{ tier: 0 | 1 | 2 | 3; swell: 0 | 1 | 2 | 3; cutBeforeFill: boolean }>;
}
export type SectionMood = 'intro' | 'intimate' | 'sparse' | 'groove' | 'lift' | 'climax' | 'taper';
// Host-only Comp execution mode. The two-bar hold bypasses the GA_* pattern API.
export const COMP_BUTTON = 3;

export interface SectionBarIntent {
  parts?: BarParts;
  drum: DrumMode;
  tier: CompTier;
  energy: number;
  entry: boolean;
  hold?: 0 | 1 | 2; // Button attack, then its second bar of ringing keys.
}
export interface BarDirective extends SectionBarIntent {
  fill: 0 | 1 | 2;
  approach?: boolean;
  bridgeBar?: boolean;
}
export interface SongSection {
  cycleIndex: number;
  slotRef: SongSectionSlotRef;
  label: string;
  template: TemplateId;
  bars: number;
  energy: number;
  profile: string;
  sectionMood: SectionMood; // Opening of this section, independent of performance switches.
  directives: SectionBarIntent[];
  seam: 'none' | 'gentle' | 'buildup';
  bridge?: string;
  borrowScope?: BorrowScope; // 最终段内采用的借用范围
  modalShiftSemitones?: number; // 0=主调, >0=乐句或段落借用的调域偏移
  modalPhraseStart?: 5; // 在第 5 小节进入借用调域（段内小节，从 1 开始）
  modalSustainFromPrev?: boolean; // true=延续上一段互换后的调域（不回归维持）
  modalDomainLabel?: string;
}
export interface SongPalette {
  style: GrooveStyleBankId;
  isMinor: boolean;
  form: ResolvedSongFormId;
  templateA: TemplateId;
  templateB: TemplateId;
  templateC: TemplateId;
  templateIntro: TemplateId;
  templateOutro: TemplateId;
  intro: IntroMode;
  outro: OutroMode;
  arc: DynamicArc;
  sections: SongSection[];
}

export interface GeneratorConfig {
  template: TemplateId;
  songAssembly?: SongFormArchitecture;
  songMinor?: boolean;
  templateA?: TemplateId | 'auto';
  templateB?: TemplateId | 'auto';
  templateC?: TemplateId | 'auto';
  introMode?: IntroMode | 'auto';
  outroMode?: OutroMode | 'auto';
  dynamicArc?: DynamicArc | 'auto';
  autoSectionArrangement?: boolean;
  textureComplexity?: TextureComplexity; // 'simple' (简洁) | 'complex' (复杂, default) — affects COMP/Bass/Drum density only, never Harmony
  harmonyLayer?: HarmonyLayerMode;
  harmonyL2Mask?: number; // 3-bit mask (1=离调, 2=借调, 4=连接器); undefined derives from probs when Layer 2 active
  afeNarrow?: boolean;
  afePattern?: number;
  groove: GrooveModeId; // Master Groove Form (5 Styles x 2 = 10 Grooves)
  drumKitVariant?: DrumKitVariantIndex; // 2 Authentic Drummer Textures per Groove (10 x 2 = 20 Drum Kits)
  popBKitProgram?: 16 | 24; // Audition switcher for Pop Straight B (PC 16 Power vs PC 24 Electro)
  pianoProgram?: 'auto' | number; // L1 Comp GM128 program override ('auto' dispatches from L1 whitelist)
  bassProgram?: 'auto' | BassProgramId; // L1 Bass GM128 program override ('auto' dispatches from L1 whitelist)
  drumProgram?: 'auto' | number; // L1 Drum GM128 kit program override ('auto' dispatches from L1 whitelist)
  auditionTexture: GrooveAuditionTextureId; // 2 minimal textures to audition Groove contracts
  keyRootPc: number; // 0=C, 2=D, 3=Eb, 5=F, 7=G, 8=Ab, 9=A, 10=Bb
  tempoBpm: number;
  secondaryDominantProb: number; // 0..1 (locked at 0.30 in Web workbench)
  modalInterchangeProb: number; // 0..1 (locked at 0.30 in Web workbench)
  rhythmicDisplacement: boolean; // harmonic rhythm compression + fills (default true, locked)
  drumsEnabled: boolean; // Master drum skeleton locking Groove Contract
  drumFillEnabled: boolean; // 4-bar / turnaround drum fills
  bassMode?: BassTrackMode; // 'on' | 'off' (legacy 'auto' kept for backward compatibility)
  padEnabled?: boolean; // Seed-rolled style probability + Arranger section choreography (silent in simple mode)
  padProgram?: 'auto' | PadProgramId; // L1 PAD GM128 program override ('auto' dispatches from L1 whitelist)
  instrumentWhitelist?: TrackInstrumentWhitelist; // Optional host/L1 per-track GM128 whitelist overrides
  seed: number;
}

export interface ProgressionResult {
  config: GeneratorConfig;
  songPalette?: SongPalette;
  arrangementPlan?: ReturnType<typeof import('./harmonyEngine').createArrangementPlan>;
  sectionPlan?: ReturnType<typeof import('./sectionPlan').buildSectionPlan>;
  chords: ChordEvent[];
  notes: PianoNoteEvent[];
  bassNotes: BassNoteEvent[];
  bassTimbre: BassStyleTimbre;
  pianoProgram: number; // GM Program 0-indexed (0 Grand, 4 Rhodes EP, 5 DX EP)
  bassProgram: number; // GM Program 0-indexed (32 Upright, 33 Finger, 35 Fretless, 38 Synth)
  activeBassEnabled: boolean;
  padNotes: PadNoteEvent[];
  padCcEvents: PadCcEvent[];
  padProgram: PadProgramId; // Ch4 native GM128 Pad/Strings/Choir/Organ/Cello Program
  padModeLabel: string;
  activePadEnabled: boolean;
  compPatterns?: string[];
  drumProgram?: number;
  drums: DrumEvent[];
  fillBars: number[];
  pedals: SustainPedalEvent[];
  totalBeats: number;
  totalBars: number;
  stats: {
    totalChords: number;
    secondaryDominantCount: number;
    modalInterchangeCount: number;
    averageVoiceLeadMovement: number;
    step1BaseCount?: number;
    step1AuthoredColorCount?: number;
    step2BorrowCount?: number; // M2.1 + M2.2 + M2.3, excluding M1/M3 overlays
    step2LocalBorrowCount?: number;
    step2PhraseBorrowCount?: number;
    step2SectionBorrowCount?: number;
    step2TonicizeCount?: number;
    step2PassingCount?: number;
    step2ModalShiftCount?: number; // Derived subtotal of phrase + section
    step3ConnectorCount?: number;
  };
}
