import { WorkletSynthesizer } from 'spessasynth_lib';
import { GM128_GROOVE_CC_PROFILES } from './corpus100';
import { performanceTimeline } from './performanceTimeline';
import { resolveCompChorusSend } from './midiExport';
import { closeNoteGates } from './midiNotes';
import {
  DrumPiece,
  Gm128CcProfile,
  PianoNoteEvent,
  ProgressionResult,
  SoundEngineMode,
} from './types';

// Firmware CH-MAP v3 (channel 0 is reserved for live keyboard/takeover)
const CH_USER = 0;
const SF2_URL = '/gm128/GeneralUser-GS.sf2';
const WORKLET_URL = '/gm128/spessasynth_processor.min.js';
const LOOKAHEAD_SECONDS = 0.05;

export type Gm128BankStatus = 'loading' | 'ready' | 'error';

// The worklet can silence a channel immediately, but cannot retract scheduled
// messages. Reuse that channel only after its last submitted message ran.
// Playback and manual input never own the same channels.
class MidiOutput {
  private readonly channels = new Set<number>();
  private through = -Infinity;
  private closed = false;

  submitted(channel: number, time: number) {
    this.channels.add(channel);
    this.through = Math.max(this.through, time);
  }

  close(synth: WorkletSynthesizer | null) {
    if (!synth || this.closed || !this.channels.size) return;
    for (const ch of this.channels) synth.midiChannels[ch].setSystemParameter('isMuted', true);
    this.closed = true;
  }

  acquire(synth: WorkletSynthesizer, ctx: AudioContext) {
    if (!this.closed) return true;
    // currentTime points at the next block. SpessaSynth consumes due MIDI
    // at the start of each render quantum (128 frames by default).
    const frames = (ctx as AudioContext & { renderQuantumSize?: number }).renderQuantumSize ?? 128;
    if (ctx.currentTime - frames / ctx.sampleRate <= this.through) return false;
    for (const ch of this.channels) synth.midiChannels[ch].setSystemParameter('isMuted', false);
    this.channels.clear();
    this.closed = false;
    return true;
  }
}

interface Audition {
  events: { seconds: number; data: number[] }[];
  next: number;
  origin?: number;
}

class ConcertPianoAudioEngine {
  private ctx: AudioContext | null = null;
  private synth: WorkletSynthesizer | null = null;
  private masterGain: GainNode | null = null;

  private readonly soundMode: SoundEngineMode = 'gm128';
  private gmStatus: Gm128BankStatus = 'loading';
  private gmLoadPromise: Promise<void> | null = null;
  private statusListeners = new Set<
    (status: Gm128BankStatus, mode: SoundEngineMode) => void
  >();

  private isPlaying = false;
  private readonly playback = new MidiOutput();
  private readonly keyboard = new MidiOutput();
  private audition: Audition | null = null;
  private progression: ProgressionResult | null = null;
  private timeline: ReturnType<typeof performanceTimeline> | null = null;
  private nextMessage = 0;
  private scheduledLoop = 0;
  private readyAt = Infinity;
  private loopStartCtxTime = 0;
  private currentBeat = 0;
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

  public setSoundMode(_mode: SoundEngineMode): void {
    void this.preloadGm128Bank();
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

  private ensureContext(resumeIfSuspended = true): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      // Pure linear gain staging only (zero EQ/compressor coloration)
      this.masterGain.gain.value = 1.85;
      this.masterGain.connect(this.ctx.destination);
    }
    if (resumeIfSuspended && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public async preloadGm128Bank(): Promise<void> {
    if (this.gmStatus === 'ready') return;
    if (this.gmLoadPromise) return this.gmLoadPromise;

    this.gmStatus = 'loading';
    this.notifyStatusListeners();

    this.gmLoadPromise = (async () => {
      try {
        const ctx = this.ensureContext(false);
        const [sf2Res] = await Promise.all([
          fetch(SF2_URL),
          ctx.audioWorklet.addModule(WORKLET_URL),
        ]);
        if (!sf2Res.ok) {
          throw new Error(`HTTP ${sf2Res.status} loading ${SF2_URL}`);
        }
        const sf2Buffer = await sf2Res.arrayBuffer();

        const synth = new WorkletSynthesizer(ctx, {
          eventsEnabled: false,
          convolverMode: false,
        });
        synth.setLogLevel(false, false, false);
        await synth.soundBankManager.addSoundBank(sf2Buffer, 'generaluser-gs');
        await synth.isReady;
        synth.reset();

        if (this.masterGain) {
          synth.connect(this.masterGain);
        } else {
          synth.connect(ctx.destination);
        }

        this.synth = synth;
        this.gmStatus = 'ready';
        if (this.isPlaying) this.schedulerTick();
        this.notifyStatusListeners();
      } catch (err) {
        console.error('GeneralUser GS SoundFont load failed:', err);
        this.gmStatus = 'error';
        this.gmLoadPromise = null;
        this.notifyStatusListeners();
      }
    })();

    return this.gmLoadPromise;
  }

  private dispatch(data: number[], time: number): void {
    const [status, key, value] = data;
    const channel = status & 15;
    (channel === CH_USER ? this.keyboard : this.playback).submitted(channel, time);
    switch (status & 0xf0) {
      case 0x90: this.synth!.noteOn(channel, key, value, { time }); break;
      case 0x80: this.synth!.noteOff(channel, key, { time }); break;
      case 0xc0: this.synth!.programChange(channel, key, { time }); break;
      default: this.synth!.sendMessage(data, 0, { time });
    }
  }

  private beginAt(beat: number): void {
    this.currentBeat = beat;
    this.readyAt = Infinity;
    if (!this.ctx || !this.synth || !this.timeline || this.timeline.duration <= 0) return;
    const { index, restore, sustained } = this.timeline.seek(beat);
    this.nextMessage = index;
    this.scheduledLoop = 0;
    this.readyAt = this.ctx.currentTime + 0.03;
    this.loopStartCtxTime = this.readyAt - this.timeline.secondsAtBeat(beat);
    // Use the existing preroll to reconstruct released notes under CC64.
    // Keep both the gate and the gap before any new attack above 5 ms.
    const setupAt = sustained.length ? this.readyAt - 0.016 : this.readyAt;
    for (const data of restore) if ((data[0] & 0xf0) !== 0x90) this.dispatch(data, setupAt);
    for (const data of sustained) this.dispatch(data, setupAt);
    for (const [status, pitch] of sustained) {
      this.dispatch([0x80 | (status & 15), pitch, 0], setupAt + 0.008);
    }
    for (const data of restore) if ((data[0] & 0xf0) === 0x90) this.dispatch(data, this.readyAt);
  }

  public auditionNotes(notes: PianoNoteEvent[], bpm: number): void {
    const ctx = this.ensureContext(true);
    void this.preloadGm128Bank();
    if (this.gmStatus !== 'ready' || !this.synth) return;

    this.keyboard.close(this.synth);
    const events: Audition['events'] = [];
    const secPerBeat = 60 / bpm;
    const key = (n: PianoNoteEvent) => Math.max(21, Math.min(108, Math.round(n.midi)));
    for (const n of closeNoteGates(notes, key, Infinity, 1, bpm)) {
      const pitch = key(n);
      const vel = Math.max(1, Math.min(127, Math.round(n.velocity)));
      const onSec = n.startBeat * secPerBeat;
      const offSec = onSec + Math.max(0.005, n.durationBeats * secPerBeat);
      events.push({ seconds: onSec, data: [0x90 | CH_USER, pitch, vel] },
        { seconds: offSec, data: [0x80 | CH_USER, pitch, 0] });
    }
    events.sort((a, b) => a.seconds - b.seconds || a.data[0] - b.data[0]);
    this.audition = events.length ? { events, next: 0 } : null;
    this.scheduleAudition(ctx);
    this.syncTimer();
  }

  private scheduleAudition(ctx: AudioContext) {
    const preview = this.audition, synth = this.synth;
    if (!preview || !synth || !this.keyboard.acquire(synth, ctx)) return;
    const now = ctx.currentTime;
    if (preview.origin === undefined) {
      preview.origin = now + 0.02;
      const cc = this.getActiveCcProfile();
      synth.programChange(CH_USER, (this.progression?.pianoProgram ?? 0) & 0x7f);
      synth.controllerChange(CH_USER, 7, cc.pianoCc7Volume);
      synth.controllerChange(CH_USER, 11, 127);
      synth.controllerChange(CH_USER, 64, 24);
      synth.controllerChange(CH_USER, 72, cc.pianoCc72Release);
      synth.controllerChange(CH_USER, 74, cc.pianoCc74Brightness);
      synth.controllerChange(CH_USER, 91, cc.pianoCc91Reverb);
      synth.controllerChange(CH_USER, 93, resolveCompChorusSend(this.progression?.config.groove ?? 'boombap'));
    }
    while (preview.next < preview.events.length) {
      const event = preview.events[preview.next];
      const time = preview.origin + event.seconds;
      if (time > now + LOOKAHEAD_SECONDS) return;
      this.dispatch(event.data, Math.max(time, now));
      ++preview.next;
    }
    this.audition = null;
  }

  private syncTimer() {
    if (this.isPlaying || this.audition) {
      this.timerId ??= window.setInterval(() => this.schedulerTick(), 15);
    } else if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  public setProgression(progression: ProgressionResult): void {
    if (this.progression === progression) return;
    this.keyboard.close(this.synth);
    this.audition = null;
    this.progression = progression;
    this.timeline = performanceTimeline(progression);
    if (this.isPlaying) {
      this.playback.close(this.synth);
      this.currentBeat %= Math.max(1, this.timeline.beats);
      this.readyAt = Infinity;
      this.schedulerTick();
    }
    this.syncTimer();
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
    this.ensureContext(true);
    void this.preloadGm128Bank();
    this.stop();

    this.setProgression(progression);
    this.onFrameCallback = onFrame ?? null;
    this.isPlaying = true;
    this.currentBeat = Math.max(0, startBeat) % Math.max(1, progression.totalBeats);
    this.readyAt = Infinity;
    this.schedulerTick();
    this.syncTimer();

    const loopVisual = () => {
      if (!this.isPlaying || !this.ctx || !this.progression) return;
      const t = this.timeline!;
      const beat = this.ctx.currentTime < this.readyAt ? this.currentBeat :
        t.beatAtSeconds((this.ctx.currentTime - this.loopStartCtxTime) % t.duration);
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
    const t = this.timeline;
    if (!this.ctx || !this.synth) return;
    const now = this.ctx.currentTime;
    if (this.audition) {
      this.scheduleAudition(this.ctx);
      this.syncTimer();
    }
    if (!this.isPlaying || !t || t.duration <= 0 || !this.playback.acquire(this.synth, this.ctx)) return;
    if (!Number.isFinite(this.readyAt)) this.beginAt(this.currentBeat);
    // A suspended tab may have missed many bars. Reconstruct its state without replaying old attacks.
    if (now > this.loopStartCtxTime + this.scheduledLoop * t.duration +
        (t.messages[this.nextMessage]?.seconds ?? t.duration) + 0.25) {
      this.playback.close(this.synth);
      if (!this.playback.acquire(this.synth, this.ctx)) return;
      this.beginAt(t.beatAtSeconds((now - this.loopStartCtxTime) % t.duration));
    }
    while (t.messages.length) {
      if (this.nextMessage === t.messages.length) {
        this.nextMessage = 0;
        ++this.scheduledLoop;
      }
      const event = t.messages[this.nextMessage];
      const when = this.loopStartCtxTime + this.scheduledLoop * t.duration + event.seconds;
      if (when > now + LOOKAHEAD_SECONDS) break;
      this.dispatch(event.data, Math.max(now, when));
      ++this.nextMessage;
    }
  }

  public stop(): void {
    this.isPlaying = false;
    this.audition = null;
    this.syncTimer();
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.playback.close(this.synth);
    this.keyboard.close(this.synth);
  }

  public getIsPlaying(): boolean {
    return this.isPlaying;
  }
}

export const pianoAudio = new ConcertPianoAudioEngine();
