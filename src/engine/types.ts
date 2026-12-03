export type TemplateId =
  | 'nested'
  | '4536251'
  | '1645'
  | 'pot_4bar'
  | 'spot_4bar'
  | 'straight_251_4bar'
  | 'lady_bird_turnaround'
  | 'backdoor_cadence'
  | 'minor_cesh_4bar'
  | 'canon'
  | 'jazz'
  | 'autumn_leaves'
  | 'take_a_train'
  | 'blue_bossa'
  | 'all_the_things'
  | 'coltrane_changes'
  | 'rhythm_changes_a'
  | 'rhythm_changes_b'
  | 'minor_blues_sad'
  | 'bossa_girl_ipanema'
  | 'starlight_brick'
  | 'pennies_turnaround'
  | 'neo_soul_chromatic'
  | 'andalusian_epic'
  | 'modal_dorian_so_what'
  | 'gospel_plagal_walk'
  | 'jazz_blues_12bar';

export type ChordQualityId =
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

export type CompTextureArchetype =
  | 'block'
  | 'wide_10th'
  | 'arpeggio'
  | 'half_broken'
  | 'hybrid'
  | 'pocket_space';

export type PianoPedalMode =
  | 'dry_unpedaled'
  | 'syncopated_chord'
  | 'snare_lift_pocket';

/** DREAM SAM5504 hardware 3-layer piano velocity tiers (pp / mf / ff) */
export type Sam5504VelocityTier = 46 | 92 | 127;

/** DREAM SAM5504 strict 3-tier CC64 damper values (NO 0, NO 127): 24=dry/lift floor, 64=half-pedal, 108=deep */
export type Sam5504PedalDepth = 24 | 64 | 108;

export type GrooveGridMode = 'eighth' | 'sixteenth';

export interface Gm128CcProfile {
  drumCc7Volume: number;       // Ch10 CC7: Drum channel volume (0..127)
  drumCc72Release: number;     // Ch10 CC72: Drum envelope release/gate tightness (36=ultra-tight MPC, 64=natural)
  drumCc74Brightness: number;  // Ch10 CC74: Drum low-pass filter cutoff (48=warm Lo-Fi, 96=crisp studio)
  drumCc91Reverb: number;      // Ch10 CC91: Drum studio room reverb send (8=dry pocket, 32=cinematic)
  pianoCc7Volume: number;      // Ch1 CC7: Piano channel volume (0..127)
  pianoCc72Release: number;    // Ch1 CC72: Piano comping/bass release tightness (40=tight stabs, 74=lyrical)
  pianoCc73Attack: number;     // Ch1 CC73: Piano hammer attack transient (48=snappy, 68=soft felt)
  pianoCc74Brightness: number; // Ch1 CC74: Piano low-pass warmth cutoff (52=warm felt, 92=bright grand)
  pianoCc91Reverb: number;     // Ch1 CC91: Piano reverb send (14=dry studio, 46=concert hall)
  kickDuckCc11Min: number;     // Ch1 CC11: Dynamic expression dip on Kick impact (88..112 -> recovers to 127)
}

export type BackbeatMode = '2_4' | '3_halftime' | '2_4_pedal_chick';

export type BassFeelMode =
  | 'kick_lock'
  | 'walking_4'
  | 'two_feel'
  | 'root_5_pulse'
  | 'pedal_ballad';

export type CompLhAdaptMode =
  | 'keep_bass_lock'
  | 'drop_root_when_bass_on'
  | 'shell_3_7_only'
  | 'wide_tenth_light_root';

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
  | 'clear_beat4'
  | 'hold_pad_through'
  | 'solo_piano_turnaround';

export type CompArticulationMode =
  | 'rolled_rhodes_chop'
  | 'raindrop_bell_spread'
  | 'charleston_staccato'
  | 'rootless_conversational'
  | 'grace_cluster_pocket'
  | 'gospel_dyad_breath'
  | 'syncopated_studio_push'
  | 'broken_ballad_wave'
  | 'cantabile_arpeggio_breath'
  | 'minimalist_ostinato';

export type PianoFillArchetypeId =
  | 'PIANO_FILL_LOFI_BELL_4A'
  | 'PIANO_FILL_LOFI_RAIN_DROP'
  | 'PIANO_FILL_JAZZ_RED_GARLAND_PUSH'
  | 'PIANO_FILL_JAZZ_2FEEL_WHISPER'
  | 'PIANO_FILL_NEOSOUL_GRACE_RUN'
  | 'PIANO_FILL_GOSPEL_DYAD_WALK'
  | 'PIANO_FILL_POP_OCTAVE_PICKUP'
  | 'PIANO_FILL_POP_16TH_ASCEND'
  | 'PIANO_FILL_HISAISHI_CASCADE'
  | 'PIANO_FILL_SHINKAI_SPARKLE';

export type BassFillAction =
  | 'approach_4a'
  | 'walk_through_4'
  | 'hold_beat3'
  | 'rest_beat4';

export type RhythmAlignmentRole =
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
  grid: GrooveGridMode;
  swingRatio: number;     // 0.50 = straight, 0.55..0.59 = 16th Lo-Fi/R&B pocket, 0.64 = 8th Jazz triplet swing
  backbeatMode: BackbeatMode;
  rhLaybackBeats: number; // Piano RH pocket offset relative to Kick downbeat
  snareBackbeatLaybackBeats?: number; // Drummer snare pocket layback (+14..+18 ticks in Lo-Fi/R&B)
  hatOffsetBeats?: number; // Hi-hat / Ride micro-timing offset (-4 ticks ahead in Jazz, +6..+10 behind in Lo-Fi/R&B)
  bassPocketOffsetBeats: number; // Bassline micro-timing offset (-3 ticks ahead in Jazz, +4..+8 behind in Lo-Fi/R&B)
  humanizeMaxBeats?: number; // Bounded deterministic micro-timing humanize (±4..±9 ticks @ 480 PPQN)
  pianoProgram?: number; // 0-indexed GM Program Change for Ch1 Comp (0=Grand, 4=Rhodes EP, 5=DX EP)
  requiresBrushKitPc40: boolean; // DREAM SAM5504 / GM Brush Kit (Channel 10 Program Change 40) requirement
  hatVelCurve?: [number, number, number, number]; // [Downbeat, 8th-Upbeat, 16th-e, 16th-a] hat dynamics
  label: string;
  drumPatternName: string;
  kickAnchors: number[];  // Backward-compatible primary straight beat kick positions
  snareAnchors: number[]; // Backbeat snare/pedal-chick positions (e.g. [1, 3] or [2])
  bassFeel: BassFeelMode; // Bassline interlock contract for next phase
  bass_follow_mask: number;       // Canonical 16-step bitmask (bit 0..15) where Bass & Piano LH lock to Groove
  bass_follow_mask_a: number;     // Odd-bar 16-step bitmask where Bass & Piano LH lock
  bass_follow_mask_b: number;     // Even-bar 16-step bitmask where Bass & Piano LH lock
  drum_only_kick_mask: number;    // Canonical 16-step bitmask for drummer-only kick hits (Bass & Piano LH MUST NOT double)
  drum_only_kick_mask_a: number;  // Odd-bar 16-step bitmask for drummer-only kick hits
  drum_only_kick_mask_b: number;  // Even-bar 16-step bitmask for drummer-only kick hits
  bassAnchorsA: number[]; // Odd-bar straight beat anchors for Bass & COMP LH lock
  bassAnchorsB: number[]; // Even-bar straight beat anchors for Bass & COMP LH lock
  bassPickupBeat: number | null; // Bar-4 turnaround pickup beat (e.g. 3.75, 3.5, or null)
  bassRegisterMidi: [number, number]; // Safe MIDI range for Bassline track (A1..B2 = [33, 47])
  compPocketA?: number[]; // Odd-bar RH Comping interlock beats (avoiding snare collision)
  compPocketB?: number[]; // Even-bar RH Comping interlock beats (2-bar phrasing call & response)
  compAvoidBeats: number[]; // Backbeat/breath zones where COMP RH leaves space
  compLhAdapt: CompLhAdaptMode; // How COMP LH adapts when independent Bass track is active
  compArticulation: CompArticulationMode; // Style-authentic human articulation & touch grammar
  compRollSpreadBeats: number; // Micro-strum spread per voice in rolled chords (0.008 Jazz crisp .. 0.032 Lo-fi Rhodes roll)
  pianoFillArchetype: PianoFillArchetypeId; // Bar-4 turnaround Piano Fill grammar
  compMidFillBar2Beat: number; // Reference Bar-2 anchor metadata
  compNegativeSpaceBeats: number[]; // Intentional RH breathing / silence pockets where Snare/Brush/Bass speak
  fillArchetype: FillArchetypeId; // Bar-4 -> Bar-5 drum fill archetype
  fillStartBeat: number; // Beat in Bar 4 where turnaround seam begins (2.5 or 3.0)
  compFillAction: CompFillAction; // COMP Piano behavior on Bar-4 fill seam
  bassFillAction: BassFillAction; // Bass behavior on Bar-4 fill seam
  gm128Cc?: Gm128CcProfile; // GM128 SoundFont CC tightening & mix glue profile
}

export type SoundEngineMode = 'gm128' | 'synth';

export type DrumPiece =
  | 'kick'
  | 'snare'
  | 'ghost_snare'
  | 'clap'
  | 'closed_hat'
  | 'open_hat'
  | 'ride'
  | 'ride_bell'
  | 'pedal_hat'
  | 'shaker'
  | 'brush_tap'
  | 'brush_swirl'
  | 'tom_hi'
  | 'tom_mid'
  | 'tom_low'
  | 'crash';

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

export interface ChordEvent {
  id: string;
  cycleIndex: number; // 0-based cycle/stage index
  cycleLabel: string; // e.g. "第一遍 · 铺垫"
  bar: number; // 1-based bar number
  beatStart: number; // 0-based beat offset within total progression
  durationBeats: number; // 1, 2, 4, or 8 beats
  symbol: string; // e.g. "Fmaj7", "E7/Ab", "Fm6"
  roman: string; // e.g. "IVmaj7", "V7/vi", "iv6"
  functionLabel: string; // e.g. "顺阶下属", "副属离调", "同主音借用"
  category: ChordCategory;
  rootPc: number; // 0..11 pitch class relative to C=0
  bassPc: number; // 0..11 actual bass pitch class (for slash chords)
  intervals: number[]; // chord intervals above rootPc
  lhNotes: number[]; // Left-hand playable lower notes (Root + 5th, <= 9 semitones span)
  rhNotes: number[]; // Right-hand upper notes completing the C3-C4 wide-10th spread
  mutationReason?: string; // explanation of why this chord was inserted/mutated
}

export type BassTrackMode = 'auto' | 'on' | 'off';

export type BassStyleTimbre =
  | 'sub_sine'
  | 'upright_acoustic'
  | 'finger_electric'
  | 'pick_electric';

export type BassNoteRole =
  | 'root'
  | 'fifth'
  | 'walking_step'
  | 'pickup_4a'
  | 'pedal';

export interface BassNoteEvent {
  id: string;
  chordId: string;
  midi: number;
  startBeat: number;
  durationBeats: number;
  velocity: number; // 1..127
  role: BassNoteRole;
}

export interface PianoNoteEvent {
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

export interface GeneratorConfig {
  template: TemplateId;
  groove: GrooveModeId; // Master Groove Form (5 Styles x 2 = 10 Grooves)
  drumKitVariant?: DrumKitVariantIndex; // 2 Authentic Drummer Textures per Groove (10 x 2 = 20 Drum Kits)
  auditionTexture: GrooveAuditionTextureId; // 2 minimal textures to audition Groove contracts
  keyRootPc: number; // 0=C, 2=D, 3=Eb, 5=F, 7=G, 8=Ab, 9=A, 10=Bb
  tempoBpm: number;
  secondaryDominantProb: number; // 0..1 (locked at 0.30 in Web workbench)
  modalInterchangeProb: number; // 0..1 (locked at 0.30 in Web workbench)
  rhythmicDisplacement: boolean; // harmonic rhythm compression + fills (default true, locked)
  drumsEnabled: boolean; // Master drum skeleton locking Groove Contract
  drumFillEnabled: boolean; // 4-bar / turnaround drum fills
  bassMode?: BassTrackMode; // 'auto' (style/section aware) | 'on' | 'off'
  seed: number;
}

export interface ProgressionResult {
  config: GeneratorConfig;
  chords: ChordEvent[];
  notes: PianoNoteEvent[];
  bassNotes: BassNoteEvent[];
  bassTimbre: BassStyleTimbre;
  pianoProgram: number; // GM Program 0-indexed (0 Grand, 4 Rhodes EP, 5 DX EP)
  bassProgram: number; // GM Program 0-indexed (32 Upright, 33 Finger, 35 Fretless, 38 Synth, 42 Cello, 43 Contrabass)
  activeBassEnabled: boolean;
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
  };
}
