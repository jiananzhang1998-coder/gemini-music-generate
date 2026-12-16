import type { DrumStepHit, GrooveDrumKitSpec } from './corpus100';
import type { DrumKitVariantIndex, DrumPiece, FillArchetypeId, GrooveModeId } from './types';

// Straight 16th-note masks from the AFE GrooveContract 2.0 handover, before the master clock.
const scores = [
  { name: '90s MPC 切音闭镲+偶小节4a摇摆弱击 (DJ Premier Chop)',
    kick_mask_a: 0x0041, kick_mask_b: 0x0441, bass_follow_mask_a: 0x0041, bass_follow_mask_b: 0x0441, drum_only_kick_mask_a: 0x0000, drum_only_kick_mask_b: 0x0000,
    snare_mask: 0x1010, ghost_mask: 0x8000, hat_mask: 0x1555, open_hat_mask: 0x0000, pedal_hat_mask: 0x0000,
    top_piece: 'closed_hat', open_top_piece: 'open_hat', snare_piece: 'snare', ghost_piece: 'side_stick', program: 0 as const },
  { name: 'J Dilla 疏朗四分叮叮镲+2/4边击 (Dilla Quarter Ride)',
    kick_mask_a: 0x0041, kick_mask_b: 0x8441, bass_follow_mask_a: 0x0041, bass_follow_mask_b: 0x0441, drum_only_kick_mask_a: 0x0000, drum_only_kick_mask_b: 0x8000,
    snare_mask: 0x1010, ghost_mask: 0x0000, hat_mask: 0x1111, open_hat_mask: 0x0000, pedal_hat_mask: 0x4040,
    top_piece: 'ride', open_top_piece: 'ride', snare_piece: 'side_stick', ghost_piece: 'side_stick', program: 0 as const },
  { name: 'Nujabes 8分闭镲+第3拍半速军鼓 (Chillhop)',
    kick_mask_a: 0x0041, kick_mask_b: 0x0441, bass_follow_mask_a: 0x0041, bass_follow_mask_b: 0x0441, drum_only_kick_mask_a: 0x0000, drum_only_kick_mask_b: 0x0000,
    snare_mask: 0x0100, ghost_mask: 0x0000, hat_mask: 0x5555, open_hat_mask: 0x0000, pedal_hat_mask: 0x0000,
    top_piece: 'closed_hat', open_top_piece: 'open_hat', snare_piece: 'snare', ghost_piece: 'side_stick', program: 25 as const },
  { name: 'Idealism 四分叮叮镲+第3拍边击 (Rainy Quarter Ride)',
    kick_mask_a: 0x0001, kick_mask_b: 0x0041, bass_follow_mask_a: 0x0041, bass_follow_mask_b: 0x0441, drum_only_kick_mask_a: 0x0000, drum_only_kick_mask_b: 0x0000,
    snare_mask: 0x0100, ghost_mask: 0x0000, hat_mask: 0x1111, open_hat_mask: 0x0000, pedal_hat_mask: 0x1010,
    top_piece: 'ride', open_top_piece: 'ride', snare_piece: 'side_stick', ghost_piece: 'side_stick', program: 0 as const },
  { name: '4-Feel Spang-a-Lang 叮叮镲行走摇摆 (Jimmy Cobb / Ed Thigpen)',
    kick_mask_a: 0x0101, kick_mask_b: 0x1111, bass_follow_mask_a: 0x1111, bass_follow_mask_b: 0x1111, drum_only_kick_mask_a: 0x0000, drum_only_kick_mask_b: 0x0000,
    snare_mask: 0x4000, ghost_mask: 0x0040, hat_mask: 0x5151, open_hat_mask: 0x0000, pedal_hat_mask: 0x1010,
    top_piece: 'ride', open_top_piece: 'ride', snare_piece: 'side_stick', ghost_piece: 'side_stick', program: 32 as const },
  { name: '4-Feel 右手闭镲计时+左手钢刷切分应答 (Philly Joe Brush Answer)',
    kick_mask_a: 0x0101, kick_mask_b: 0x4101, bass_follow_mask_a: 0x1111, bass_follow_mask_b: 0x1111, drum_only_kick_mask_a: 0x0000, drum_only_kick_mask_b: 0x4000,
    snare_mask: 0x1040, ghost_mask: 0x4000, hat_mask: 0x5151, open_hat_mask: 0x4000, pedal_hat_mask: 0x1010,
    top_piece: 'closed_hat', open_top_piece: 'open_hat', snare_piece: 'brush_swirl', ghost_piece: 'side_stick', program: 40 as const },
  { name: 'Bill Evans Trio 持续钢刷声床 2-Feel (PC40 Quarter Swirl + Swung Tap)',
    kick_mask_a: 0x0101, kick_mask_b: 0x0101, bass_follow_mask_a: 0x0101, bass_follow_mask_b: 0x0101, drum_only_kick_mask_a: 0x0000, drum_only_kick_mask_b: 0x0000,
    snare_mask: 0x5050, ghost_mask: 0x0000, hat_mask: 0x1111, open_hat_mask: 0x0000, pedal_hat_mask: 0x1010,
    top_piece: 'brush_swirl', open_top_piece: 'brush_swirl', snare_piece: 'brush_tap', ghost_piece: 'side_stick', program: 40 as const },
  { name: 'Ahmad Jamal Trio 留白切分 2-Feel (Vernel Fournier Pershing Trio)',
    kick_mask_a: 0x0101, kick_mask_b: 0x0141, bass_follow_mask_a: 0x0101, bass_follow_mask_b: 0x0101, drum_only_kick_mask_a: 0x0000, drum_only_kick_mask_b: 0x0040,
    snare_mask: 0x0410, ghost_mask: 0x4000, hat_mask: 0x1151, open_hat_mask: 0x0000, pedal_hat_mask: 0x1010,
    top_piece: 'ride', open_top_piece: 'ride', snare_piece: 'brush_swirl', ghost_piece: 'side_stick', program: 40 as const },
  { name: 'Questlove 2a鬼音+偶小节1a独踩灵魂袋 (Voodoo Pocket)',
    kick_mask_a: 0x0441, kick_mask_b: 0x0409, bass_follow_mask_a: 0x0441, bass_follow_mask_b: 0x0409, drum_only_kick_mask_a: 0x0000, drum_only_kick_mask_b: 0x0000,
    snare_mask: 0x1010, ghost_mask: 0x0080, hat_mask: 0x5555, open_hat_mask: 0x4000, pedal_hat_mask: 0x0000,
    top_piece: 'closed_hat', open_top_piece: 'open_hat', snare_piece: 'snare', ghost_piece: 'side_stick', program: 0 as const },
  { name: 'Erykah Badu 四分叮叮镲+2a灵魂边击 (Warm Rim Soul)',
    kick_mask_a: 0x0401, kick_mask_b: 0x0449, bass_follow_mask_a: 0x0401, bass_follow_mask_b: 0x0409, drum_only_kick_mask_a: 0x0000, drum_only_kick_mask_b: 0x0040,
    snare_mask: 0x1010, ghost_mask: 0x0080, hat_mask: 0x1511, open_hat_mask: 0x0000, pedal_hat_mask: 0x1010,
    top_piece: 'ride', open_top_piece: 'open_hat', snare_piece: 'side_stick', ghost_piece: 'side_stick', program: 8 as const },
  { name: 'H.E.R. 极简慢速16分 2a前导鬼音+偶小节4a挑拍 (Slow-Jam Pocket)',
    kick_mask_a: 0x0441, kick_mask_b: 0x8441, bass_follow_mask_a: 0x0441, bass_follow_mask_b: 0x0441, drum_only_kick_mask_a: 0x0000, drum_only_kick_mask_b: 0x8000,
    snare_mask: 0x0100, ghost_mask: 0x0080, hat_mask: 0x5555, open_hat_mask: 0x4000, pedal_hat_mask: 0x0000,
    top_piece: 'closed_hat', open_top_piece: 'open_hat', snare_piece: 'snare', ghost_piece: 'side_stick', program: 0 as const },
  { name: 'Daniel Caesar 疏朗叮叮镲+3a钢刷呼吸 (Gospel Slow Bell Rim)',
    kick_mask_a: 0x0041, kick_mask_b: 0x8441, bass_follow_mask_a: 0x0041, bass_follow_mask_b: 0x0441, drum_only_kick_mask_a: 0x0000, drum_only_kick_mask_b: 0x8000,
    snare_mask: 0x0100, ghost_mask: 0x0800, hat_mask: 0x5151, open_hat_mask: 0x0000, pedal_hat_mask: 0x1010,
    top_piece: 'ride', open_top_piece: 'ride', snare_piece: 'side_stick', ghost_piece: 'brush_swirl', program: 40 as const },
  { name: '录音室 8分闭镲+2/4满军鼓 (Pop Studio Straight)',
    kick_mask_a: 0x0141, kick_mask_b: 0x0141, bass_follow_mask_a: 0x0141, bass_follow_mask_b: 0x0141, drum_only_kick_mask_a: 0x0000, drum_only_kick_mask_b: 0x0000,
    snare_mask: 0x1010, ghost_mask: 0x0000, hat_mask: 0x5555, open_hat_mask: 0x0000, pedal_hat_mask: 0x0000,
    top_piece: 'closed_hat', open_top_piece: 'open_hat', snare_piece: 'snare', ghost_piece: 'side_stick', program: 8 as const },
  { name: '流行主歌四分闭镲+2/4边击留白 (Pop Verse Cross-Stick)',
    kick_mask_a: 0x0041, kick_mask_b: 0x0141, bass_follow_mask_a: 0x0041, bass_follow_mask_b: 0x0141, drum_only_kick_mask_a: 0x0000, drum_only_kick_mask_b: 0x0000,
    snare_mask: 0x1010, ghost_mask: 0x0000, hat_mask: 0x5111, open_hat_mask: 0x4000, pedal_hat_mask: 0x0000,
    top_piece: 'closed_hat', open_top_piece: 'open_hat', snare_piece: 'side_stick', ghost_piece: 'side_stick', program: 24 as const },
  { name: '抒情副歌 16分平直闭镲+稳健八分底鼓 (Ballad 16th Hats)',
    kick_mask_a: 0x0501, kick_mask_b: 0x0141, bass_follow_mask_a: 0x0501, bass_follow_mask_b: 0x0141, drum_only_kick_mask_a: 0x0000, drum_only_kick_mask_b: 0x0000,
    snare_mask: 0x1010, ghost_mask: 0x0000, hat_mask: 0xFFFF, open_hat_mask: 0x4000, pedal_hat_mask: 0x0000,
    top_piece: 'closed_hat', open_top_piece: 'open_hat', snare_piece: 'snare', ghost_piece: 'side_stick', program: 8 as const },
  { name: '大抒情高潮 8分叮叮镲+2/4脚镲 (Soaring 8th Ride Chorus)',
    kick_mask_a: 0x0141, kick_mask_b: 0x0541, bass_follow_mask_a: 0x0141, bass_follow_mask_b: 0x0141, drum_only_kick_mask_a: 0x0000, drum_only_kick_mask_b: 0x0400,
    snare_mask: 0x1010, ghost_mask: 0x0000, hat_mask: 0x5555, open_hat_mask: 0x0000, pedal_hat_mask: 0x1010,
    top_piece: 'ride', open_top_piece: 'open_hat', snare_piece: 'snare', ghost_piece: 'side_stick', program: 16 as const },
  { name: '久石让 8分轻闭镲与1/3极简底鼓 (Acoustic Soft Pulse)',
    kick_mask_a: 0x0101, kick_mask_b: 0x0101, bass_follow_mask_a: 0x0101, bass_follow_mask_b: 0x0101, drum_only_kick_mask_a: 0x0000, drum_only_kick_mask_b: 0x0000,
    snare_mask: 0x1010, ghost_mask: 0x0040, hat_mask: 0x5555, open_hat_mask: 0x0000, pedal_hat_mask: 0x0000,
    top_piece: 'closed_hat', open_top_piece: 'open_hat', snare_piece: 'snare', ghost_piece: 'brush_swirl', program: 0 as const },
  { name: '坂本龙一 四分叮叮镲+2/4钢刷轻抚 (Zen Quarter Brush)',
    kick_mask_a: 0x0001, kick_mask_b: 0x0101, bass_follow_mask_a: 0x0101, bass_follow_mask_b: 0x0101, drum_only_kick_mask_a: 0x0000, drum_only_kick_mask_b: 0x0000,
    snare_mask: 0x1010, ghost_mask: 0x0000, hat_mask: 0x1111, open_hat_mask: 0x0000, pedal_hat_mask: 0x1010,
    top_piece: 'ride', open_top_piece: 'ride', snare_piece: 'brush_swirl', ghost_piece: 'brush_swirl', program: 40 as const },
  { name: '新海诚 呼吸留白闭镲+1/2&心跳底鼓 (Breathing Heartbeat Half-Time)',
    kick_mask_a: 0x0041, kick_mask_b: 0x1041, bass_follow_mask_a: 0x0041, bass_follow_mask_b: 0x0041, drum_only_kick_mask_a: 0x0000, drum_only_kick_mask_b: 0x1000,
    snare_mask: 0x0100, ghost_mask: 0x0000, hat_mask: 0x0505, open_hat_mask: 0x0000, pedal_hat_mask: 0x0000,
    top_piece: 'closed_hat', open_top_piece: 'open_hat', snare_piece: 'snare', ghost_piece: 'side_stick', program: 0 as const },
  { name: '宽银幕二分叮叮镲+第3拍边击深海脉冲 (Widescreen Half-Note Ride)',
    kick_mask_a: 0x0041, kick_mask_b: 0x0141, bass_follow_mask_a: 0x0041, bass_follow_mask_b: 0x0041, drum_only_kick_mask_a: 0x0000, drum_only_kick_mask_b: 0x0100,
    snare_mask: 0x0100, ghost_mask: 0x0000, hat_mask: 0x0101, open_hat_mask: 0x0000, pedal_hat_mask: 0x1000,
    top_piece: 'ride', open_top_piece: 'ride', snare_piece: 'side_stick', ghost_piece: 'side_stick', program: 0 as const },
] as const;

const GROOVE_ORDER: readonly GrooveModeId[] = [
  'boombap', 'lofi_halftime', 'jazz', 'jazz_bossa', 'rnb',
  'rnb_halftime', 'pop', 'pop_16th_ballad', 'pianosong', 'pianosong_cinematic',
];

const FILL_ARCHETYPES: readonly FillArchetypeId[] = [
  'FILL_LOFI_CHOP_2_4',
  'FILL_LOFI_HALFTIME_DROP',
  'FILL_JAZZ_4FEEL_COMP',
  'FILL_JAZZ_2FEEL_BRUSH',
  'FILL_RNB_LINEAR_POCKET',
  'FILL_RNB_HALFTIME_SWELL',
  'FILL_POP_8TH_TOM',
  'FILL_POP_16TH_LINEAR',
  'FILL_PIANO_NEGATIVE_SPACE',
  'FILL_PIANO_NEGATIVE_SPACE',
];

type Score = (typeof scores)[number];
function strokes(s: Score, id: number, even: boolean, hat: readonly number[]) {
  const notes: DrumStepHit[] = [];
  for (let step = 0; step < 16; step++) {
    const bit = 1 << step;
    const add = (piece: DrumPiece, velocity: number, durBeats: number) => notes.push({ step, piece, velocity, durBeats });
    const backbeat = step === 4 || step === 12;
    if (s.open_hat_mask & bit) add(s.open_top_piece, 68, 0.34);
    else if (s.hat_mask & bit) {
      const v = hat[[0, 2, 1, 3][step % 4]];
      if (s.top_piece === 'brush_swirl') add('brush_swirl', backbeat ? 54 : 62, 0.95);
      else add(s.top_piece, v + (backbeat && s.top_piece === 'ride' ? 6 : 0), s.top_piece === 'ride' ? 0.22 : 0.16);
    }
    if (s.pedal_hat_mask & bit) add('pedal_hat', 62, 0.14);
    if ((even ? s.kick_mask_b : s.kick_mask_a) & bit) {
      const vel = (id >> 1) === 2 ? (step ? 68 : 82) : step === 0 ? 106 : step === 6 || step === 10 ? 98 : 90;
      add('kick', vel, 0.38);
    }
    if (s.snare_mask & bit) {
      if (s.snare_piece === 'brush_tap') add('brush_tap', backbeat ? 68 : 54, backbeat ? 0.18 : 0.14);
      else if (s.snare_piece === 'brush_swirl') add('brush_swirl', 76, 0.42);
      else add(s.snare_piece, s.snare_piece === 'side_stick' || (id >> 1) === 8 ? 84 : step === 4 ? 98 : 104, 0.32);
    } else if ((s.ghost_mask & bit) && !(id === 0 && step === 15 && !even)) {
      // GK-08A uses standard kit. Play its quiet answer as a side stick, GM 37.
      add(id === 16 ? 'side_stick' : s.ghost_piece, (step % 2 ? 52 : 42) + (s.ghost_piece === 'brush_swirl' ? 2 : 0), 0.14);
    }
  }
  return notes;
}

function cadence(preset: number, s: Score): DrumStepHit[] {
  const hit = (step: number, piece: DrumPiece, velocity: number, durBeats: number) => ({ step, piece, velocity, durBeats });
  const snare = s.snare_piece, ghost = s.ghost_piece;
  switch (preset) {
    case 0: return [hit(12,snare,92,.24), hit(15,'kick',86,.22), hit(15,ghost,56,.14)];
    case 1: return [hit(15,'kick',82,.24), hit(15,ghost,46,.14)];
    case 2: return [hit(12,s.top_piece,76,.22), hit(12,'pedal_hat',62,.14), hit(14,s.top_piece,62,.18), hit(14,snare,74,.24)];
    case 3: return [hit(12,s.top_piece,58,s.top_piece === 'brush_swirl' ? .95 : .22), hit(12,'pedal_hat',58,.14), hit(14,snare,62,.22)];
    case 4: return [hit(12,snare,96,.28), hit(13,ghost,48,.14), hit(15,'kick',88,.24)];
    case 5: return [hit(12,ghost,48,.16), hit(14,s.open_top_piece,64,.36), hit(15,'kick',84,.24)];
    case 6: return [hit(12,snare,94,.30), hit(14,'tom_low',86,.30)];
    case 7: return [hit(12,snare,94,.24), hit(14,'tom_hi',82,.22), hit(15,'tom_low',90,.26)];
    default: return [];
  }
}
function sectionCadence(preset: number, s: Score): DrumStepHit[] {
  const hit = (step: number, piece: DrumPiece, velocity: number, durBeats: number) => ({ step, piece, velocity, durBeats });
  const snare = s.snare_piece, ghost = s.ghost_piece;
  switch (preset) {
    case 0: return [hit(12,ghost,54,.14), hit(13,snare,74,.20), hit(14,snare,90,.24), hit(15,'kick',88,.22)];
    case 1: return [hit(12,ghost,52,.16), hit(14,'tom_low',72,.26), hit(15,'kick',84,.24)];
    case 2: return [hit(12,s.top_piece,76,.22), hit(12,'pedal_hat',62,.14), hit(13,'tom_hi',68,.20), hit(14,snare,76,.24), hit(15,'kick',66,.20)];
    case 3: return [hit(12,s.top_piece,58,s.top_piece === 'brush_swirl' ? .95 : .22), hit(12,'pedal_hat',58,.14), hit(14,snare,66,.22), hit(15,'kick',58,.20)];
    case 4: return [hit(12,s.open_top_piece,68,.30), hit(13,ghost,52,.14), hit(14,'tom_low',80,.24), hit(15,'kick',90,.24)];
    case 5: return [hit(12,ghost,52,.16), hit(13,ghost,46,.14), hit(14,s.open_top_piece,68,.34), hit(15,'kick',86,.24)];
    case 6: return [hit(12,snare,94,.24), hit(13,'tom_hi',84,.22), hit(14,'tom_low',90,.26), hit(15,snare,92,.22)];
    case 7: return [hit(12,snare,94,.22), hit(13,'tom_hi',86,.20), hit(14,'tom_mid',88,.22), hit(15,'tom_low',92,.24)];
    default: return [];
  }
}

const hatVelocities: [number, number, number, number][] = [
  [78, 52, 46, 54], [68, 46, 42, 46], [72, 62, 48, 56], [66, 52, 44, 48], [74, 52, 44, 58], [70, 50, 42, 52], [74, 52, 46, 50], [76, 60, 44, 48], [66, 48, 42, 46], [68, 50, 42, 52]
];

export function buildAfeDrumKits(): GrooveDrumKitSpec[] {
  return scores.map((s, id) => {
    const gk = id >> 1;
    const variant = (id & 1) as DrumKitVariantIndex;
    const fillPreset = (gk >= 8 ? 8 : gk) as GrooveDrumKitSpec['fillPreset'];
    const hat = hatVelocities[gk];
    return {
      id,
      groove: GROOVE_ORDER[gk],
      variant,
      code: `GK-0${gk}${variant ? 'B' : 'A'}`,
      name: s.name,
      drummerReference: 'AFE 两小节鼓谱 · ' + s.name,
      program: s.program,
      topPiece: s.top_piece,
      openTopPiece: s.open_top_piece,
      snarePiece: s.snare_piece,
      ghostPiece: id === 16 ? 'side_stick' : s.ghost_piece,
      kickMaskA: s.kick_mask_a,
      kickMaskB: s.kick_mask_b,
      bass_follow_mask: s.bass_follow_mask_a | s.bass_follow_mask_b,
      bass_follow_mask_a: s.bass_follow_mask_a,
      bass_follow_mask_b: s.bass_follow_mask_b,
      drum_only_kick_mask: s.drum_only_kick_mask_a | s.drum_only_kick_mask_b,
      drum_only_kick_mask_a: s.drum_only_kick_mask_a,
      drum_only_kick_mask_b: s.drum_only_kick_mask_b,
      snareMask: s.snare_mask,
      ghostMask: s.ghost_mask,
      hatMask: s.hat_mask,
      openHatMask: s.open_hat_mask,
      pedalHatMask: s.pedal_hat_mask,
      stepHits: strokes(s, id, false, hat),
      evenStepHits: strokes(s, id, true, hat),
      fillPreset,
      fillArchetype: FILL_ARCHETYPES[gk],
      fillHits: cadence(fillPreset, s),
      sectionFillHits: sectionCadence(fillPreset, s),
      smallFillCutStep: 12,
      bigFillCutStep: 12,
    };
  });
}
