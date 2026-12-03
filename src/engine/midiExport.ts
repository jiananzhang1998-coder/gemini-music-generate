import { getGrooveDrumKit, GM128_GROOVE_CC_PROFILES, GROOVE_MODE_META } from './corpus100';
import { DrumPiece, ProgressionResult } from './types';

export const DRUM_GM_NOTE: Record<DrumPiece, number> = {
  kick: 36,
  snare: 38,
  ghost_snare: 37,
  clap: 39,
  closed_hat: 42,
  open_hat: 46,
  shaker: 70,
  ride: 51,
  ride_bell: 53,
  pedal_hat: 44,
  brush_tap: 38,   // GM Brush Kit (Ch10 PC 40): MIDI 38 = Brush Tap
  brush_swirl: 40, // GM Brush Kit (Ch10 PC 40): MIDI 40 = Brush Swirl
  tom_low: 45,
  tom_mid: 47,
  tom_hi: 48,
  crash: 49,
};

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

export function exportProgressionToMidiBytes(result: ProgressionResult): Uint8Array {
  const ticksPerQuarter = 480;
  const events: RawMidiEvent[] = [];
  const cc =
    GM128_GROOVE_CC_PROFILES[result.config.groove] ??
    GM128_GROOVE_CC_PROFILES.boombap;
  const activeKit = getGrooveDrumKit(
    result.config.groove,
    result.config.drumKitVariant ?? 0
  );
  const contract = GROOVE_MODE_META[result.config.groove]?.contract;
  const useBrushKitPc40 =
    activeKit.requiresBrushKitPc40 ||
    Boolean(contract?.requiresBrushKitPc40) ||
    result.drums.some((d) => d.piece === 'brush_tap' || d.piece === 'brush_swirl');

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

  // Program Change: Style-matched Keys on Channel 1 (0=Grand Piano, 4=Rhodes EP, 5=DX EP)
  const pianoProgram = (result.pianoProgram ?? contract?.pianoProgram ?? 0) & 0x7f;
  events.push({
    tick: 0,
    order: 1,
    data: [0xc0, pianoProgram],
  });

  // Program Change: Groove-matched Bass on Channel 2 (PC 32 Upright / 33 Finger / 35 Fretless / 38 Synth / 42 Cello / 43 Contrabass)
  if (result.bassNotes.length > 0) {
    events.push({
      tick: 0,
      order: 1,
      data: [0xc1, result.bassProgram & 0x7f],
    });
    const ch2InitCcs: Array<[number, number]> = [
      [7, 108],
      [10, 64],
      [11, 120],
      [74, result.bassTimbre === 'sub_sine' ? 48 : 74],
      [91, 0], // Zero reverb on sub/bass!
    ];
    for (const [ccNum, ccVal] of ch2InitCcs) {
      events.push({ tick: 0, order: 1, data: [0xb1, ccNum, ccVal] });
    }
  }

  // Program Change on Channel 10 (Drums): GM Brush Kit (PC 40 / 0x28) when Brush Tap/Swirl is used, else Standard Kit (PC 0)
  events.push({
    tick: 0,
    order: 1,
    data: [0xc9, useBrushKitPc40 ? 40 : 0],
  });

  // GM128 Channel 1 (Piano/EP) Tightening CC Profile (CC7, CC10=64 centered, CC11, CC72, CC73, CC74, CC91)
  const ch1InitCcs: Array<[number, number]> = [
    [7, cc.pianoCc7Volume],
    [10, 64],
    [11, 127],
    [72, cc.pianoCc72Release],
    [73, cc.pianoCc73Attack],
    [74, cc.pianoCc74Brightness],
    [91, cc.pianoCc91Reverb],
  ];
  for (const [ccNum, ccVal] of ch1InitCcs) {
    events.push({ tick: 0, order: 1, data: [0xb0, ccNum, ccVal] });
  }

  // GM128 / DREAM SAM5504 Channel 10 (Drums) Tightening CC Profile (CC7, CC10, CC11, CC72, CC74, CC91)
  const ch10InitCcs: Array<[number, number]> = [
    [7, cc.drumCc7Volume],
    [10, 64],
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

  // DREAM SAM5504 Global 4-Band EQ NRPNs (NRPN 37 00h..03h: Low +4dB, Low-Mid -3dB @ 330Hz, High-Mid +1.5dB, High +2dB)
  const dreamEqNrpns: Array<[number, number, number]> = [
    [0x37, 0x00, 68], // Low EQ Gain (+4 dB around 64Hz)
    [0x37, 0x01, 61], // Low-Mid EQ Gain (-3 dB anti-boxiness cut around 330Hz)
    [0x37, 0x02, 66], // High-Mid EQ Gain (+1.5 dB presence)
    [0x37, 0x03, 66], // High EQ Gain (+1.5 dB air)
  ];
  for (const [msb, lsb, val] of dreamEqNrpns) {
    pushNrpn(0xb9, msb, lsb, val);
  }

  // DREAM SAM5504 Channel 10 Per-Drum-Note NRPNs (18rr Pitch, 1Arr Level, 1Crr Pan, 1Drr Reverb Send)
  // Key to tightening DREAM 5504 drums: Kick 36 (24h) Reverb Send = 00h, Hat 42 (2Ah) Reverb Send = 06h
  const isHalftime =
    result.config.groove === 'lofi_halftime' ||
    result.config.groove === 'rnb_halftime';
  const isBoombap = result.config.groove === 'boombap';
  const dreamDrumNrpns: Array<{ note: number; pitch: number; level: number; pan: number; reverb: number }> = [
    { note: 36, pitch: isHalftime ? 61 : isBoombap ? 62 : 63, level: 127, pan: 64, reverb: 0 },  // Kick: 0 Reverb!
    { note: 38, pitch: isHalftime ? 62 : isBoombap ? 63 : 64, level: 122, pan: 64, reverb: Math.min(36, cc.drumCc91Reverb + 8) },
    { note: 37, pitch: 64, level: 108, pan: 61, reverb: Math.min(24, cc.drumCc91Reverb) },
    { note: 39, pitch: 64, level: 112, pan: 66, reverb: Math.min(28, cc.drumCc91Reverb + 10) },    // Hand Clap
    { note: 40, pitch: 63, level: 112, pan: 62, reverb: Math.min(28, cc.drumCc91Reverb + 4) },
    { note: 42, pitch: isHalftime ? 63 : 64, level: 106, pan: 71, reverb: 6 },                   // Closed Hat: dry & tight
    { note: 44, pitch: 64, level: 104, pan: 70, reverb: 6 },                                 // Pedal Hat: dry
    { note: 46, pitch: 64, level: 108, pan: 73, reverb: 14 },                                // Open Hat
    { note: 70, pitch: 64, level: 92, pan: 52, reverb: 8 },                                  // Shaker / Maracas
    { note: 51, pitch: 64, level: 110, pan: 75, reverb: 18 },                                // Ride
    { note: 53, pitch: 64, level: 108, pan: 76, reverb: 20 },                                // Ride Bell
    { note: 45, pitch: 63, level: 114, pan: 50, reverb: 16 },                                // Low Tom
    { note: 47, pitch: 64, level: 116, pan: 58, reverb: 16 },                                // Low-Mid Tom
    { note: 48, pitch: 64, level: 116, pan: 72, reverb: 16 },                                // Hi-Mid Tom
    { note: 49, pitch: 64, level: 112, pan: 76, reverb: 28 },                                // Crash
  ];
  for (const d of dreamDrumNrpns) {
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
  events.push({ tick: 0, order: 1, data: [0xb0, 64, 24] });

  // DREAM SAM5504 3-Tier CC64 Damper events (64 = Half, 108 = Deep -> release back to 24 dry/lift floor; NEVER 0 or 127!)
  for (const ped of result.pedals) {
    if (ped.depth !== 64 && ped.depth !== 108) continue;
    const startTick = Math.max(0, Math.round(ped.startBeat * ticksPerQuarter));
    const endTick = Math.max(startTick + 10, Math.round(ped.endBeat * ticksPerQuarter));
    events.push({ tick: startTick, order: 2, data: [0xb0, 64, ped.depth] });
    events.push({ tick: endTick, order: 1, data: [0xb0, 64, 24] });
  }

  // Piano Note On / Off events (Channel 1)
  for (const n of result.notes) {
    const onTick = Math.max(0, Math.round(n.startBeat * ticksPerQuarter));
    const offTick = Math.max(
      onTick + 20,
      Math.round((n.startBeat + n.durationBeats) * ticksPerQuarter)
    );
    const pitch = Math.max(21, Math.min(108, Math.round(n.midi)));
    const vel = Math.max(1, Math.min(127, Math.round(n.velocity)));

    events.push({ tick: onTick, order: 3, data: [0x90, pitch, vel] });
    events.push({ tick: offTick, order: 0, data: [0x80, pitch, 0] });
  }

  // GrooveContract-Locked Independent Bass Note On / Off events (Channel 2)
  for (const b of result.bassNotes) {
    const onTick = Math.max(0, Math.round(b.startBeat * ticksPerQuarter));
    const offTick = Math.max(
      onTick + 20,
      Math.round((b.startBeat + b.durationBeats) * ticksPerQuarter)
    );
    const pitch = Math.max(24, Math.min(64, Math.round(b.midi)));
    const vel = Math.max(1, Math.min(127, Math.round(b.velocity)));

    events.push({ tick: onTick, order: 2, data: [0x91, pitch, vel] });
    events.push({ tick: offTick, order: 0, data: [0x81, pitch, 0] });
  }

  // Master Drum Skeleton & Drum Fill events (GM Channel 10 -> 0x99 / 0x89)
  for (const d of result.drums) {
    const onTick = Math.max(0, Math.round(d.startBeat * ticksPerQuarter));
    const offTick = Math.max(
      onTick + 20,
      Math.round((d.startBeat + d.durationBeats) * ticksPerQuarter)
    );
    const pitch = DRUM_GM_NOTE[d.piece];
    const vel = Math.max(1, Math.min(127, Math.round(d.velocity)));

    events.push({ tick: onTick, order: 2, data: [0x99, pitch, vel] });
    events.push({ tick: offTick, order: 0, data: [0x89, pitch, 0] });
  }

  events.sort((a, b) => (a.tick !== b.tick ? a.tick - b.tick : a.order - b.order));

  const trackBytes: number[] = [];
  let prevTick = 0;
  for (const ev of events) {
    const delta = Math.max(0, ev.tick - prevTick);
    prevTick = ev.tick;
    trackBytes.push(...writeVarLen(delta), ...ev.data);
  }
  // End of Track
  trackBytes.push(0x00, 0xff, 0x2f, 0x00);

  const header: number[] = [
    // MThd
    0x4d, 0x54, 0x68, 0x64,
    0x00, 0x00, 0x00, 0x06,
    0x00, 0x00, // Format 0
    0x00, 0x01, // 1 track
    (ticksPerQuarter >> 8) & 0xff,
    ticksPerQuarter & 0xff,
  ];

  const trackLen = trackBytes.length;
  const trackHeader: number[] = [
    0x4d, 0x54, 0x72, 0x6b,
    (trackLen >> 24) & 0xff,
    (trackLen >> 16) & 0xff,
    (trackLen >> 8) & 0xff,
    trackLen & 0xff,
  ];

  return new Uint8Array([...header, ...trackHeader, ...trackBytes]);
}
