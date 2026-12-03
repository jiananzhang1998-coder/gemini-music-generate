import { GROOVE_MODE_META } from './corpus100';
import {
  BassNoteEvent,
  BassStyleTimbre,
  BassTrackMode,
  ChordEvent,
  DrumKitVariantIndex,
  GrooveContract,
  GrooveModeId,
  PianoNoteEvent,
  RhythmAlignmentRole,
} from './types';

export type WarpBeatFn = (
  straightBeat: number,
  role: RhythmAlignmentRole,
  contract: GrooveContract,
  drumsEnabled: boolean,
  tempoBpm?: number
) => number;

export interface BassStyleProfileSpec {
  timbre: BassStyleTimbre;
  gmProgram: number; // 0-indexed GM Program Change
  baseVelocity: number;
  pianosongPolicy: 'always' | 'off_auto' | 'climax_only' | 'pre_chorus_up';
  label: string;
}

export const BASS_STYLE_PROFILES: Record<GrooveModeId, BassStyleProfileSpec> = {
  boombap: {
    timbre: 'finger_electric',
    gmProgram: 33, // Electric Bass (Finger)
    baseVelocity: 94,
    pianosongPolicy: 'always',
    label: 'Boom Bap 0/7/10 锁底鼓低音',
  },
  lofi_halftime: {
    timbre: 'sub_sine',
    gmProgram: 38, // Synth Sub Bass
    baseVelocity: 90,
    pianosongPolicy: 'always',
    label: 'Halftime 亚低音延留 + 14 导音',
  },
  jazz: {
    timbre: 'upright_acoustic',
    gmProgram: 32, // Acoustic Upright Bass
    baseVelocity: 88,
    pianosongPolicy: 'always',
    label: '4-Feel Walking Bass (-3t 推进)',
  },
  jazz_bossa: {
    timbre: 'upright_acoustic',
    gmProgram: 32, // Acoustic Upright Bass
    baseVelocity: 86,
    pianosongPolicy: 'always',
    label: 'Bossa 0/6/8/14 根五心跳',
  },
  rnb: {
    timbre: 'finger_electric',
    gmProgram: 33, // Electric Bass (Finger)
    baseVelocity: 94,
    pianosongPolicy: 'always',
    label: 'Neo-Soul 16分口袋 + 高八度跳音',
  },
  rnb_halftime: {
    timbre: 'sub_sine',
    gmProgram: 35, // Fretless Bass
    baseVelocity: 92,
    pianosongPolicy: 'always',
    label: 'Slow-Jam 无品贝斯 (Fretless)',
  },
  pop: {
    timbre: 'finger_electric',
    gmProgram: 33, // Finger Electric Bass
    baseVelocity: 94,
    pianosongPolicy: 'always',
    label: 'Pop 8分驱动 (副歌自动八度抬升)',
  },
  pop_16th_ballad: {
    timbre: 'finger_electric',
    gmProgram: 33, // Finger Electric Bass
    baseVelocity: 90,
    pianosongPolicy: 'always',
    label: 'Ballad 绵长根音 + 五音过渡',
  },
  pianosong: {
    timbre: 'upright_acoustic',
    gmProgram: 42, // Cello (auto OFF to preserve pure solo piano)
    baseVelocity: 76,
    pianosongPolicy: 'off_auto',
    label: '独奏钢琴自动静默 (手动开启大提琴托底)',
  },
  pianosong_cinematic: {
    timbre: 'upright_acoustic',
    gmProgram: 43, // Contrabass (silent intro bars in long forms, smooth entry after)
    baseVelocity: 84,
    pianosongPolicy: 'pre_chorus_up',
    label: '影视低音提琴 (长曲式开场留白后切入)',
  },
};

function createBassSubRng(seed: number): () => number {
  let s = (seed >>> 0) || 0x42415353;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normPc(pc: number): number {
  return ((pc % 12) + 12) % 12;
}

function clampBassMidi(pc: number, minMidi: number, maxMidi: number, refMidi?: number): number {
  const targetPc = normPc(pc);
  let best = -1;
  let bestScore = 9999;
  const center = refMidi ?? Math.min(41, minMidi + 5);
  for (let m = minMidi; m <= maxMidi; m++) {
    if (normPc(m) !== targetPc) continue;
    const upperPenalty = m >= 48 ? 8 : 0;
    const score = Math.abs(m - center) + upperPenalty;
    if (score < bestScore) {
      bestScore = score;
      best = m;
    }
  }
  if (best >= 0) return best;
  let m = 36 + targetPc;
  while (m < minMidi) m += 12;
  while (m > maxMidi) m -= 12;
  return m;
}

export function shouldEnableBassForChord(
  groove: GrooveModeId,
  bassMode: BassTrackMode,
  cycleIndex: number,
  totalCycles: number,
  drumsEnabled: boolean,
  barNumber = 1,
  barEnergy = 0.78,
  totalBars = 8
): boolean {
  if (bassMode === 'off') return false;
  if (bassMode === 'on') return true;

  const policy = BASS_STYLE_PROFILES[groove]?.pianosongPolicy ?? 'always';
  if (policy === 'always') return true;
  if (policy === 'off_auto') return false; // piano_cantabile keeps pure solo piano in auto mode
  if (!drumsEnabled) return false;
  if (policy === 'climax_only') {
    return totalCycles >= 3 ? cycleIndex === totalCycles - 2 || cycleIndex === 2 : cycleIndex >= 1;
  }
  // piano_cinematic: in long forms (12/32 bars), keep first 4 bars silent when energy < 0.6
  if (totalBars >= 12 && barNumber <= 4 && barEnergy < 0.6) {
    return false;
  }
  return cycleIndex >= 1 || totalCycles === 1;
}

function resolveBassFifthMidi(
  chord: ChordEvent,
  rootBassMidi: number,
  minMidi: number,
  maxMidi: number
): number {
  const fifthInterval = chord.intervals.includes(6)
    ? 6
    : chord.intervals.includes(8)
      ? 8
      : 7;
  const fifthPc = normPc(chord.rootPc + fifthInterval);
  const up = rootBassMidi + fifthInterval;
  if (up <= Math.max(maxMidi, 50)) return up;
  const down = rootBassMidi - (12 - fifthInterval);
  if (down >= minMidi) return down;
  return clampBassMidi(fifthPc, minMidi, maxMidi, rootBassMidi);
}

function resolveBassThirdMidi(
  chord: ChordEvent,
  rootBassMidi: number,
  minMidi: number,
  maxMidi: number
): number {
  const thirdIv = chord.intervals.includes(3)
    ? 3
    : chord.intervals.includes(4)
      ? 4
      : chord.intervals.includes(5)
        ? 5
        : 2;
  return clampBassMidi(normPc(chord.rootPc + thirdIv), minMidi, maxMidi, rootBassMidi + 3);
}

export function generateBassTrack(params: {
  chords: ChordEvent[];
  groove: GrooveModeId;
  drumVariant: DrumKitVariantIndex;
  drumsEnabled: boolean;
  bassMode: BassTrackMode;
  tempoBpm: number;
  keyRootPc: number;
  fillBarsSet: Set<number>;
  warpBeat: WarpBeatFn;
  seed?: number;
  barEnergies?: number[];
}): {
  bassNotes: BassNoteEvent[];
  bassActiveBars: Set<number>;
  activeBassEnabled: boolean;
  bassTimbre: BassStyleTimbre;
  bassProgram: number;
} {
  const {
    chords,
    groove,
    drumsEnabled,
    bassMode,
    tempoBpm,
    fillBarsSet,
    warpBeat,
    seed = 0x42415353,
    barEnergies,
  } = params;

  const profile = BASS_STYLE_PROFILES[groove] ?? BASS_STYLE_PROFILES.boombap;
  const contract = GROOVE_MODE_META[groove].contract;
  const [regLo, regHi] = contract.bassRegisterMidi; // A1..B2 (33..47)
  const totalCycles = Math.max(1, ...chords.map((c) => c.cycleIndex + 1));
  const totalBars = Math.max(4, ...chords.map((c) => c.bar));
  const rng = createBassSubRng(seed);

  const bassNotes: BassNoteEvent[] = [];
  let prevBassMidi = clampBassMidi(chords[0]?.bassPc ?? 0, regLo, regHi);
  let noteCounter = 0;

  chords.forEach((chord, idx) => {
    const barEnergy = barEnergies?.[chord.bar - 1] ?? 0.78;
    const enabledForWindow = shouldEnableBassForChord(
      groove,
      bassMode,
      chord.cycleIndex,
      totalCycles,
      drumsEnabled,
      chord.bar,
      barEnergy,
      totalBars
    );
    if (!enabledForWindow) return;

    const nextChord = chords[(idx + 1) % chords.length];
    const isFillBar = drumsEnabled && fillBarsSet.has(chord.bar);
    const chordEnd = chord.beatStart + chord.durationBeats;
    const velBase = Math.max(58, Math.min(102, Math.round(74 + barEnergy * 24)));

    const rootMidi = clampBassMidi(chord.bassPc, regLo, regHi, prevBassMidi);
    const nextRootMidi = clampBassMidi(nextChord.bassPc, regLo, regHi, rootMidi);
    const fifthMidi = resolveBassFifthMidi(chord, rootMidi, regLo, regHi);
    const thirdMidi = resolveBassThirdMidi(chord, rootMidi, regLo, regHi);

    // Closest chromatic leading tone (nextRoot ± 1) to current rootMidi (Reference MD Section 4.2.1)
    const leadLow = nextRootMidi - 1;
    const leadHigh = nextRootMidi + 1;
    const closestLeading =
      Math.abs(leadLow - rootMidi) <= Math.abs(leadHigh - rootMidi) ? leadLow : leadHigh;
    const walkingApproach = Math.max(32, Math.min(52, closestLeading));

    const humanizeMax = contract.humanizeMaxBeats ?? 0.01;
    const pushBass = (
      midi: number,
      straightBeat: number,
      durBeats: number,
      vel: number,
      role: BassNoteEvent['role'],
      allowOctaveJump = false
    ) => {
      if (straightBeat < chord.beatStart - 0.001 || straightBeat >= chordEnd - 0.04) return;
      const warped = warpBeat(straightBeat, 'BASS', contract, drumsEnabled, tempoBpm);
      const humOffset = humanizeMax > 0 ? (rng() * 2 - 1) * humanizeMax : 0;
      const safeStart = Math.max(0, Math.round((warped + humOffset) * 10000) / 10000);
      const maxDur = Math.max(0.14, chordEnd - safeStart - 0.02);
      const clippedDur = Math.max(0.14, Math.min(durBeats, maxDur));
      const velJitter = Math.round((rng() * 2 - 1) * 3);
      const upperCap = allowOctaveJump ? 55 : Math.max(regHi, 50);
      bassNotes.push({
        id: `bass-${noteCounter++}`,
        chordId: chord.id,
        midi: Math.max(regLo - 1, Math.min(upperCap, midi)),
        startBeat: safeStart,
        durationBeats: Math.round(clippedDur * 10000) / 10000,
        velocity: Math.max(46, Math.min(108, Math.round(vel + velJitter))),
        role,
      });
      prevBassMidi = rootMidi;
    };

    // 1. Jazz Swing — True Quarter-Note Walking Bass (Reference MD Section 4.2.1)
    if (groove === 'jazz') {
      const numBeats = Math.max(1, Math.floor(chord.durationBeats));
      for (let b = 0; b < numBeats; b++) {
        const sb = chord.beatStart + b;
        let pitch = rootMidi;
        let role: BassNoteEvent['role'] = 'root';
        let vel = velBase;
        if (b === 0) {
          pitch = rootMidi;
          role = 'root';
          vel = velBase + 8;
        } else if (b === numBeats - 1 && numBeats >= 2) {
          pitch = walkingApproach;
          role = 'walking_step';
          vel = velBase - 2;
        } else if (b === 1) {
          pitch = rng() < 0.55 ? thirdMidi : fifthMidi;
          role = 'walking_step';
          vel = velBase - 4;
        } else {
          pitch = fifthMidi;
          role = 'fifth';
          vel = velBase - 2;
        }
        pushBass(pitch, sb, 0.9, vel, role);
      }
      return;
    }

    // 2. Jazz Bossa — Latin Root-Fifth Heartbeat 0 / 6 / 8 / 14 (locked to Surdo Kick!)
    if (groove === 'jazz_bossa') {
      const bossaFifth = fifthMidi > 50 ? fifthMidi - 12 : fifthMidi;
      if (chord.durationBeats >= 4) {
        pushBass(rootMidi, chord.beatStart, 1.375, velBase + 6, 'root');
        pushBass(bossaFifth, chord.beatStart + 1.5, 0.5, velBase - 6, 'fifth');
        pushBass(bossaFifth, chord.beatStart + 2.0, 1.375, velBase + 2, 'fifth');
        if (!isFillBar) {
          pushBass(rootMidi, chord.beatStart + 3.5, 0.5, velBase - 4, 'root');
        }
      } else {
        pushBass(rootMidi, chord.beatStart, Math.max(0.5, chord.durationBeats - 0.55), velBase + 4, 'root');
        if (chord.durationBeats >= 2) {
          pushBass(bossaFifth, chordEnd - 0.5, 0.45, velBase - 6, 'fifth');
        }
      }
      return;
    }

    // 3A. Lo-Fi Boom Bap — Kick-Locked 0 / 7 / 10 / 15
    if (groove === 'boombap') {
      if (chord.durationBeats >= 4) {
        pushBass(rootMidi, chord.beatStart, 1.625, velBase + 6, 'root');
        if (rng() < 0.65) {
          pushBass(fifthMidi, chord.beatStart + 1.75, 0.625, velBase - 8, 'fifth');
        }
        pushBass(rootMidi, chord.beatStart + 2.5, 1.125, velBase + 2, 'root');
        if (rng() < 0.4) {
          const popPitch = rootMidi + 12 <= 54 ? rootMidi + 12 : fifthMidi;
          pushBass(popPitch, chord.beatStart + 3.75, 0.25, velBase - 12, 'pickup_4a', true);
        }
      } else {
        pushBass(rootMidi, chord.beatStart, Math.max(0.5, chord.durationBeats - 0.1), velBase + 4, 'root');
      }
      return;
    }

    // 3B. Lo-Fi Halftime — Long Sub Root 0 / 10 / 14 descending half-step
    if (groove === 'lofi_halftime') {
      if (chord.durationBeats >= 4) {
        pushBass(rootMidi, chord.beatStart, 2.375, velBase + 6, 'root');
        pushBass(rootMidi, chord.beatStart + 2.5, 1.125, velBase, 'root');
        if (rng() < 0.45) {
          pushBass(Math.max(32, nextRootMidi - 1), chord.beatStart + 3.5, 0.45, velBase - 10, 'pickup_4a');
        }
      } else {
        pushBass(rootMidi, chord.beatStart, Math.max(0.5, chord.durationBeats - 0.08), velBase + 4, 'root');
      }
      return;
    }

    // 4. R&B / Neo-Soul & Slow-Jam — 0 / 7(octave pop) / 10 / 14(whole-step anticipation)
    if (groove === 'rnb' || groove === 'rnb_halftime') {
      if (chord.durationBeats >= 4) {
        pushBass(rootMidi, chord.beatStart, 1.375, velBase + 6, 'root');
        const octOrFifth = rootMidi + 12 <= 54 ? rootMidi + 12 : fifthMidi;
        pushBass(octOrFifth, chord.beatStart + 1.75, 0.55, velBase - 6, 'fifth', true);
        pushBass(rootMidi, chord.beatStart + 2.5, 1.0, velBase + 2, 'root');
        if (rng() < 0.6) {
          const wholeStepLead = nextRootMidi > rootMidi ? nextRootMidi - 2 : nextRootMidi + 2;
          pushBass(Math.max(32, Math.min(50, wholeStepLead)), chord.beatStart + 3.5, 0.45, velBase - 8, 'pickup_4a');
        }
      } else {
        pushBass(rootMidi, chord.beatStart, Math.max(0.45, chord.durationBeats - 0.55), velBase + 4, 'root');
        if (chord.durationBeats >= 2) {
          pushBass(fifthMidi, chordEnd - 0.5, 0.45, velBase - 6, 'fifth');
        }
      }
      return;
    }

    // 5A. Pop Straight 8 — Driving 8ths + automatic Chorus octave pop (energy > 0.85)
    if (groove === 'pop') {
      const steps8 = Math.max(1, Math.round(chord.durationBeats * 2));
      const highEnergyChorus = barEnergy > 0.85;
      for (let i = 0; i < steps8; i++) {
        const sb = chord.beatStart + i * 0.5;
        const isDownbeat = i % 2 === 0;
        const octaveJump = highEnergyChorus && !isDownbeat && rootMidi + 12 <= 55;
        const pitch = octaveJump ? rootMidi + 12 : rootMidi;
        const vel = isDownbeat ? velBase + 8 : velBase - 8;
        pushBass(pitch, sb, 0.4375, vel, octaveJump ? 'fifth' : 'root', octaveJump);
      }
      return;
    }

    // 5B. Pop Ballad — Sustained 10-step root + gentle step-10 fifth transition
    if (groove === 'pop_16th_ballad') {
      if (chord.durationBeats >= 4) {
        pushBass(rootMidi, chord.beatStart, 2.35, velBase + 4, 'root');
        pushBass(fifthMidi, chord.beatStart + 2.5, 1.4, velBase - 6, 'fifth');
      } else {
        pushBass(rootMidi, chord.beatStart, Math.max(0.5, chord.durationBeats * 0.94), velBase + 4, 'root');
      }
      return;
    }

    // 6. Piano Song (Cantabile / Cinematic) — 96% Sustained Cello / Contrabass Pedal
    pushBass(rootMidi, chord.beatStart, Math.max(0.5, chord.durationBeats * 0.96), velBase, 'pedal');
  });

  const bassActiveBars = new Set<number>(
    bassNotes.map((b) => Math.floor(b.startBeat / 4) + 1)
  );

  return {
    bassNotes,
    bassActiveBars,
    activeBassEnabled: bassNotes.length > 0,
    bassTimbre: profile.timbre,
    bassProgram: profile.gmProgram,
  };
}

/**
 * Coexistence Layer between Independent Bass (A1..B2, 33..47) and Piano LH:
 * - In band grooves (`drop_root_when_bass_on`, `shell_3_7_only` = Lo-Fi, Jazz, R&B):
 *   whenever Bass is active in a bar, lifts sub-C3 Piano LH notes (< 48) into the clean
 *   C3..B3 (48..59) shell register so Piano LH never muddies the Bass low-end!
 * - In wide-10th grooves (`pop`, `pianosong`), preserves wide-10th span while preventing
 *   semitone/b9 mud collisions and softening downbeat doubling on SAM5504 {46, 92, 127}.
 */
export function applyCompLhBassCoexistence(
  notes: PianoNoteEvent[],
  bassNotes: BassNoteEvent[],
  contract: GrooveContract
): PianoNoteEvent[] {
  if (bassNotes.length === 0) return notes;

  const activeBassBars = new Set<number>(
    bassNotes.map((b) => Math.floor(b.startBeat / 4) + 1)
  );
  const preserveWide10th = contract.compLhAdapt === 'wide_tenth_light_root';

  // Detect per-chord wide-10th LH arpeggios (e.g. PT-01C) so we don't collapse intentional 1-5-9-10 sweeps
  const wide10thChordIds = new Set<string>();
  const lhByChord = new Map<string, number[]>();
  for (const n of notes) {
    if (n.hand !== 'LH') continue;
    const arr = lhByChord.get(n.chordId) ?? [];
    arr.push(n.midi);
    lhByChord.set(n.chordId, arr);
  }
  for (const [cid, midis] of lhByChord.entries()) {
    const uniq = new Set(midis);
    if (uniq.size >= 3 && Math.max(...midis) - Math.min(...midis) >= 12) {
      wide10thChordIds.add(cid);
    }
  }

  const adjusted: PianoNoteEvent[] = [];
  for (const note of notes) {
    if (note.hand !== 'LH') {
      adjusted.push(note);
      continue;
    }

    const noteBar = Math.floor(note.startBeat / 4) + 1;
    const bassActiveInBar = activeBassBars.has(noteBar);
    const overlappingBass = bassNotes.filter(
      (b) =>
        b.startBeat <= note.startBeat + 0.16 &&
        b.startBeat + b.durationBeats > note.startBeat - 0.04
    );

    if (!bassActiveInBar && overlappingBass.length === 0) {
      adjusted.push(note);
      continue;
    }

    let midi = note.midi;
    let collided = false;
    const isWide10thChord = preserveWide10th || wide10thChordIds.has(note.chordId);

    const noteEnd = note.startBeat + note.durationBeats;
    const chordLhMidis = lhByChord.get(note.chordId) ?? [];
    const chordMinLh = chordLhMidis.length > 0 ? Math.min(...chordLhMidis) : note.midi;
    const isLowestChordLh = note.midi === chordMinLh;
    const wouldInvertLhBass = (candidateMidi: number): boolean =>
      isLowestChordLh &&
      chordLhMidis.some((otherMidi) => otherMidi > note.midi && candidateMidi >= otherMidi);

    const wouldClash = (candidateMidi: number): boolean => {
      if (wouldInvertLhBass(candidateMidi)) return true;
      const checkList = (list: PianoNoteEvent[]) =>
        list.some((other) => {
          if (other === note || other.id === note.id) return false;
          const overlaps =
            other.startBeat < noteEnd - 1e-4 &&
            other.startBeat + other.durationBeats > note.startBeat + 1e-4;
          if (!overlaps) return false;
          const diff = Math.abs(other.midi - candidateMidi);
          const low = Math.min(other.midi, candidateMidi);
          if (diff === 0) return true;
          if (diff === 1 && low < 64) return true;
          if (diff === 2 && low < 50) return true;
          if (diff === 13 || diff === 25) return true;
          return false;
        });
      return checkList(notes) || checkList(adjusted);
    };

    // 1. Register separation for Band Grooves (Lo-Fi / Jazz / R&B):
    // Lift sub-C3 Piano LH (< 48) cleanly into C3..B3 (48..59) shell register above A1..B2 Bass,
    // without ever creating a unison, muddy minor-2nd (< E4), low M2 (< D3), or b9 clash!
    if (!isWide10thChord && bassActiveInBar && midi < 48) {
      const lifted = midi + 12;
      if (lifted <= 60 && !wouldClash(lifted)) {
        midi = lifted;
      }
    }

    // 2. Guard against harsh low-end mud collision (m2, M2, minor 9th = 13 semitones)
    if (!preserveWide10th) {
      for (const b of overlappingBass) {
        const diff = Math.abs(midi - b.midi);
        const directedDiff = midi - b.midi;
        if (diff === 1 || diff === 2 || directedDiff === 13) {
          collided = true;
          const targetShifted = midi + 12;
          if (targetShifted <= 64 && !wouldClash(targetShifted)) {
            midi = targetShifted;
          }
        }
      }
    }

    // 3. Soften LH velocity smoothly (preserving continuous 42..98 musical dynamics)
    const bassDoublesDownbeat = overlappingBass.some(
      (b) => Math.abs(b.startBeat - note.startBeat) < 0.08
    );
    const bassDoublesPickup = overlappingBass.some(
      (b) => b.role === 'pickup_4a' && Math.abs(b.startBeat - note.startBeat) <= 0.2
    );

    let vel = note.velocity;
    if (collided || bassDoublesPickup) {
      vel = Math.max(42, vel - 8);
    } else if (bassDoublesDownbeat && midi === note.midi) {
      vel = Math.max(46, vel - 4);
    }

    adjusted.push({
      ...note,
      midi,
      velocity: vel,
    });
  }

  return adjusted;
}


