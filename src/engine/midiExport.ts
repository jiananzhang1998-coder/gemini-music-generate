import { drumProgram, getGrooveDrumKit, GM128_GROOVE_CC_PROFILES, GROOVE_MODE_META } from './corpus100';
import { bassBrightness, PAD_PROGRAM_CATALOG, resolvePadChannelCc } from './instrumentWhitelist';
import { ProgressionResult } from './types';
import { createPadExpressionSink } from './padExpression';

import { closeNoteGates, DRUM_GM_NOTE, loopNoteOffTick, MIDI_PPQN } from './midiNotes';
export { DRUM_GM_NOTE } from './midiNotes';

// Zero-based firmware CH-MAP v3 (channel zero belongs to the live keyboard).
const COMP = 2;
const BASS = 3;
const PAD = 4;
const DRUM = 9;

/** Pure standard-MIDI CC93 Chorus Send for vintage Rhodes/DX EP stereo warmth (0 on acoustic grand piano). */
export function resolveCompChorusSend(groove: ProgressionResult['config']['groove']): number {
  if (groove === 'boombap' || groove === 'lofi_halftime') return 32;
  if (groove === 'rnb' || groove === 'rnb_halftime') return 28;
  return 0;
}

export interface MidiPerformanceAutomations {
  ccEvents: Array<{ beat: number; channel: number; cc: number; value: number }>;
  tempoChanges: Array<{ beat: number; bpm: number }>;
}

/**
 * Pure standard-MIDI expressive performance automations (SAM5504 DREAM + GM/GS safe):
 * - Lo-Fi section CC74 tape-filter breath (warm closed on Intro/Breakdown/Outro, crisp open on Drop)
 * - Section/phrase CC11 macro-expression arc (intimate Verse -> lifted Chorus -> climax B2 -> gentle Outro)
 * - Natural Outro Ritardando tempo curve on non-looping ballad/cinematic/jazz endings
 */
export function buildMidiPerformanceAutomations(result: ProgressionResult): MidiPerformanceAutomations {
  const ccEvents: MidiPerformanceAutomations['ccEvents'] = [];
  const tempoChanges: MidiPerformanceAutomations['tempoChanges'] = [];
  const groove = result.config.groove;
  const cc = GM128_GROOVE_CC_PROFILES[groove] ?? GM128_GROOVE_CC_PROFILES.boombap;
  const totalBeats = Math.max(0.25, result.totalBeats);

  // 1. Section-level CC74 (Lo-Fi tape breath) & CC11 (all assembled songs macro expression)
  if (result.songPalette && result.songPalette.sections.length > 1) {
    const isLofi = groove === 'boombap' || groove === 'lofi_halftime';
    let lastCompCc74 = cc.pianoCc74Brightness;
    let lastDrumCc74 = cc.drumCc74Brightness;
    let lastCompCc11 = 127;

    let barCursor = 0;
    for (const sec of result.songPalette.sections) {
      const isIntroOrOutro = sec.slotRef === 'intro' || sec.slotRef === 'outro';
      for (let b = 0; b < sec.bars; b++) {
        const beat = (barCursor + b) * 4;
        if (beat >= totalBeats - 0.1) break;
        const dir = sec.directives[b];
        const isMutedFilter = isLofi && (
          isIntroOrOutro ||
          dir?.drum === 'tacet' ||
          dir?.drum === 'stripped' ||
          dir?.drum === 'fill_in'
        );
        if (isLofi) {
          const targetComp74 = isMutedFilter ? Math.max(28, cc.pianoCc74Brightness - 14) : cc.pianoCc74Brightness;
          const targetDrum74 = isMutedFilter ? Math.max(36, cc.drumCc74Brightness - 12) : cc.drumCc74Brightness;
          if (targetComp74 !== lastCompCc74) {
            ccEvents.push({ beat, channel: COMP, cc: 74, value: targetComp74 });
            lastCompCc74 = targetComp74;
          }
          if (targetDrum74 !== lastDrumCc74) {
            ccEvents.push({ beat, channel: DRUM, cc: 74, value: targetDrum74 });
            lastDrumCc74 = targetDrum74;
          }
        }

        // Smooth macro-expression arc (CC11: 94..127) following section energy & role
        const energy = dir?.energy ?? sec.energy ?? 0.78;
        let targetCc11 = Math.round(100 + Math.max(0, Math.min(1, energy)) * 27);
        if (sec.slotRef === 'outro') {
          const frac = sec.bars > 1 ? b / (sec.bars - 1) : 1;
          targetCc11 = Math.round(112 - frac * 18); // Gentle 112 -> 94 outro decrescendo
        } else if (dir?.drum === 'drive' && energy >= 0.91) {
          targetCc11 = 127;
        }
        targetCc11 = Math.max(88, Math.min(127, targetCc11));
        if (beat === 0 || Math.abs(targetCc11 - lastCompCc11) >= 3) {
          ccEvents.push({ beat, channel: COMP, cc: 11, value: targetCc11 });
          lastCompCc11 = targetCc11;
        }
      }
      barCursor += sec.bars;
    }
  }

  // 2. End the slowdown at the last attack of a button, or the end of a moving outro.
  const outroKind = result.songPalette?.outro;
  const expressiveRitardGroove =
    groove === 'pianosong' ||
    groove === 'pianosong_cinematic' ||
    groove === 'pop_16th_ballad' ||
    groove === 'rnb_halftime' ||
    groove === 'jazz' ||
    groove === 'jazz_bossa';
  if (
    expressiveRitardGroove &&
    totalBeats >= 16 &&
    (outroKind === 'button' || outroKind === 'plagal_cadence' || outroKind === 'vamp_fade' || outroKind === 'vamp_pedal_fade')
  ) {
    const baseBpm = Math.max(40, Math.min(200, result.config.tempoBpm));
    const landing = result.chords.find(ch => ch.directive?.hold === 1)?.beatStart ?? totalBeats;
    for (const [lead, ratio] of [[6, 0.96], [4, 0.91], [2, 0.85], [1, 0.79]]) {
      const bAt = landing - lead;
      if (bAt > 0.5 && bAt < totalBeats - 0.1) {
        tempoChanges.push({ beat: bAt, bpm: Math.max(40, Math.round(baseBpm * ratio * 10) / 10) });
      }
    }
  }

  return { ccEvents, tempoChanges };
}

function writeVarLen(value: number): number[] {
  let buffer = value & 0x7f;
  const bytes: number[] = [];
  while ((value >>= 7) > 0) {
    buffer <<= 8;
    buffer |= (value & 0x7f) | 0x80;
  }
  while (true) {
    bytes.push(buffer & 0xff);
    if (buffer & 0x80) {
      buffer >>= 8;
    } else {
      break;
    }
  }
  return bytes;
}

interface RawMidiEvent {
  tick: number;
  order: number;
  data: number[];
}

/** Looping is a playback decision, independent of the song form. */
export function compileMidiScore(result: ProgressionResult, format: 0 | 1 = 0, { loop = false } = {}) {
  const ticksPerQuarter = MIDI_PPQN;
  const endTick = Math.round(result.totalBeats * ticksPerQuarter);
  const events: RawMidiEvent[] = [];
  // DAWs can display the same performed harmony boundary as the live timeline.
  const encoder = new TextEncoder();
  for (const chord of result.chords) {
    const label = encoder.encode(chord.symbol);
    events.push({
      tick: Math.round(chord.beatStart * ticksPerQuarter),
      order: 0,
      data: [0xff, 0x06, ...writeVarLen(label.length), ...label],
    });
  }
  const cc =
    GM128_GROOVE_CC_PROFILES[result.config.groove] ??
    GM128_GROOVE_CC_PROFILES.boombap;
  const activeKit = getGrooveDrumKit(
    result.config.groove,
    result.config.drumKitVariant ?? 0
  );
  const contract = GROOVE_MODE_META[result.config.groove]?.contract;
  // Time Signature Meta Event: 4/4 (FF 58 04 nn dd cc bb)
  events.push({
    tick: 0,
    order: 0,
    data: [0xff, 0x58, 0x04, 0x04, 0x02, 0x18, 0x08],
  });

  // Tempo Meta Event (FF 51 03 tt tt tt)
  const usPerQuarter = Math.round(60_000_000 / result.config.tempoBpm);
  events.push({
    tick: 0,
    order: 0,
    data: [
      0xff,
      0x51,
      0x03,
      (usPerQuarter >> 16) & 0xff,
      (usPerQuarter >> 8) & 0xff,
      usPerQuarter & 0xff,
    ],
  });

  // Program Change: Style-matched Keys on COMP (0=Grand Piano, 4=Rhodes EP, 5=DX EP)
  const pianoProgram = (result.pianoProgram ?? contract?.pianoProgram ?? 0) & 0x7f;
  events.push({
    tick: 0,
    order: 1,
    data: [0xc0 | COMP, pianoProgram],
  });

  // Program Change: Groove-matched Bass on BASS (PC 32 Upright / 33 Finger / 35 Fretless / 38 Synth / 42 Cello / 43 Contrabass)
  if (result.bassNotes.length > 0) {
    events.push({
      tick: 0,
      order: 1,
      data: [0xc0 | BASS, result.bassProgram & 0x7f],
    });
    const bassInitCcs: Array<[number, number]> = [
      [7, 108],
      [11, 120],
      [74, result.arrangementPlan?.instruments.bass.cc74Cutoff ?? bassBrightness(result.bassTimbre)],
      [91, 0], // Zero reverb on sub/bass!
    ];
    for (const [ccNum, ccVal] of bassInitCcs) {
      events.push({ tick: 0, order: 1, data: [0xb0 | BASS, ccNum, ccVal] });
    }
  }

  // Program Change & CC profile: Independent Ch4 native GM128 PAD / Strings / Cello (CH-MAP v3, zero CC64)
  if (result.padNotes && result.padNotes.length > 0) {
    const padSpec = result.arrangementPlan?.instruments.pad.spec ??
      PAD_PROGRAM_CATALOG[result.padProgram] ?? PAD_PROGRAM_CATALOG[89];
    const activeStyle = GROOVE_MODE_META[result.config.groove]?.bankGroove ?? 'pop';
    const padCc = result.arrangementPlan?.instruments.pad.cc ??
      resolvePadChannelCc(padSpec.program, activeStyle);
    events.push({
      tick: 0,
      order: 1,
      data: [0xc0 | PAD, padSpec.program & 0x7f],
    });
    const padInitCcs: Array<[number, number]> = [
      [7, padCc.cc7],
      [11, 92],
      [72, padCc.cc72],
      [74, padCc.cc74],
      [91, padCc.cc91],
      [93, padCc.cc93],
    ];
    for (const [ccNum, ccVal] of padInitCcs) {
      events.push({ tick: 0, order: 1, data: [0xb0 | PAD, ccNum, ccVal] });
    }
    const expression = createPadExpressionSink(result.config.tempoBpm, (tick, value) => {
      events.push({ tick, order: 2, data: [0xb0 | PAD, 11, value] });
    });
    for (const ev of result.padCcEvents ?? []) {
      if (ev.cc !== 11 && ev.cc !== 74) continue;
      const tick = Math.max(0, Math.min(endTick, Math.round(ev.beat * ticksPerQuarter)));
      const value = Math.max(0, Math.min(127, Math.round(ev.value)));
      if (ev.cc === 11) expression(tick, value);
      else events.push({ tick, order: 2, data: [0xb0 | PAD, 74, value] });
    }
  }

  // The host maps this score kit to the drum channel.
  events.push({
    tick: 0,
    order: 1,
    data: [0xc9, result.drumProgram ?? drumProgram(activeKit)],
  });

  // GM128 COMP (Piano/EP) Tightening & Studio Stage CC Profile (CC7, CC11, CC72, CC74, CC91, CC93 chorus)
  const compInitCcs: Array<[number, number]> = [
    [7, cc.pianoCc7Volume],
    [11, 127],
    [72, cc.pianoCc72Release],
    [74, cc.pianoCc74Brightness],
    [91, cc.pianoCc91Reverb],
    [93, resolveCompChorusSend(result.config.groove)],
  ];
  for (const [ccNum, ccVal] of compInitCcs) {
    events.push({ tick: 0, order: 1, data: [0xb0 | COMP, ccNum, ccVal] });
  }

  // GM128 / DREAM SAM5504 Channel 10 (Drums) Tightening CC Profile (CC7, CC11, CC72, CC74, CC91)
  const ch10InitCcs: Array<[number, number]> = [
    [7, cc.drumCc7Volume],
    [11, 127],
    [72, cc.drumCc72Release],
    [74, cc.drumCc74Brightness],
    [91, cc.drumCc91Reverb],
  ];
  for (const [ccNum, ccVal] of ch10InitCcs) {
    events.push({ tick: 0, order: 1, data: [0xb9, ccNum, ccVal] });
  }

  // Helper: emit a standard 3-message MIDI NRPN (CC99 MSB, CC98 LSB, CC6 Data Entry) as 3 separate
  // SMF events so writeVarLen(delta) writes a valid 0x00 delta-time before EVERY CC message!
  const pushNrpn = (statusByte: number, msb: number, lsb: number, val: number) => {
    events.push({ tick: 0, order: 1, data: [statusByte, 0x63, msb & 0x7f] });
    events.push({ tick: 0, order: 1, data: [statusByte, 0x62, lsb & 0x7f] });
    events.push({ tick: 0, order: 1, data: [statusByte, 0x06, val & 0x7f] });
  };

  // DREAM SAM5504 Channel 10 Per-Drum-Note NRPNs (18rr Pitch, 1Arr Level, 1Crr Pan, 1Drr Reverb Send)
  // Key to tightening DREAM 5504 drums: Kick 36 (24h) Reverb Send = 00h, Hat 42 (2Ah) Reverb Send = 06h
  const isHalftime =
    result.config.groove === 'lofi_halftime' ||
    result.config.groove === 'rnb_halftime';
  const isBoombap = result.config.groove === 'boombap';
  const isCinematic = result.config.groove === 'pianosong_cinematic';
  const dreamDrumNrpns: Array<{ note: number; pitch: number; level: number; pan: number; reverb: number }> = [
    { note: 36, pitch: isCinematic ? 64 : isHalftime ? 61 : isBoombap ? 62 : 63, level: 127, pan: 64, reverb: isCinematic ? 28 : 0 },  // Dry Kick: 0 Reverb; Cinematic Gran Cassa: hall bloom
    { note: 38, pitch: isCinematic ? 64 : isHalftime ? 62 : isBoombap ? 63 : 64, level: 122, pan: 64, reverb: Math.min(36, cc.drumCc91Reverb + 8) },
    { note: 37, pitch: 64, level: 108, pan: 61, reverb: Math.min(24, cc.drumCc91Reverb) },
    { note: 39, pitch: 64, level: 112, pan: 66, reverb: Math.min(28, cc.drumCc91Reverb + 10) },    // Hand Clap
    { note: 40, pitch: 63, level: 112, pan: 62, reverb: Math.min(28, cc.drumCc91Reverb + 4) },
    { note: 42, pitch: isHalftime ? 63 : 64, level: 106, pan: 71, reverb: 6 },                   // Closed Hat: dry & tight
    { note: 44, pitch: 64, level: 104, pan: 70, reverb: 6 },                                 // Pedal Hat: dry
    { note: 46, pitch: 64, level: 108, pan: 73, reverb: 14 },                                // Open Hat
    { note: 70, pitch: 64, level: 92, pan: 52, reverb: 8 },                                  // Shaker / Maracas
    { note: 51, pitch: 64, level: 110, pan: 75, reverb: 18 },                                // Ride
    { note: 53, pitch: 64, level: 108, pan: 76, reverb: 20 },                                // Ride Bell
    { note: 45, pitch: isCinematic ? 64 : 63, level: 114, pan: 50, reverb: isCinematic ? 32 : 16 }, // Low Tom / Timpani
    { note: 47, pitch: 64, level: 116, pan: 58, reverb: isCinematic ? 30 : 16 },                    // Low-Mid Tom / Timpani
    { note: 48, pitch: 64, level: 116, pan: 72, reverb: isCinematic ? 30 : 16 },                    // Hi-Mid Tom / Timpani
    { note: 49, pitch: 64, level: 112, pan: 76, reverb: 28 },                                // Crash 1
    { note: 52, pitch: 64, level: 108, pan: 64, reverb: 24 },                                // Electro Reverse Cymbal
    { note: 54, pitch: 64, level: 96, pan: 76, reverb: 18 },                                 // Tambourine
    { note: 57, pitch: 64, level: 110, pan: 54, reverb: isCinematic ? 40 : 28 },                    // Crash 2 / Concert Cymbal 2
    { note: 69, pitch: 64, level: 96, pan: 50, reverb: 8 },                                  // Cabasa
    { note: 81, pitch: 64, level: isCinematic ? 94 : 88, pan: 78, reverb: isCinematic ? 36 : 24 },  // Open Triangle
    { note: 82, pitch: 64, level: 104, pan: 50, reverb: 8 },                                 // Shaker-X
    { note: 86, pitch: 64, level: 112, pan: 64, reverb: 0 },                                 // Mute Surdo (0 Reverb!)
    { note: 87, pitch: 64, level: 116, pan: 64, reverb: 4 },                                 // Open Surdo
  ];
  // Configure only keys this take uses. Several strokes share a GM key,
  // and imported takes may still contain percussion outside today's kits.
  const drumKeys = new Uint8Array(128);
  for (const hit of result.drums) drumKeys[DRUM_GM_NOTE[hit.piece]] = 1;
  for (const d of dreamDrumNrpns) {
    if (!drumKeys[d.note]) continue;
    // NRPN 18rr: Per-Drum Pitch Coarse
    pushNrpn(0xb9, 0x18, d.note, d.pitch);
    // NRPN 1Arr: Per-Drum Level
    pushNrpn(0xb9, 0x1a, d.note, d.level);
    // NRPN 1Crr: Per-Drum Pan
    pushNrpn(0xb9, 0x1c, d.note, d.pan);
    // NRPN 1Drr: Per-Drum Reverb Send
    pushNrpn(0xb9, 0x1d, d.note, d.reverb);
  }

  // Explicit CC64=24 dry/lift floor at tick 0 (DREAM SAM5504 strict 3-tier CC64: ONLY 24/64/108 — NO 0, NO 127!)
  events.push({ tick: 0, order: 1, data: [0xb0 | COMP, 64, 24] });

  // DREAM SAM5504 3-Tier CC64 Damper events (64 = Half, 108 = Deep -> release back to 24 dry/lift floor; NEVER 0 or 127!)
  let lastPedal: { down: number; up: RawMidiEvent } | undefined;
  for (const ped of result.pedals) {
    if (ped.depth !== 64 && ped.depth !== 108) continue;
    const startTick = Math.max(0, Math.round(ped.startBeat * ticksPerQuarter));
    const endTick = Math.max(startTick + 10, Math.round(ped.endBeat * ticksPerQuarter));
    events.push({ tick: startTick, order: 2, data: [0xb0 | COMP, 64, ped.depth] });
    const up = { tick: endTick, order: 1, data: [0xb0 | COMP, 64, 24] };
    events.push(up);
    if (loop && (!lastPedal || endTick > lastPedal.up.tick)) lastPedal = { down: startTick, up };
  }

  // Expressive pure-MIDI performance automations (Lo-Fi CC74 breath, CC11 section arc, Outro Ritardando)
  const perfAuto = buildMidiPerformanceAutomations(result);
  for (const ev of perfAuto.ccEvents) {
    const tick = Math.max(0, Math.min(endTick - 1, Math.round(ev.beat * ticksPerQuarter)));
    events.push({ tick, order: 2, data: [0xb0 | ev.channel, ev.cc & 0x7f, Math.max(0, Math.min(127, Math.round(ev.value)))] });
  }
  let finalUs = usPerQuarter;
  for (const tc of perfAuto.tempoChanges) {
    const tick = Math.max(1, Math.min(endTick - 1, Math.round(tc.beat * ticksPerQuarter)));
    const us = Math.round(60_000_000 / tc.bpm);
    finalUs = us;
    events.push({ tick, order: 0, data: [0xff, 0x51, 0x03, (us >> 16) & 0xff, (us >> 8) & 0xff, us & 0xff] });
  }

  // Older saved arrangements can contain overlapping voices or shared drum keys.
  const emitNotes = <T extends { startBeat: number; durationBeats: number; velocity: number }>(
    channel: number, track: T[], pitchOf: (note: T) => number
  ) => {
    const gates = loop ? { lead: new Uint8Array(128), endTick, firstUs: usPerQuarter, lastUs: finalUs } : undefined;
    for (const n of closeNoteGates(track, channel === BASS ? () => 0 : pitchOf, result.totalBeats, 1, result.config.tempoBpm)) {
      const on = Math.max(0, Math.round(n.startBeat * ticksPerQuarter));
      let off = Math.min(endTick, Math.max(on + 1, Math.round((n.startBeat + n.durationBeats) * ticksPerQuarter)));
      const pitch = pitchOf(n);
      if (gates) off = loopNoteOffTick(gates, pitch, on, off, channel === COMP ? lastPedal : undefined);
      if (!off) continue;
      const velocity = Math.max(1, Math.min(127, Math.round(n.velocity)));
      events.push({ tick: on, order: 3, data: [0x90 | channel, pitch, velocity] });
      events.push({ tick: off, order: 0, data: [0x80 | channel, pitch, 0] });
    }
  };
  emitNotes(COMP, result.notes, n => Math.max(21, Math.min(108, Math.round(n.midi))));
  emitNotes(BASS, result.bassNotes, n => Math.max(24, Math.min(64, Math.round(n.midi))));
  if (result.padNotes && result.padNotes.length > 0) {
    emitNotes(PAD, result.padNotes, n => Math.max(24, Math.min(96, Math.round(n.midi))));
  }
  emitNotes(9, result.drums, n => DRUM_GM_NOTE[n.piece]);

  if (format === 1) {
    for (const [index, ch] of result.chords.entries()) {
      if (index && result.chords[index - 1].cycleLabel === ch.cycleLabel) continue;
      const label = encoder.encode(ch.cycleLabel);
      events.push({ tick: Math.round((ch.timing?.scoreStart ?? ch.beatStart) * ticksPerQuarter), order: 0,
        data: [0xff, 0x07, ...writeVarLen(label.length), ...label] });
    }
  }
  events.sort((a, b) => a.tick - b.tick || a.order - b.order);
  return { events, ticksPerQuarter, endTick };
}

export function exportProgressionToMidiBytes(result: ProgressionResult, format: 0 | 1 = 0, options?: { loop?: boolean }): Uint8Array {
  const { events, ticksPerQuarter, endTick } = compileMidiScore(result, format, options);
  const trackSpecs: Array<[number, string]> = [[-1, 'Conductor'], [COMP, 'Piano Comp'], [BASS, 'Bass']];
  if (result.padNotes && result.padNotes.length > 0) trackSpecs.push([PAD, 'Pad / Strings']);
  trackSpecs.push([9, 'Drums']);
  const tracks = format === 0 ? [encodeTrack(events, endTick)] :
    trackSpecs.map(([channel, name]) =>
      encodeTrack(events.filter(e => (e.data[0] === 0xff ? -1 : e.data[0] & 15) === channel), endTick, String(name)));
  return Uint8Array.from([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, format, 0, tracks.length,
    ticksPerQuarter >> 8, ticksPerQuarter & 255, ...tracks.flat()]);
}

function encodeTrack(events: RawMidiEvent[], endTick: number, name?: string): number[] {
  const bytes = name ? [0, 0xff, 3, name.length, ...new TextEncoder().encode(name)] : [];
  let previous = 0;
  for (const { tick, data } of events) {
    bytes.push(...writeVarLen(tick - previous), ...data);
    previous = tick;
  }
  bytes.push(...writeVarLen(Math.max(0, endTick - previous)), 0xff, 0x2f, 0);
  const n = bytes.length;
  return [0x4d, 0x54, 0x72, 0x6b, n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255, ...bytes];
}
