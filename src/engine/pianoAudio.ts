import { GM128_GROOVE_CC_PROFILES } from './corpus100';
import { DRUM_GM_NOTE } from './midiExport';
import {
  BassNoteEvent,
  BassStyleTimbre,
  DrumEvent,
  DrumPiece,
  Gm128CcProfile,
  GrooveModeId,
  PianoNoteEvent,
  ProgressionResult,
  SoundEngineMode,
} from './types';

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

interface RawGm128SampleEntry {
  midi?: number;
  keyRangeLow?: number;
  keyRangeHigh?: number;
  originalPitch: number;
  coarseTune: number;
  fineTune: number;
  loopStart: number;
  loopEnd: number;
  sampleRate: number;
  file: string;
}

interface RawGm128BankJson {
  soundfont: string;
  drums: Record<string, RawGm128SampleEntry>;
  pianoZones: RawGm128SampleEntry[];
}

interface DecodedGm128Drum {
  midi: number;
  originalPitch: number;
  coarseTune: number;
  fineTune: number;
  buffer: AudioBuffer;
}

interface DecodedGm128PianoZone {
  keyRangeLow: number;
  keyRangeHigh: number;
  originalPitch: number;
  coarseTune: number;
  fineTune: number;
  buffer: AudioBuffer;
}

function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const binary = window.atob(b64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

/**
 * DREAM SAM5504 Per-Drum-Note NRPN Matrix:
 * - NRPN 18rr: Pitch Coarse (semitone offset relative to 64 / 0x40)
 * - NRPN 1Arr: Per-Piece Level (0..127)
 * - NRPN 1Crr: Per-Piece Pan (-1..+1 mapped from 0..127)
 * - NRPN 1Drr: Per-Piece Reverb Send (0..127; Kick 36 is ALWAYS 0 so sub-bass never enters reverb!)
 */
export interface Dream5504DrumPieceNrpn {
  pitchSemitones: number; // NRPN 18rr offset from 0x40
  level1A: number;        // NRPN 1Arr (0..127)
  pan1C: number;          // NRPN 1Crr (0..127, 64=center)
  reverbSend1D: number;   // NRPN 1Drr (0..127, 0=bone dry)
  decayTauSec: number;    // Natural TVA release time constant (1/e tau in seconds)
}

export function getDream5504DrumNrpn(
  groove: GrooveModeId,
  piece: DrumPiece
): Dream5504DrumPieceNrpn {
  const isVintage =
    groove === 'boombap' ||
    groove === 'lofi_halftime' ||
    groove === 'rnb' ||
    groove === 'rnb_halftime';
  const isJazz = groove === 'jazz' || groove === 'jazz_bossa';

  switch (piece) {
    case 'kick':
      return {
        pitchSemitones: isVintage ? -1.5 : isJazz ? 0.5 : -0.5,
        level1A: isJazz ? 104 : 124,
        pan1C: 64,
        reverbSend1D: 0, // DREAM 5504 Golden Rule: Kick (24h) reverb send MUST be 0!
        decayTauSec: isVintage ? 0.14 : 0.18,
      };
    case 'snare':
      return {
        pitchSemitones: groove === 'lofi_halftime' ? -1.2 : groove === 'rnb' ? -0.6 : 0.0,
        level1A: 118,
        pan1C: 62,
        reverbSend1D: isVintage ? 14 : 26,
        decayTauSec: isVintage ? 0.13 : 0.19,
      };
    case 'ghost_snare':
      return {
        pitchSemitones: 0.0,
        level1A: groove === 'jazz_bossa' ? 110 : 92,
        pan1C: 60,
        reverbSend1D: isVintage ? 10 : 20,
        decayTauSec: 0.11,
      };
    case 'brush_tap':
      return {
        pitchSemitones: 1.0,
        level1A: 74,
        pan1C: 60,
        reverbSend1D: 18,
        decayTauSec: 0.085,
      };
    case 'brush_swirl':
      return {
        pitchSemitones: -0.5,
        level1A: 82,
        pan1C: 61,
        reverbSend1D: 24,
        decayTauSec: 0.34,
      };
    case 'closed_hat':
      return {
        pitchSemitones: groove === 'lofi_halftime' ? -1.0 : 0.0,
        level1A: isVintage ? 84 : 88,
        pan1C: 54,
        reverbSend1D: 6, // Keep closed hats ultra-dry & crisp
        decayTauSec: isVintage ? 0.055 : 0.075,
      };
    case 'pedal_hat':
      return {
        pitchSemitones: 0.0,
        level1A: 90,
        pan1C: 54,
        reverbSend1D: 6,
        decayTauSec: 0.065,
      };
    case 'open_hat':
      return {
        pitchSemitones: 0.0,
        level1A: 86,
        pan1C: 54,
        reverbSend1D: 14,
        decayTauSec: 0.24,
      };
    case 'clap':
      return {
        pitchSemitones: 0.0,
        level1A: 108,
        pan1C: 66,
        reverbSend1D: isVintage ? 16 : 24,
        decayTauSec: 0.14,
      };
    case 'shaker':
      return {
        pitchSemitones: 0.0,
        level1A: 78,
        pan1C: 50,
        reverbSend1D: 8,
        decayTauSec: 0.065,
      };
    case 'ride':
      return {
        pitchSemitones: 0.0,
        level1A: 94,
        pan1C: 74,
        reverbSend1D: 22,
        decayTauSec: 0.55,
      };
    case 'ride_bell':
      return {
        pitchSemitones: 0.0,
        level1A: 92,
        pan1C: 75,
        reverbSend1D: 24,
        decayTauSec: 0.42,
      };
    case 'tom_hi':
      return {
        pitchSemitones: 0.0,
        level1A: 106,
        pan1C: 56,
        reverbSend1D: 20,
        decayTauSec: 0.22,
      };
    case 'tom_mid':
      return {
        pitchSemitones: 0.0,
        level1A: 108,
        pan1C: 70,
        reverbSend1D: 20,
        decayTauSec: 0.24,
      };
    case 'tom_low':
      return {
        pitchSemitones: -0.5,
        level1A: 110,
        pan1C: 76,
        reverbSend1D: 18,
        decayTauSec: 0.28,
      };
    case 'crash':
      return {
        pitchSemitones: 0.0,
        level1A: 88,
        pan1C: 73,
        reverbSend1D: 28,
        decayTauSec: 0.85,
      };
  }
}

export type Gm128BankStatus = 'loading' | 'ready' | 'error';

class ConcertPianoAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private masterLowEq: BiquadFilterNode | null = null;
  private masterMidCutEq: BiquadFilterNode | null = null;
  private masterHighEq: BiquadFilterNode | null = null;
  private dryGain: GainNode | null = null;
  private pianoBassBusGain: GainNode | null = null;
  private bassTrackBusGain: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private reverbHpFilter: BiquadFilterNode | null = null;
  private drumBusGain: GainNode | null = null;
  private convolver: ConvolverNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private activeSynthVoices = new Set<{ stop: (when?: number) => void }>();

  private soundMode: SoundEngineMode = 'gm128';
  private gmStatus: Gm128BankStatus = 'loading';
  private gmLoadPromise: Promise<void> | null = null;
  private gmDrums = new Map<number, DecodedGm128Drum>();
  private gmPianoZones: DecodedGm128PianoZone[] = [];
  private activeOpenHatGains = new Set<GainNode>();
  private statusListeners = new Set<
    (status: Gm128BankStatus, mode: SoundEngineMode) => void
  >();

  private isPlaying = false;
  private progression: ProgressionResult | null = null;
  private loopStartCtxTime = 0;
  private currentBeat = 0;
  private scheduledUntilBeat = 0;
  private timerId: number | null = null;
  private rafId: number | null = null;

  private onFrameCallback:
    | ((
        beat: number,
        activeChordId: string | null,
        activeMidis: Set<number>,
        activeDrums: Set<DrumPiece>
      ) => void)
    | null = null;

  public getSoundMode(): SoundEngineMode {
    return this.soundMode;
  }

  public setSoundMode(mode: SoundEngineMode): void {
    this.soundMode = mode;
    if (mode === 'gm128') {
      void this.preloadGm128Bank();
    }
    this.notifyStatusListeners();
  }

  public getGm128Status(): Gm128BankStatus {
    return this.gmStatus;
  }

  public getActiveCcProfile(): Gm128CcProfile {
    const groove = this.progression?.config.groove ?? 'boombap';
    return GM128_GROOVE_CC_PROFILES[groove] ?? GM128_GROOVE_CC_PROFILES.boombap;
  }

  public onStatusChange(
    listener: (status: Gm128BankStatus, mode: SoundEngineMode) => void
  ): () => void {
    this.statusListeners.add(listener);
    listener(this.gmStatus, this.soundMode);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  private notifyStatusListeners(): void {
    for (const fn of this.statusListeners) {
      fn(this.gmStatus, this.soundMode);
    }
  }

  public async preloadGm128Bank(): Promise<void> {
    if (this.gmStatus === 'ready') return;
    if (this.gmLoadPromise) return this.gmLoadPromise;

    this.gmStatus = 'loading';
    this.notifyStatusListeners();

    this.gmLoadPromise = (async () => {
      try {
        const res = await fetch('/gm128/fluidr3_gm_bank.json');
        if (!res.ok) {
          throw new Error(`HTTP ${res.status} loading /gm128/fluidr3_gm_bank.json`);
        }
        const rawBank = (await res.json()) as RawGm128BankJson;

        // Decode with OfflineAudioContext so browser autoplay policy NEVER stalls decoding!
        const OfflineCtx =
          window.OfflineAudioContext ||
          (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext })
            .webkitOfflineAudioContext;
        const decodeCtx = new OfflineCtx(2, 44100, 44100);

        const drumEntries = Object.entries(rawBank.drums);
        await Promise.all(
          drumEntries.map(async ([midiStr, item]) => {
            const midi = Number(midiStr);
            const ab = base64ToArrayBuffer(item.file);
            const audioBuf = await decodeCtx.decodeAudioData(ab);
            this.gmDrums.set(midi, {
              midi,
              originalPitch: item.originalPitch,
              coarseTune: item.coarseTune || 0,
              fineTune: item.fineTune || 0,
              buffer: audioBuf,
            });
          })
        );

        const decodedZones = await Promise.all(
          rawBank.pianoZones.map(async (zone) => {
            const ab = base64ToArrayBuffer(zone.file);
            const audioBuf = await decodeCtx.decodeAudioData(ab);
            return {
              keyRangeLow: zone.keyRangeLow ?? 0,
              keyRangeHigh: zone.keyRangeHigh ?? 127,
              originalPitch: zone.originalPitch,
              coarseTune: zone.coarseTune || 0,
              fineTune: zone.fineTune || 0,
              buffer: audioBuf,
            };
          })
        );

        this.gmPianoZones = decodedZones.sort((a, b) => a.keyRangeLow - b.keyRangeLow);
        this.gmStatus = 'ready';
        this.notifyStatusListeners();
      } catch (err) {
        console.warn('GM128 SoundFont load failed, falling back to physical synth:', err);
        this.gmStatus = 'error';
        this.notifyStatusListeners();
      }
    })();

    return this.gmLoadPromise;
  }

  private ensureContext(resumeIfSuspended = true): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      // Clean transparent Master Bus EQ (neutral low-end control + ultra-gentle mid/high balance, zero resonant humps)
      this.masterLowEq = this.ctx.createBiquadFilter();
      this.masterLowEq.type = 'lowshelf';
      this.masterLowEq.frequency.value = 65;
      this.masterLowEq.gain.value = 0.0;

      this.masterMidCutEq = this.ctx.createBiquadFilter();
      this.masterMidCutEq.type = 'peaking';
      this.masterMidCutEq.frequency.value = 320;
      this.masterMidCutEq.Q.value = 0.7;
      this.masterMidCutEq.gain.value = -0.6;

      this.masterHighEq = this.ctx.createBiquadFilter();
      this.masterHighEq.type = 'highshelf';
      this.masterHighEq.frequency.value = 6500;
      this.masterHighEq.gain.value = -1.0;

      // Gentle transparent studio bus glue (high threshold, soft knee, zero pumping)
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -10;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 2.2;
      this.compressor.attack.value = 0.012;
      this.compressor.release.value = 0.22;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.86;

      this.dryGain = this.ctx.createGain();
      this.dryGain.gain.value = 0.82;

      this.pianoBassBusGain = this.ctx.createGain();
      this.pianoBassBusGain.gain.value = 0.82;

      // Dedicated Independent Bass Bus (dry, tight sub clarity, zero sub buildup)
      this.bassTrackBusGain = this.ctx.createGain();
      this.bassTrackBusGain.gain.value = 0.62;

      this.wetGain = this.ctx.createGain();
      this.wetGain.gain.value = 0.12;

      this.drumBusGain = this.ctx.createGain();
      this.drumBusGain.gain.value = 0.8;

      // Flat Butterworth high-pass reverb return at 260Hz (Q=0 avoids cutoff resonance)
      this.reverbHpFilter = this.ctx.createBiquadFilter();
      this.reverbHpFilter.type = 'highpass';
      this.reverbHpFilter.frequency.value = 260;
      this.reverbHpFilter.Q.value = 0;

      // Smooth 0.72s Studio Room Impulse with soft 22ms early-reflection fade-in (zero metallic comb ringing)
      this.convolver = this.ctx.createConvolver();
      this.convolver.buffer = this.createStudioRoomImpulse(this.ctx, 0.72, 4.0);

      const noiseLen = Math.floor(this.ctx.sampleRate * 1.5);
      this.noiseBuffer = this.ctx.createBuffer(1, noiseLen, this.ctx.sampleRate);
      const nData = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < noiseLen; i++) {
        nData[i] = Math.random() * 2 - 1;
      }

      this.pianoBassBusGain.connect(this.dryGain);
      this.bassTrackBusGain.connect(this.masterLowEq);

      this.dryGain.connect(this.masterLowEq);
      this.wetGain.connect(this.reverbHpFilter);
      this.reverbHpFilter.connect(this.convolver);
      this.convolver.connect(this.masterLowEq);
      this.drumBusGain.connect(this.masterLowEq);

      this.masterLowEq.connect(this.masterMidCutEq);
      this.masterMidCutEq.connect(this.masterHighEq);
      this.masterHighEq.connect(this.compressor);
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
    }

    if (resumeIfSuspended && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private createStudioRoomImpulse(
    ctx: AudioContext,
    durationSec: number,
    decay: number
  ): AudioBuffer {
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * durationSec);
    const impulse = ctx.createBuffer(2, length, rate);

    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      const preDelaySamples = Math.floor(rate * (ch === 0 ? 0.014 : 0.018));
      const fadeSamples = Math.max(1, Math.floor(rate * 0.022));
      let lp1 = 0;
      let lp2 = 0;
      for (let i = 0; i < length; i++) {
        if (i < preDelaySamples) {
          data[i] = 0;
          continue;
        }
        const t = (i - preDelaySamples) / Math.max(1, length - preDelaySamples);
        const fadeIn = Math.min(1, (i - preDelaySamples) / fadeSamples);
        const env = Math.pow(1 - t, decay) * fadeIn;
        const white = (Math.random() * 2 - 1) * env;
        lp1 = lp1 * 0.68 + white * 0.32;
        lp2 = lp2 * 0.45 + lp1 * 0.55;
        data[i] = lp2 * 0.32;
      }
    }
    return impulse;
  }

  private triggerDrumHitGm128(drum: DrumEvent, whenCtxTime: number): boolean {
    const ctx = this.ensureContext();
    if (!this.drumBusGain || !this.reverbHpFilter) return false;

    const gmMidi = DRUM_GM_NOTE[drum.piece] ?? 38;
    const sample = this.gmDrums.get(gmMidi);
    if (!sample) return false;

    const groove: GrooveModeId = this.progression?.config.groove ?? 'boombap';
    const cc = this.getActiveCcProfile();
    const nrpn = getDream5504DrumNrpn(groove, drum.piece);

    // 1. GM Exclusive Hi-Hat Choke Group: Closed Hat (42) or Pedal Hat (44) chokes Open Hat (46)
    if (gmMidi === 42 || gmMidi === 44) {
      for (const openGain of this.activeOpenHatGains) {
        try {
          openGain.gain.setTargetAtTime(0.0001, whenCtxTime, 0.008);
        } catch {
          // Ignore disposed nodes
        }
      }
      this.activeOpenHatGains.clear();
    }

    // 2. CC11 Kick-to-Piano-Bass Micro-Ducking (smooth setTargetAtTime without clipping)
    if (drum.piece === 'kick' && !drum.isFill && this.pianoBassBusGain) {
      const duckGain = Math.max(0.68, Math.min(1.0, cc.kickDuckCc11Min / 127));
      this.pianoBassBusGain.gain.setTargetAtTime(duckGain, whenCtxTime, 0.006);
      this.pianoBassBusGain.gain.setTargetAtTime(1.0, whenCtxTime + 0.035, 0.045);
    }

    const velNorm = Math.max(0.15, Math.min(1.0, drum.velocity / 127));
    const nrpnLevelNorm = nrpn.level1A / 127;
    const chVolNorm = cc.drumCc7Volume / 127;
    const gainLevel = Math.pow(velNorm, 1.15) * nrpnLevelNorm * chVolNorm * 0.95;

    const src = ctx.createBufferSource();
    src.buffer = sample.buffer;

    // 3. DREAM 5504 NRPN 18rr Coarse Pitch Tuning per Drum Note
    if (nrpn.pitchSemitones !== 0) {
      src.playbackRate.setValueAtTime(
        Math.pow(2, nrpn.pitchSemitones / 12),
        whenCtxTime
      );
    }

    // 4. Subtle 52Hz sub-body support on FluidR3 Kick (36) without sub buildup
    if (drum.piece === 'kick') {
      const subOsc = ctx.createOscillator();
      const subGain = ctx.createGain();
      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(105, whenCtxTime);
      subOsc.frequency.exponentialRampToValueAtTime(52, whenCtxTime + 0.04);
      subOsc.frequency.exponentialRampToValueAtTime(42, whenCtxTime + 0.14);
      subGain.gain.setValueAtTime(0.001, whenCtxTime);
      subGain.gain.linearRampToValueAtTime(gainLevel * 0.18, whenCtxTime + 0.004);
      subGain.gain.setTargetAtTime(0.0001, whenCtxTime + 0.035, 0.04);
      subOsc.connect(subGain);
      subGain.connect(this.drumBusGain);
      subOsc.start(whenCtxTime);
      subOsc.stop(whenCtxTime + 0.22);
    }

    // 5. TVF Cutoff Filter (Butterworth Q=0 to avoid resonant peaks)
    const lpFilter = ctx.createBiquadFilter();
    lpFilter.type = 'lowpass';
    const brightNorm = Math.max(0.3, Math.min(1.0, cc.drumCc74Brightness / 127));
    const cutoffHz =
      drum.piece === 'kick'
        ? 3800 + brightNorm * 4500
        : 3400 + Math.pow(brightNorm, 1.25) * 11500;
    lpFilter.frequency.setValueAtTime(cutoffHz, whenCtxTime);
    lpFilter.Q.value = 0;

    // 6. Natural TVA Release Envelope (using setTargetAtTime with true timeConstant tau!)
    const gain = ctx.createGain();
    const holdFullBodySec =
      drum.piece === 'kick'
        ? 0.085
        : drum.piece === 'snare'
          ? 0.075
          : drum.piece === 'closed_hat' || drum.piece === 'pedal_hat'
            ? 0.025
            : 0.09;
    const tauSec = nrpn.decayTauSec * (0.7 + (cc.drumCc72Release / 127) * 0.6);

    gain.gain.setValueAtTime(gainLevel, whenCtxTime);
    gain.gain.setTargetAtTime(0.0001, whenCtxTime + holdFullBodySec, tauSec);

    // 7. DREAM 5504 NRPN 1Crr Per-Drum Pan
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.max(-0.5, Math.min(0.5, (nrpn.pan1C - 64) / 64));

    if (gmMidi === 46) {
      this.activeOpenHatGains.add(gain);
      src.onended = () => {
        this.activeOpenHatGains.delete(gain);
      };
    }

    src.connect(lpFilter);
    lpFilter.connect(gain);
    gain.connect(pan);
    pan.connect(this.drumBusGain);

    // 8. DREAM 5504 NRPN 1Drr Per-Drum Reverb Send (Kick=0, Hats=ultra-dry, Snare=tight room)
    if (nrpn.reverbSend1D > 0) {
      const revSend = ctx.createGain();
      revSend.gain.value = (nrpn.reverbSend1D / 127) * 0.22;
      pan.connect(revSend);
      revSend.connect(this.reverbHpFilter);
    }

    const stopAfterSec = Math.min(
      sample.buffer.duration,
      holdFullBodySec + tauSec * 4.5 + 0.05
    );
    src.start(whenCtxTime);
    src.stop(whenCtxTime + stopAfterSec);
    return true;
  }

  private triggerDrumHit(drum: DrumEvent, whenCtxTime: number): void {
    // FluidR3 Standard Kit lacks GM Brush Kit (PC 40), so synthesize authentic soft brush_swirl & brush_tap in WebAudio!
    const useSynthBrush = drum.piece === 'brush_swirl' || drum.piece === 'brush_tap';
    if (!useSynthBrush && this.soundMode === 'gm128' && this.gmStatus === 'ready') {
      if (this.triggerDrumHitGm128(drum, whenCtxTime)) {
        return;
      }
    }

    const ctx = this.ensureContext();
    if (!this.drumBusGain || !this.noiseBuffer) return;

    const vel = Math.max(0.12, Math.min(1.0, drum.velocity / 127));

    if (drum.piece === 'kick') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(148, whenCtxTime);
      osc.frequency.exponentialRampToValueAtTime(52, whenCtxTime + 0.055);
      osc.frequency.exponentialRampToValueAtTime(40, whenCtxTime + 0.18);

      gain.gain.setValueAtTime(0.0001, whenCtxTime);
      gain.gain.linearRampToValueAtTime(0.88 * vel, whenCtxTime + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, whenCtxTime + 0.24);

      const clickOsc = ctx.createOscillator();
      const clickGain = ctx.createGain();
      clickOsc.type = 'triangle';
      clickOsc.frequency.setValueAtTime(920, whenCtxTime);
      clickOsc.frequency.exponentialRampToValueAtTime(180, whenCtxTime + 0.016);
      clickGain.gain.setValueAtTime(0.24 * vel, whenCtxTime);
      clickGain.gain.exponentialRampToValueAtTime(0.0001, whenCtxTime + 0.02);

      osc.connect(gain);
      gain.connect(this.drumBusGain);
      clickOsc.connect(clickGain);
      clickGain.connect(this.drumBusGain);

      osc.start(whenCtxTime);
      osc.stop(whenCtxTime + 0.26);
      clickOsc.start(whenCtxTime);
      clickOsc.stop(whenCtxTime + 0.025);
      return;
    }

    if (drum.piece === 'brush_swirl' || drum.piece === 'brush_tap') {
      const isSwirl = drum.piece === 'brush_swirl';
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = this.noiseBuffer;

      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(isSwirl ? 1800 : 2200, whenCtxTime);
      hp.Q.value = 0;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(isSwirl ? 3600 : 4200, whenCtxTime);
      bp.Q.value = isSwirl ? 0.55 : 0.85;

      const noiseGain = ctx.createGain();
      const attack = isSwirl ? 0.045 : 0.004;
      const decay = isSwirl
        ? Math.max(0.28, Math.min(0.65, drum.durationBeats * 0.62))
        : 0.085;
      const amp = (isSwirl ? 0.24 : 0.3) * vel;
      noiseGain.gain.setValueAtTime(0.0001, whenCtxTime);
      noiseGain.gain.linearRampToValueAtTime(amp, whenCtxTime + attack);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, whenCtxTime + attack + decay);

      noiseSrc.connect(hp);
      hp.connect(bp);
      bp.connect(noiseGain);
      noiseGain.connect(this.drumBusGain);

      noiseSrc.start(whenCtxTime);
      noiseSrc.stop(whenCtxTime + attack + decay + 0.03);
      return;
    }

    if (drum.piece === 'snare' || drum.piece === 'ghost_snare') {
      const isGhost = drum.piece !== 'snare';
      const bodyOsc = ctx.createOscillator();
      const bodyGain = ctx.createGain();
      bodyOsc.type = 'triangle';
      bodyOsc.frequency.setValueAtTime(isGhost ? 210 : 192, whenCtxTime);
      bodyOsc.frequency.exponentialRampToValueAtTime(118, whenCtxTime + 0.075);

      const bodyAmp = (isGhost ? 0.18 : 0.42) * vel;
      bodyGain.gain.setValueAtTime(0.0001, whenCtxTime);
      bodyGain.gain.linearRampToValueAtTime(bodyAmp, whenCtxTime + 0.002);
      bodyGain.gain.exponentialRampToValueAtTime(
        0.0001,
        whenCtxTime + (isGhost ? 0.065 : 0.13)
      );

      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(isGhost ? 2400 : 2100, whenCtxTime);
      bp.Q.value = 0.7;

      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(950, whenCtxTime);
      hp.Q.value = 0;

      const noiseGain = ctx.createGain();
      const noiseAmp = (isGhost ? 0.22 : 0.56) * vel;
      const decay = isGhost ? 0.075 : 0.165;
      noiseGain.gain.setValueAtTime(0.0001, whenCtxTime);
      noiseGain.gain.linearRampToValueAtTime(noiseAmp, whenCtxTime + 0.002);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, whenCtxTime + decay);

      bodyOsc.connect(bodyGain);
      bodyGain.connect(this.drumBusGain);
      noiseSrc.connect(hp);
      hp.connect(bp);
      bp.connect(noiseGain);
      noiseGain.connect(this.drumBusGain);

      bodyOsc.start(whenCtxTime);
      bodyOsc.stop(whenCtxTime + 0.15);
      noiseSrc.start(whenCtxTime);
      noiseSrc.stop(whenCtxTime + decay + 0.02);
      return;
    }

    if (drum.piece === 'clap') {
      // Multi-burst crisp studio clap (zero resonance)
      const bursts = [0, 0.011, 0.022];
      for (let i = 0; i < bursts.length; i++) {
        const t0 = whenCtxTime + bursts[i];
        const noiseSrc = ctx.createBufferSource();
        noiseSrc.buffer = this.noiseBuffer;
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(1100, t0);
        hp.Q.value = 0;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(4200, t0);
        lp.Q.value = 0;
        const gain = ctx.createGain();
        const dur = i === bursts.length - 1 ? 0.13 : 0.022;
        const amp = (i === bursts.length - 1 ? 0.44 : 0.28) * vel;
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.linearRampToValueAtTime(amp, t0 + 0.002);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        noiseSrc.connect(hp);
        hp.connect(lp);
        lp.connect(gain);
        gain.connect(this.drumBusGain);
        noiseSrc.start(t0);
        noiseSrc.stop(t0 + dur + 0.02);
      }
      return;
    }

    if (drum.piece === 'shaker') {
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(4600, whenCtxTime);
      hp.Q.value = 0;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(9800, whenCtxTime);
      lp.Q.value = 0;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, whenCtxTime);
      gain.gain.linearRampToValueAtTime(0.16 * vel, whenCtxTime + 0.016);
      gain.gain.exponentialRampToValueAtTime(0.0001, whenCtxTime + 0.075);
      noiseSrc.connect(hp);
      hp.connect(lp);
      lp.connect(gain);
      gain.connect(this.drumBusGain);
      noiseSrc.start(whenCtxTime);
      noiseSrc.stop(whenCtxTime + 0.09);
      return;
    }

    if (
      drum.piece === 'closed_hat' ||
      drum.piece === 'pedal_hat' ||
      drum.piece === 'open_hat' ||
      drum.piece === 'ride' ||
      drum.piece === 'ride_bell' ||
      drum.piece === 'crash'
    ) {
      const isOpen = drum.piece === 'open_hat';
      const isRide = drum.piece === 'ride' || drum.piece === 'ride_bell';
      const isBell = drum.piece === 'ride_bell';
      const isCrash = drum.piece === 'crash';
      const decay = isCrash ? 0.72 : isBell ? 0.34 : isRide ? 0.36 : isOpen ? 0.24 : 0.048;

      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = this.noiseBuffer;

      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(isCrash || isRide ? 4200 : 6600, whenCtxTime);
      hp.Q.value = 0;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(isCrash ? 10500 : 12000, whenCtxTime);
      lp.Q.value = 0;

      const gain = ctx.createGain();
      const amp = (isCrash ? 0.28 : isRide ? 0.22 : isOpen ? 0.24 : 0.18) * vel;
      gain.gain.setValueAtTime(0.0001, whenCtxTime);
      gain.gain.linearRampToValueAtTime(amp, whenCtxTime + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0001, whenCtxTime + decay);

      noiseSrc.connect(hp);
      hp.connect(lp);
      lp.connect(gain);
      gain.connect(this.drumBusGain);

      if (isBell) {
        const bellOsc = ctx.createOscillator();
        const bellGain = ctx.createGain();
        bellOsc.type = 'sine';
        bellOsc.frequency.setValueAtTime(2480, whenCtxTime);
        bellGain.gain.setValueAtTime(0.0001, whenCtxTime);
        bellGain.gain.linearRampToValueAtTime(0.11 * vel, whenCtxTime + 0.002);
        bellGain.gain.exponentialRampToValueAtTime(0.0001, whenCtxTime + 0.26);
        bellOsc.connect(bellGain);
        bellGain.connect(this.drumBusGain);
        bellOsc.start(whenCtxTime);
        bellOsc.stop(whenCtxTime + 0.28);
      }

      noiseSrc.start(whenCtxTime);
      noiseSrc.stop(whenCtxTime + decay + 0.03);
      return;
    }

    // tom_hi / tom_mid / tom_low
    const isHi = drum.piece === 'tom_hi';
    const isLow = drum.piece === 'tom_low';
    const tomOsc = ctx.createOscillator();
    const tomGain = ctx.createGain();
    tomOsc.type = 'sine';
    tomOsc.frequency.setValueAtTime(isHi ? 215 : isLow ? 118 : 155, whenCtxTime);
    tomOsc.frequency.exponentialRampToValueAtTime(isHi ? 108 : isLow ? 58 : 78, whenCtxTime + (isLow ? 0.19 : 0.14));

    tomGain.gain.setValueAtTime(0.0001, whenCtxTime);
    tomGain.gain.linearRampToValueAtTime(0.54 * vel, whenCtxTime + 0.003);
    tomGain.gain.exponentialRampToValueAtTime(0.0001, whenCtxTime + (isLow ? 0.28 : 0.19));

    tomOsc.connect(tomGain);
    tomGain.connect(this.drumBusGain);
    tomOsc.start(whenCtxTime);
    tomOsc.stop(whenCtxTime + (isLow ? 0.3 : 0.21));
  }

  private findGm128PianoZone(midi: number): DecodedGm128PianoZone | null {
    if (this.gmPianoZones.length === 0) return null;
    for (const z of this.gmPianoZones) {
      if (midi >= z.keyRangeLow && midi <= z.keyRangeHigh) {
        return z;
      }
    }
    let best = this.gmPianoZones[0];
    let bestDist = 999;
    for (const z of this.gmPianoZones) {
      const center = (z.keyRangeLow + z.keyRangeHigh) * 0.5;
      const dist = Math.abs(midi - center);
      if (dist < bestDist) {
        bestDist = dist;
        best = z;
      }
    }
    return best;
  }

  private triggerPianoNoteGm128(
    note: PianoNoteEvent,
    whenCtxTime: number,
    bpm: number
  ): boolean {
    const ctx = this.ensureContext();
    if (!this.dryGain || !this.wetGain || !this.pianoBassBusGain) return false;

    const zone = this.findGm128PianoZone(note.midi);
    if (!zone) return false;

    const cc = this.getActiveCcProfile();
    const secPerBeat = 60 / bpm;

    // 1. Honor SAM5504 strict 3-Tier CC64 Damper Depth (ONLY 24 = dry/lift floor, 64 = half-pedal, 108 = deep; NO 0, NO 127)
    let maxHoldBeats = note.durationBeats;
    let pedalDepth: 24 | 64 | 108 = 24;
    if (this.progression) {
      const parentChord = this.progression.chords.find((c) => c.id === note.chordId);
      const chordEndBeat = parentChord
        ? parentChord.beatStart + parentChord.durationBeats
        : note.startBeat + note.durationBeats;
      const activePedal = this.progression.pedals.find(
        (p) => p.startBeat <= note.startBeat + 0.08 && note.startBeat < p.endBeat
      );
      if (activePedal && (activePedal.depth === 64 || activePedal.depth === 108)) {
        pedalDepth = activePedal.depth;
        const remainToPedalEnd = Math.max(note.durationBeats, activePedal.endBeat - note.startBeat);
        const holdFactor = pedalDepth === 108 ? 1.0 : 0.68;
        const blendedHold =
          note.durationBeats + (remainToPedalEnd - note.durationBeats) * holdFactor;
        maxHoldBeats = Math.max(0.14, Math.min(blendedHold, chordEndBeat - note.startBeat - 0.02));
      } else if (parentChord) {
        maxHoldBeats = Math.max(0.11, Math.min(note.durationBeats, chordEndBeat - note.startBeat - 0.02));
      }
    }

    const activeGateSec = Math.max(pedalDepth >= 64 ? 0.18 : 0.13, maxHoldBeats * secPerBeat);
    // Faithful SAM5504 3-tier damper release contrast: 24=dry/lift floor | 64=half-pedal | 108=deep bloom
    const cc72Factor = cc.pianoCc72Release / 127;
    const releaseTauSec =
      pedalDepth === 108
        ? 0.19 + cc72Factor * 0.15
        : pedalDepth === 64
          ? 0.125 + cc72Factor * 0.1
          : 0.072 + cc72Factor * 0.045;

    const baseDetune =
      zone.originalPitch - 100 * (zone.coarseTune || 0) - (zone.fineTune || 0);
    const playbackRate = Math.pow(2, (100 * note.midi - baseDetune) / 1200);

    const velNorm = Math.max(0.1, Math.min(1, note.velocity / 127));
    const chVolNorm = cc.pianoCc7Volume / 127;
    // DREAM SAM5504 3-Layer Piano Velocity Curve (46=pp felt / 92=mf body / 127=ff concert crown)
    // Balanced headroom so 46 stays audible & velvety, 92 carries the groove, and 127 sings without clipping!
    const layerGain =
      note.velocity <= 46 ? 0.28 : note.velocity <= 92 ? 0.62 : 0.94;
    const gainLevel =
      layerGain * chVolNorm * (note.midi < 48 ? 0.62 : 0.52);

    const src = ctx.createBufferSource();
    src.buffer = zone.buffer;
    src.playbackRate.setValueAtTime(playbackRate, whenCtxTime);

    // 2. Butterworth Q=0 High-Pass RH Comping at 120Hz so RH never muddies LH Bass & Kick
    const hpFilter = ctx.createBiquadFilter();
    hpFilter.type = 'highpass';
    hpFilter.frequency.setValueAtTime(note.hand === 'RH' ? 120 : 32, whenCtxTime);
    hpFilter.Q.value = 0;

    // 3. Natural Open Piano Tone Filter (Butterworth Q=0, zero cutoff resonance/sweeping)
    const lpFilter = ctx.createBiquadFilter();
    lpFilter.type = 'lowpass';
    const freq = midiToFreq(note.midi);
    const brightNorm = Math.max(0.35, Math.min(1.0, cc.pianoCc74Brightness / 127));
    const layerTimbre =
      note.velocity <= 46 ? 0.28 : note.velocity <= 92 ? 0.62 : 1.0;
    const cutoff = Math.min(
      14000,
      Math.max(2400, freq * (2.6 + brightNorm * (3.2 + layerTimbre * 8.2)))
    );
    lpFilter.frequency.setValueAtTime(cutoff, whenCtxTime);
    lpFilter.frequency.setTargetAtTime(
      Math.max(1800, freq * 3.8),
      whenCtxTime + 0.06,
      activeGateSec * 0.85
    );
    lpFilter.Q.value = 0;

    // 4. Natural Piano Envelope using setTargetAtTime (never chops off note body!)
    const noteOut = ctx.createGain();
    noteOut.gain.setValueAtTime(0.001, whenCtxTime);
    noteOut.gain.linearRampToValueAtTime(gainLevel, whenCtxTime + 0.004);
    // Gentle acoustic piano string decay while key is held
    noteOut.gain.setTargetAtTime(gainLevel * 0.55, whenCtxTime + 0.015, 0.45);
    // Smooth damper felt release when key/pedal releases at activeGateSec
    noteOut.gain.setTargetAtTime(0.0001, whenCtxTime + activeGateSec, releaseTauSec);

    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.max(-0.3, Math.min(0.3, ((note.midi - 60) / 36) * 0.28));

    src.connect(hpFilter);
    hpFilter.connect(lpFilter);
    lpFilter.connect(noteOut);
    noteOut.connect(pan);

    if (note.hand === 'LH' || note.midi < 53) {
      pan.connect(this.pianoBassBusGain);
    } else {
      pan.connect(this.dryGain);
      pan.connect(this.wetGain);
    }

    const totalStopSec = Math.min(
      zone.buffer.duration / playbackRate,
      activeGateSec + releaseTauSec * 4.5 + 0.05
    );
    src.start(whenCtxTime);
    src.stop(whenCtxTime + totalStopSec);
    return true;
  }

  private triggerElectricPianoNote(
    note: PianoNoteEvent,
    program: number,
    whenCtxTime: number,
    bpm: number
  ): void {
    const ctx = this.ensureContext();
    if (!this.dryGain || !this.wetGain || !this.pianoBassBusGain) return;

    const isDxBell = program === 5; // GM 5 Electric Piano 2 (DX7 crystalline bell) vs GM 4 Rhodes Mark I
    const secPerBeat = 60 / bpm;
    let holdBeats = note.durationBeats;
    let pedalDepth: 24 | 64 | 108 = 24;
    if (this.progression) {
      const activePedal = this.progression.pedals.find(
        (p) => p.startBeat <= note.startBeat + 0.08 && note.startBeat < p.endBeat
      );
      if (activePedal && (activePedal.depth === 64 || activePedal.depth === 108)) {
        pedalDepth = activePedal.depth;
        const remain = Math.max(note.durationBeats, activePedal.endBeat - note.startBeat);
        const holdFactor = pedalDepth === 108 ? 0.96 : 0.65;
        holdBeats = note.durationBeats + (remain - note.durationBeats) * holdFactor;
      }
    }
    const releaseSec = pedalDepth === 108 ? 0.42 : pedalDepth === 64 ? 0.24 : 0.13;
    const gateSec = Math.max(0.12, holdBeats * secPerBeat);

    const freq = midiToFreq(note.midi);
    const layerGain = note.velocity <= 46 ? 0.28 : note.velocity <= 92 ? 0.58 : 0.88;
    const gainLevel = layerGain * (note.midi < 48 ? 0.26 : 0.22);

    // Flat Butterworth Q=0 tone shaping (zero resonant harshness)
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(note.hand === 'RH' ? 130 : 42, whenCtxTime);
    hp.Q.value = 0;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    const startCut = isDxBell
      ? Math.min(8200, Math.max(2400, freq * 7.5))
      : Math.min(4200, Math.max(1350, freq * 4.2));
    lp.frequency.setValueAtTime(startCut, whenCtxTime);
    lp.frequency.setTargetAtTime(Math.max(850, freq * (isDxBell ? 3.0 : 2.0)), whenCtxTime + 0.04, 0.32);
    lp.Q.value = 0;

    const noteOut = ctx.createGain();
    noteOut.gain.setValueAtTime(0.0001, whenCtxTime);
    noteOut.gain.linearRampToValueAtTime(gainLevel, whenCtxTime + 0.006);
    noteOut.gain.setTargetAtTime(gainLevel * 0.52, whenCtxTime + 0.025, 0.45);
    noteOut.gain.setTargetAtTime(0.0001, whenCtxTime + gateSec, releaseSec);

    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.max(-0.32, Math.min(0.28, -0.09 + ((note.midi - 60) / 48) * 0.22));

    const stopAt = whenCtxTime + gateSec + releaseSec * 4.2 + 0.05;

    // Warm Rhodes body (fundamental sine + gentle 2nd harmonic + fast decaying tine)
    // or DX7 crystalline bell (fundamental sine + shimmering 3rd/7th bell partial)
    const carrier = ctx.createOscillator();
    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(freq, whenCtxTime);
    const carrierGain = ctx.createGain();
    carrierGain.gain.value = 0.78;

    const body2 = ctx.createOscillator();
    body2.type = isDxBell ? 'sine' : 'triangle';
    body2.frequency.setValueAtTime(freq * 2, whenCtxTime);
    body2.detune.setValueAtTime(isDxBell ? 1.5 : -1.2, whenCtxTime);
    const body2Gain = ctx.createGain();
    body2Gain.gain.setValueAtTime(isDxBell ? 0.22 : 0.16, whenCtxTime);
    body2Gain.gain.setTargetAtTime(0.04, whenCtxTime + 0.02, 0.18);

    const tine = ctx.createOscillator();
    tine.type = 'sine';
    tine.frequency.setValueAtTime(freq * (isDxBell ? 7.0 : 3.0), whenCtxTime);
    const tineGain = ctx.createGain();
    const tineAmp = (isDxBell ? 0.16 : 0.11) * (note.velocity >= 110 ? 1.25 : 0.85);
    tineGain.gain.setValueAtTime(0.0001, whenCtxTime);
    tineGain.gain.linearRampToValueAtTime(tineAmp, whenCtxTime + 0.003);
    tineGain.gain.exponentialRampToValueAtTime(0.0001, whenCtxTime + (isDxBell ? 0.22 : 0.09));

    carrier.connect(carrierGain);
    carrierGain.connect(hp);
    body2.connect(body2Gain);
    body2Gain.connect(hp);
    tine.connect(tineGain);
    tineGain.connect(hp);

    hp.connect(lp);
    lp.connect(noteOut);
    noteOut.connect(pan);
    if (note.hand === 'LH' || note.midi < 53) {
      pan.connect(this.pianoBassBusGain);
    } else {
      pan.connect(this.dryGain);
      pan.connect(this.wetGain);
    }

    carrier.start(whenCtxTime);
    body2.start(whenCtxTime);
    tine.start(whenCtxTime);
    carrier.stop(stopAt);
    body2.stop(stopAt);
    tine.stop(whenCtxTime + (isDxBell ? 0.26 : 0.12));

    this.activeSynthVoices.add(carrier);
    this.activeSynthVoices.add(body2);
    carrier.onended = () => {
      this.activeSynthVoices.delete(carrier);
      this.activeSynthVoices.delete(body2);
    };
  }

  private triggerPianoNote(note: PianoNoteEvent, whenCtxTime: number, bpm: number): void {
    // Honor style-specific electric piano timbres (GM PC 4 Rhodes for Lo-Fi/R&B, GM PC 5 DX EP for Slow-Jam)
    const pianoProgram = this.progression?.pianoProgram ?? 0;
    if (pianoProgram === 4 || pianoProgram === 5) {
      this.triggerElectricPianoNote(note, pianoProgram, whenCtxTime, bpm);
      return;
    }

    if (this.soundMode === 'gm128' && this.gmStatus === 'ready') {
      if (this.triggerPianoNoteGm128(note, whenCtxTime, bpm)) {
        return;
      }
    }

    const ctx = this.ensureContext();
    if (!this.dryGain || !this.wetGain) return;

    const secPerBeat = 60 / bpm;
    let holdBeats = note.durationBeats;
    let pedalDepth: 24 | 64 | 108 = 24;
    if (this.progression) {
      const activePedal = this.progression.pedals.find(
        (p) => p.startBeat <= note.startBeat + 0.08 && note.startBeat < p.endBeat
      );
      if (activePedal && (activePedal.depth === 64 || activePedal.depth === 108)) {
        pedalDepth = activePedal.depth;
        const remain = Math.max(note.durationBeats, activePedal.endBeat - note.startBeat);
        const holdFactor = pedalDepth === 108 ? 1.0 : 0.68;
        holdBeats = note.durationBeats + (remain - note.durationBeats) * holdFactor;
      }
    }
    const sustainTail =
      pedalDepth === 108
        ? Math.max(0.75, Math.min(3.2, (88 - note.midi) * 0.04 + 0.8))
        : pedalDepth === 64
          ? Math.max(0.45, Math.min(1.8, (88 - note.midi) * 0.025 + 0.45))
          : 0.22;
    const noteHoldSec = Math.max(
      0.14,
      holdBeats * secPerBeat + sustainTail * (pedalDepth === 108 ? 0.45 : pedalDepth === 64 ? 0.36 : 0.26)
    );

    const freq = midiToFreq(note.midi);
    const velNorm = Math.max(0.08, Math.min(1, note.velocity / 127));
    const layerGain =
      note.velocity <= 46 ? 0.28 : note.velocity <= 92 ? 0.62 : 0.94;
    const gainLevel = layerGain * (note.midi < 48 ? 0.28 : 0.22);

    const noteOut = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const layerTimbre =
      note.velocity <= 46 ? 0.25 : note.velocity <= 92 ? 0.6 : 1.0;
    const brightness = Math.min(9200, Math.max(1800, freq * (2.4 + layerTimbre * 7.2)));
    filter.frequency.setValueAtTime(brightness, whenCtxTime);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(900, freq * 2.2),
      whenCtxTime + noteHoldSec
    );
    filter.Q.value = 0;

    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.max(-0.45, Math.min(0.45, ((note.midi - 60) / 36) * 0.42));

    noteOut.gain.setValueAtTime(0.0001, whenCtxTime);
    noteOut.gain.linearRampToValueAtTime(gainLevel, whenCtxTime + 0.009);
    noteOut.gain.exponentialRampToValueAtTime(gainLevel * 0.42, whenCtxTime + 0.22);
    noteOut.gain.exponentialRampToValueAtTime(0.0001, whenCtxTime + noteHoldSec);

    const partials: Array<{ ratio: number; type: OscillatorType; amp: number; detune: number }> = [
      { ratio: 1.0, type: 'triangle', amp: 0.76, detune: -0.6 },
      { ratio: 2.0, type: 'sine', amp: 0.24, detune: 0.8 },
      { ratio: 3.0, type: 'sine', amp: 0.06 * velNorm, detune: -0.8 },
    ];

    partials.forEach((p) => {
      const osc = ctx.createOscillator();
      const pGain = ctx.createGain();
      osc.type = p.type;
      osc.frequency.setValueAtTime(freq * p.ratio, whenCtxTime);
      osc.detune.setValueAtTime(p.detune, whenCtxTime);
      pGain.gain.value = p.amp;
      osc.connect(pGain);
      pGain.connect(filter);
      osc.start(whenCtxTime);
      osc.stop(whenCtxTime + noteHoldSec + 0.05);
    });

    const hammerOsc = ctx.createOscillator();
    const hammerGain = ctx.createGain();
    hammerOsc.type = 'sine';
    hammerOsc.frequency.setValueAtTime(Math.min(1800, freq * 1.5), whenCtxTime);
    hammerOsc.frequency.exponentialRampToValueAtTime(Math.max(80, freq * 0.5), whenCtxTime + 0.025);
    hammerGain.gain.setValueAtTime(gainLevel * 0.16, whenCtxTime);
    hammerGain.gain.exponentialRampToValueAtTime(0.0001, whenCtxTime + 0.032);
    hammerOsc.connect(hammerGain);
    hammerGain.connect(pan);
    hammerOsc.start(whenCtxTime);
    hammerOsc.stop(whenCtxTime + 0.04);

    filter.connect(noteOut);
    noteOut.connect(pan);
    pan.connect(this.dryGain);
    pan.connect(this.wetGain);
  }

  private triggerBassNote(
    bass: BassNoteEvent,
    timbre: BassStyleTimbre,
    whenCtxTime: number,
    bpm: number
  ): void {
    const ctx = this.ensureContext();
    if (!this.bassTrackBusGain) return;

    const spb = 60 / bpm;
    const gateSec = Math.max(0.09, bass.durationBeats * spb);
    const freq = midiToFreq(bass.midi);
    const velNorm = Math.max(0.25, Math.min(1.0, bass.velocity / 127));

    const gain = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';

    const oscMain = ctx.createOscillator();
    const oscOver = ctx.createOscillator();
    const overGain = ctx.createGain();

    if (timbre === 'sub_sine') {
      oscMain.type = 'sine';
      oscMain.frequency.setValueAtTime(freq, whenCtxTime);
      oscOver.type = 'triangle';
      oscOver.frequency.setValueAtTime(freq * 2, whenCtxTime);
      overGain.gain.value = 0.1;
      lp.frequency.setValueAtTime(320, whenCtxTime);
      lp.Q.value = 0;

      const amp = 0.42 * velNorm;
      gain.gain.setValueAtTime(0.0001, whenCtxTime);
      gain.gain.linearRampToValueAtTime(amp, whenCtxTime + 0.006);
      gain.gain.setTargetAtTime(amp * 0.82, whenCtxTime + 0.02, 0.28);
      gain.gain.setTargetAtTime(0.0001, whenCtxTime + gateSec, 0.045);
    } else if (timbre === 'upright_acoustic') {
      oscMain.type = 'triangle';
      oscMain.frequency.setValueAtTime(freq * 1.005, whenCtxTime);
      oscMain.frequency.exponentialRampToValueAtTime(freq, whenCtxTime + 0.025);
      oscOver.type = 'sine';
      oscOver.frequency.setValueAtTime(freq, whenCtxTime);
      overGain.gain.value = 0.55;

      lp.frequency.setValueAtTime(Math.min(1100, freq * 6.0), whenCtxTime);
      lp.frequency.setTargetAtTime(Math.max(240, freq * 2.4), whenCtxTime + 0.02, 0.16);
      lp.Q.value = 0;

      const amp = 0.42 * velNorm;
      gain.gain.setValueAtTime(0.0001, whenCtxTime);
      gain.gain.linearRampToValueAtTime(amp, whenCtxTime + 0.008);
      gain.gain.setTargetAtTime(amp * 0.55, whenCtxTime + 0.03, 0.22);
      gain.gain.setTargetAtTime(0.0001, whenCtxTime + gateSec, 0.075);
    } else {
      // finger_electric / pick_electric (clean flat lowpass Q=0, zero resonant peak)
      const isPick = timbre === 'pick_electric';
      oscMain.type = 'triangle';
      oscMain.frequency.setValueAtTime(freq, whenCtxTime);
      oscOver.type = 'sawtooth';
      oscOver.frequency.setValueAtTime(freq, whenCtxTime);
      overGain.gain.value = isPick ? 0.14 : 0.1;

      lp.frequency.setValueAtTime(isPick ? 1150 : 780, whenCtxTime);
      lp.frequency.setTargetAtTime(isPick ? 480 : 380, whenCtxTime + 0.025, 0.14);
      lp.Q.value = 0;

      const amp = 0.38 * velNorm;
      gain.gain.setValueAtTime(0.0001, whenCtxTime);
      gain.gain.linearRampToValueAtTime(amp, whenCtxTime + 0.004);
      gain.gain.setTargetAtTime(amp * 0.74, whenCtxTime + 0.025, 0.3);
      gain.gain.setTargetAtTime(0.0001, whenCtxTime + gateSec, 0.05);
    }

    oscMain.connect(lp);
    oscOver.connect(overGain);
    overGain.connect(lp);
    lp.connect(gain);
    gain.connect(this.bassTrackBusGain);

    const stopAt = whenCtxTime + gateSec + 0.28;
    oscMain.start(whenCtxTime);
    oscOver.start(whenCtxTime);
    oscMain.stop(stopAt);
    oscOver.stop(stopAt);
    this.activeSynthVoices.add(oscMain);
    this.activeSynthVoices.add(oscOver);
    oscMain.onended = () => {
      this.activeSynthVoices.delete(oscMain);
      this.activeSynthVoices.delete(oscOver);
    };
  }

  public auditionNotes(notes: PianoNoteEvent[], bpm: number): void {
    const ctx = this.ensureContext();
    void this.preloadGm128Bank();
    const now = ctx.currentTime + 0.02;
    const secPerBeat = 60 / bpm;
    for (const n of notes) {
      this.triggerPianoNote(n, now + n.startBeat * secPerBeat, bpm);
    }
  }

  public setProgression(progression: ProgressionResult): void {
    const wasPlaying = this.isPlaying;
    const prevBeat = this.currentBeat;
    this.progression = progression;
    if (wasPlaying && this.ctx) {
      const clampedBeat = prevBeat % Math.max(4, progression.totalBeats);
      this.currentBeat = clampedBeat;
      const secPerBeat = 60 / progression.config.tempoBpm;
      this.loopStartCtxTime = this.ctx.currentTime - clampedBeat * secPerBeat;
      this.scheduledUntilBeat = clampedBeat;
    }
  }

  public start(
    progression: ProgressionResult,
    startBeat = 0,
    onFrame?: (
      beat: number,
      activeChordId: string | null,
      activeMidis: Set<number>,
      activeDrums: Set<DrumPiece>
    ) => void
  ): void {
    const ctx = this.ensureContext();
    void this.preloadGm128Bank();
    this.stop();

    this.progression = progression;
    if (this.wetGain) {
      const cc = this.getActiveCcProfile();
      this.wetGain.gain.setValueAtTime((cc.pianoCc91Reverb / 127) * 0.16, ctx.currentTime);
    }
    this.onFrameCallback = onFrame ?? null;
    this.isPlaying = true;
    this.currentBeat = startBeat % Math.max(1, progression.totalBeats);

    const secPerBeat = 60 / progression.config.tempoBpm;
    this.loopStartCtxTime = ctx.currentTime + 0.04 - this.currentBeat * secPerBeat;
    this.scheduledUntilBeat = this.currentBeat - 0.001;

    this.timerId = window.setInterval(() => this.schedulerTick(), 25);
    this.schedulerTick();

    const loopVisual = () => {
      if (!this.isPlaying || !this.ctx || !this.progression) return;
      const elapsedSec = Math.max(0, this.ctx.currentTime - this.loopStartCtxTime);
      const spb = 60 / this.progression.config.tempoBpm;
      const rawBeat = elapsedSec / spb;
      const beat = rawBeat % this.progression.totalBeats;
      this.currentBeat = beat;

      const activeChord =
        this.progression.chords.find(
          (c) => beat >= c.beatStart && beat < c.beatStart + c.durationBeats
        ) ?? null;

      const activeMidis = new Set<number>();
      for (const n of this.progression.notes) {
        if (beat >= n.startBeat && beat <= n.startBeat + Math.min(n.durationBeats, 1.4)) {
          activeMidis.add(n.midi);
        }
      }

      const activeDrums = new Set<DrumPiece>();
      for (const d of this.progression.drums) {
        if (beat >= d.startBeat && beat <= d.startBeat + 0.22) {
          activeDrums.add(d.piece);
        }
      }

      if (this.onFrameCallback) {
        this.onFrameCallback(beat, activeChord ? activeChord.id : null, activeMidis, activeDrums);
      }

      this.rafId = window.requestAnimationFrame(loopVisual);
    };
    this.rafId = window.requestAnimationFrame(loopVisual);
  }

  private schedulerTick(): void {
    if (!this.isPlaying || !this.ctx || !this.progression) return;

    const totalBeats = this.progression.totalBeats;
    if (totalBeats <= 0) return;

    const spb = 60 / this.progression.config.tempoBpm;
    const nowBeat = (this.ctx.currentTime - this.loopStartCtxTime) / spb;
    const lookaheadBeats = 0.25 / spb; // 250ms hardware clock lookahead
    const targetBeat = nowBeat + lookaheadBeats;

    const fromBeat = this.scheduledUntilBeat;
    const startLoop = Math.floor(Math.max(0, fromBeat) / totalBeats);
    const endLoop = Math.floor(Math.max(0, targetBeat) / totalBeats);

    for (let loopIdx = startLoop; loopIdx <= endLoop; loopIdx++) {
      const loopOffset = loopIdx * totalBeats;

      // 1. Schedule Master Drum Skeleton & Drum Fills on the shared hardware clock
      for (const drum of this.progression.drums) {
        const absBeat = loopOffset + drum.startBeat;
        if (absBeat > fromBeat && absBeat <= targetBeat) {
          const whenCtx = this.loopStartCtxTime + absBeat * spb;
          if (whenCtx >= this.ctx.currentTime - 0.02) {
            this.triggerDrumHit(drum, Math.max(this.ctx.currentTime, whenCtx));
          }
        }
      }

      // 2. Schedule GrooveContract-Locked Independent Bass
      for (const bass of this.progression.bassNotes) {
        const absBeat = loopOffset + bass.startBeat;
        if (absBeat > fromBeat && absBeat <= targetBeat) {
          const whenCtx = this.loopStartCtxTime + absBeat * spb;
          if (whenCtx >= this.ctx.currentTime - 0.02) {
            this.triggerBassNote(
              bass,
              this.progression.bassTimbre,
              Math.max(this.ctx.currentTime, whenCtx),
              this.progression.config.tempoBpm
            );
          }
        }
      }

      // 3. Schedule Piano Accompaniment aligned to the exact same clock & Groove Contract
      for (const note of this.progression.notes) {
        const absBeat = loopOffset + note.startBeat;
        if (absBeat > fromBeat && absBeat <= targetBeat) {
          const whenCtx = this.loopStartCtxTime + absBeat * spb;
          if (whenCtx >= this.ctx.currentTime - 0.02) {
            this.triggerPianoNote(
              note,
              Math.max(this.ctx.currentTime, whenCtx),
              this.progression.config.tempoBpm
            );
          }
        }
      }

    }

    this.scheduledUntilBeat = targetBeat;
  }

  public stop(): void {
    this.isPlaying = false;
    this.activeOpenHatGains.clear();
    if (this.ctx) {
      for (const osc of this.activeSynthVoices) {
        try {
          osc.stop(this.ctx.currentTime + 0.06);
        } catch {
          // Ignore already-stopped nodes
        }
      }
    }
    this.activeSynthVoices.clear();
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public getIsPlaying(): boolean {
    return this.isPlaying;
  }
}

export const pianoAudio = new ConcertPianoAudioEngine();
