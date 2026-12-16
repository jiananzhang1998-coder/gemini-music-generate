import React, { useEffect, useRef } from 'react';
import { midiToNoteName, PAD_PROGRAM_CATALOG } from '../engine/harmonyEngine';
import { DrumPiece, ProgressionResult } from '../engine/types';

interface PianoStageCanvasProps {
  progression: ProgressionResult;
  playheadBeat: number;
  isPlaying: boolean;
  activeMidis: Set<number>;
  activeDrums: Set<DrumPiece>;
  onSeek: (beat: number) => void;
  onAuditionKey: (midi: number) => void;
}

// Centered around C3-C4 with full E1-C6 view covering Groove Bass and Piano LH/RH
const MIN_MIDI = 28; // E1
const MAX_MIDI = 84; // C6

function isBlackKey(midi: number): boolean {
  const pc = midi % 12;
  return pc === 1 || pc === 3 || pc === 6 || pc === 8 || pc === 10;
}

export const PianoStageCanvas: React.FC<PianoStageCanvasProps> = ({
  progression,
  playheadBeat,
  isPlaying,
  activeMidis,
  activeDrums,
  onSeek, onAuditionKey,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const hitTest = useRef<(x: number, y: number) => void>(() => {});

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(320, Math.floor(rect.width));
    const height = Math.max(220, Math.floor(rect.height));

    if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
      canvas.width = width * dpr;
      canvas.height = height * dpr;
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    ctx.fillStyle = '#FBF9F5';
    ctx.fillRect(0, 0, width, height);

    const keyboardHeight = 68;
    const rollHeight = height - keyboardHeight;

    const whiteMidis: number[] = [];
    for (let m = MIN_MIDI; m <= MAX_MIDI; m++) {
      if (!isBlackKey(m)) whiteMidis.push(m);
    }
    const whiteKeyW = width / whiteMidis.length;

    const getKeyX = (midi: number): { x: number; w: number; black: boolean } => {
      const clamped = Math.max(MIN_MIDI, Math.min(MAX_MIDI, midi));
      if (!isBlackKey(clamped)) {
        const idx = whiteMidis.indexOf(clamped);
        return { x: idx * whiteKeyW, w: whiteKeyW, black: false };
      }
      const prevWhiteIdx = whiteMidis.indexOf(clamped - 1);
      const bw = whiteKeyW * 0.62;
      return {
        x: (prevWhiteIdx + 1) * whiteKeyW - bw / 2,
        w: bw,
        black: true,
      };
    };

    // Subtle C3-C4 center register shading band
    const c3X = getKeyX(48).x;
    const c5X = getKeyX(72).x;
    ctx.fillStyle = 'rgba(180, 83, 9, 0.035)';
    ctx.fillRect(c3X, 0, Math.max(0, c5X - c3X), rollHeight);

    // Draw octave guidelines
    ctx.strokeStyle = 'rgba(24, 24, 27, 0.06)';
    ctx.lineWidth = 1;
    for (let m = MIN_MIDI; m <= MAX_MIDI; m++) {
      if (m % 12 === 0) {
        const { x } = getKeyX(m);
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, rollHeight);
        ctx.stroke();

        ctx.fillStyle = m === 48 || m === 60 ? 'rgba(180, 83, 9, 0.78)' : 'rgba(24, 24, 27, 0.35)';
        ctx.font = '10px "IBM Plex Mono", monospace';
        ctx.fillText(midiToNoteName(m), x + 4, 14);
      }
    }

    const lookaheadBeats = 8;
    const pxPerBeat = rollHeight / lookaheadBeats;
    const currentBeat = playheadBeat % progression.totalBeats;
    hitTest.current = (x, y) => {
      if (y < rollHeight) {
        onSeek(currentBeat + (rollHeight - y) / pxPerBeat);
        return;
      }
      if (y < rollHeight + keyboardHeight * 0.62) {
        for (let m = MIN_MIDI; m <= MAX_MIDI; m++) {
          if (!isBlackKey(m)) continue;
          const key = getKeyX(m);
          if (x >= key.x && x < key.x + key.w) return onAuditionKey(m);
        }
      }
      onAuditionKey(whiteMidis[Math.min(whiteMidis.length - 1, Math.floor(x / whiteKeyW))]);
    };

    // Draw drum alignment beat lines & highlight Kick / Snare / Fill horizontal ticks
    const firstBeatLine = Math.floor(currentBeat);
    for (let b = firstBeatLine; b <= currentBeat + lookaheadBeats + 1; b++) {
      const y = rollHeight - (b - currentBeat) * pxPerBeat;
      if (y >= 0 && y <= rollHeight) {
        ctx.strokeStyle = b % 4 === 0 ? 'rgba(24, 24, 27, 0.14)' : 'rgba(24, 24, 27, 0.04)';
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }
    }

    const totalBeats = progression.totalBeats;
    // Subtle drum anchor ticks along the left gutter so user sees piano aligned to Kick/Snare/Fill
    if (progression.drums.length > 0) {
      for (const d of progression.drums) {
        if (
          d.piece === 'closed_hat' ||
          d.piece === 'pedal_hat' ||
          d.piece === 'ride' ||
          d.piece === 'ride_bell' ||
          d.piece === 'shaker'
        ) {
          continue;
        }
        const offsets = isPlaying ? [0, totalBeats] : [0];
        for (const off of offsets) {
          const b = d.startBeat + off;
          if (b < currentBeat - 0.2 || b > currentBeat + lookaheadBeats) continue;
          const y = rollHeight - (b - currentBeat) * pxPerBeat;
          if (y < 0 || y > rollHeight) continue;

          ctx.strokeStyle = d.isFill
            ? 'rgba(180, 83, 9, 0.42)'
            : d.piece === 'kick'
            ? 'rgba(30, 41, 59, 0.25)'
            : 'rgba(113, 113, 122, 0.16)';
          ctx.lineWidth = d.isFill ? 1.5 : 1;
          ctx.setLineDash(d.isFill ? [4, 3] : [2, 4]);
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(width, y);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
    }

    // 0. Ch4 PAD / Strings / Cello backdrop ribbons (violet soft fill behind Bass & Comp)
    for (const pad of progression.padNotes ?? []) {
      const offsets = isPlaying ? [0, totalBeats] : [0];
      for (const off of offsets) {
        const startB = pad.startBeat + off;
        const endB = startB + pad.durationBeats;
        if (endB < currentBeat - 0.5 || startB > currentBeat + lookaheadBeats) continue;

        const yBottom = rollHeight - (startB - currentBeat) * pxPerBeat;
        const yTop = rollHeight - (endB - currentBeat) * pxPerBeat;
        const clampedTop = Math.max(0, yTop);
        const clampedBottom = Math.min(rollHeight, yBottom);
        const noteH = Math.max(4, clampedBottom - clampedTop);

        const { x, w } = getKeyX(pad.midi);
        const padX = Math.max(0.5, w * 0.04);
        const rx = x + padX;
        const rw = Math.max(4, w - padX * 2);
        const radius = Math.min(4, rw / 2, noteH / 2);

        ctx.fillStyle =
          pad.mode === 'cello_counter'
            ? 'rgba(124, 58, 237, 0.44)'
            : 'rgba(124, 58, 237, 0.30)';
        ctx.strokeStyle = 'rgba(109, 40, 217, 0.78)';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.roundRect(rx, clampedTop, rw, noteH, radius);
        ctx.fill();
        ctx.stroke();
      }
    }

    // 1. GrooveContract-Locked Independent Bass bars (teal sub-register)
    for (const bass of progression.bassNotes) {
      const offsets = isPlaying ? [0, totalBeats] : [0];
      for (const off of offsets) {
        const startB = bass.startBeat + off;
        const endB = startB + bass.durationBeats;
        if (endB < currentBeat - 0.5 || startB > currentBeat + lookaheadBeats) continue;

        const yBottom = rollHeight - (startB - currentBeat) * pxPerBeat;
        const yTop = rollHeight - (endB - currentBeat) * pxPerBeat;
        const clampedTop = Math.max(0, yTop);
        const clampedBottom = Math.min(rollHeight, yBottom);
        const noteH = Math.max(4, clampedBottom - clampedTop);

        const { x, w } = getKeyX(bass.midi);
        const padX = Math.max(1, w * 0.1);
        const rx = x + padX;
        const rw = Math.max(3, w - padX * 2);
        const radius = Math.min(3, rw / 2, noteH / 2);

        ctx.fillStyle =
          bass.role === 'pickup_4a'
            ? 'rgba(13, 148, 136, 0.96)'
            : 'rgba(15, 118, 110, 0.88)';
        ctx.beginPath();
        ctx.roundRect(rx, clampedTop, rw, noteH, radius);
        ctx.fill();
      }
    }

    // 2. Piano Comp LH + RH notes
    for (const note of progression.notes) {
      const offsets = isPlaying ? [0, totalBeats] : [0];
      for (const off of offsets) {
        const startB = note.startBeat + off;
        const endB = startB + note.durationBeats;
        if (endB < currentBeat - 0.5 || startB > currentBeat + lookaheadBeats) continue;

        const yBottom = rollHeight - (startB - currentBeat) * pxPerBeat;
        const yTop = rollHeight - (endB - currentBeat) * pxPerBeat;
        const clampedTop = Math.max(0, yTop);
        const clampedBottom = Math.min(rollHeight, yBottom);
        const noteH = Math.max(4, clampedBottom - clampedTop);

        const { x, w } = getKeyX(note.midi);
        const padX = Math.max(1, w * 0.12);

        ctx.fillStyle =
          note.hand === 'LH'
            ? 'rgba(30, 41, 59, 0.85)'
            : 'rgba(180, 83, 9, 0.85)';

        const rx = x + padX;
        const rw = Math.max(3, w - padX * 2);
        const radius = Math.min(3, rw / 2, noteH / 2);

        ctx.beginPath();
        ctx.roundRect(rx, clampedTop, rw, noteH, radius);
        ctx.fill();
      }
    }

    const displayedMidis = new Set<number>(activeMidis);
    const lhSet = new Set<number>();
    const rhSet = new Set<number>();
    const bassSet = new Set<number>();
    const padSet = new Set<number>();
    if (isPlaying) {
      for (const n of progression.notes) {
        if (
          currentBeat >= n.startBeat &&
          currentBeat <= n.startBeat + Math.min(n.durationBeats, 1.4)
        ) {
          if (n.hand === 'LH') lhSet.add(n.midi);
          else rhSet.add(n.midi);
        }
      }
      for (const b of progression.bassNotes) {
        if (currentBeat >= b.startBeat && currentBeat < b.startBeat + b.durationBeats) {
          bassSet.add(b.midi);
        }
      }
      for (const p of progression.padNotes ?? []) {
        if (currentBeat >= p.startBeat && currentBeat < p.startBeat + p.durationBeats) {
          padSet.add(p.midi);
        }
      }
    }

    ctx.strokeStyle = '#D6CFC2';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, rollHeight);
    ctx.lineTo(width, rollHeight);
    ctx.stroke();

    for (const m of whiteMidis) {
      const { x, w } = getKeyX(m);
      const compActive = displayedMidis.has(m);
      const bassActive = bassSet.has(m);
      const padActive = padSet.has(m);
      if (compActive) {
        ctx.fillStyle = lhSet.has(m) && !rhSet.has(m) ? '#CBD5E1' : '#FEF3C7';
      } else if (bassActive) {
        ctx.fillStyle = '#CCFBF1';
      } else if (padActive) {
        ctx.fillStyle = '#EDE9FE';
      } else {
        ctx.fillStyle = '#FFFFFF';
      }
      ctx.fillRect(x, rollHeight, w, keyboardHeight);

      ctx.strokeStyle = '#DDD7CD';
      ctx.strokeRect(x, rollHeight, w, keyboardHeight);

      if (compActive) {
        ctx.fillStyle = lhSet.has(m) && !rhSet.has(m) ? '#1E293B' : '#B45309';
        ctx.beginPath();
        ctx.arc(x + w / 2, rollHeight + keyboardHeight - 10, 3, 0, Math.PI * 2);
        ctx.fill();
        if (padActive) {
          ctx.strokeStyle = '#7C3AED';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(x + w / 2, rollHeight + keyboardHeight - 10, 5.2, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (bassActive) {
        ctx.fillStyle = '#0F766E';
        ctx.beginPath();
        ctx.arc(x + w / 2, rollHeight + keyboardHeight - 10, 3, 0, Math.PI * 2);
        ctx.fill();
      } else if (padActive) {
        ctx.fillStyle = '#7C3AED';
        ctx.beginPath();
        ctx.arc(x + w / 2, rollHeight + keyboardHeight - 10, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    for (let m = MIN_MIDI; m <= MAX_MIDI; m++) {
      if (!isBlackKey(m)) continue;
      const { x, w } = getKeyX(m);
      const bh = keyboardHeight * 0.62;
      const compActive = displayedMidis.has(m);
      const bassActive = bassSet.has(m);
      const padActive = padSet.has(m);

      if (compActive) {
        ctx.fillStyle = lhSet.has(m) && !rhSet.has(m) ? '#334155' : '#B45309';
      } else if (bassActive) {
        ctx.fillStyle = '#0F766E';
      } else if (padActive) {
        ctx.fillStyle = '#7C3AED';
      } else {
        ctx.fillStyle = '#18181B';
      }
      ctx.beginPath();
      ctx.roundRect(x, rollHeight, w, bh, [0, 0, 2, 2]);
      ctx.fill();
    }

    ctx.restore();
  }, [progression, playheadBeat, isPlaying, activeMidis, onSeek, onAuditionKey]);

  const currentBeat = playheadBeat % progression.totalBeats;
  const activePedal = progression.pedals.find(
    (p) => currentBeat >= p.startBeat && currentBeat <= p.endBeat
  );
  const currentBar = Math.floor(currentBeat / 4) + 1;
  const inFillBar = progression.fillBars.includes(currentBar);
  const kickHot =
    activeDrums.has('kick') ||
    activeDrums.has('surdo_open') ||
    activeDrums.has('surdo_mute');
  const snareHot =
    activeDrums.has('snare') ||
    activeDrums.has('clap') ||
    activeDrums.has('ghost_snare') ||
    activeDrums.has('side_stick') ||
    activeDrums.has('brush_tap') ||
    activeDrums.has('brush_slap') ||
    activeDrums.has('brush_swirl');
  const tomFillHot =
    activeDrums.has('tom_hi') ||
    activeDrums.has('tom_mid') ||
    activeDrums.has('tom_low') ||
    activeDrums.has('reverse_cymbal');

  return (
    <div className="border border-[#DDD7CD] bg-[#FBF9F5] rounded-xl overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-4 py-2.5 border-b border-[#E7E2D8] bg-[#F3F0EA]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#52525B]">
          <span className="font-medium text-[#18181B] whitespace-nowrap">
            E1–C6 全频段多轨实时卷帘
          </span>
          <span aria-hidden="true" className="hidden sm:inline">·</span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="inline-block w-2.5 h-2.5 rounded-xs bg-[#0F766E]" />
            独立 Bass
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="inline-block w-2.5 h-2.5 rounded-xs bg-[#1E293B]" />
            钢琴 LH
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="inline-block w-2.5 h-2.5 rounded-xs bg-[#B45309]" />
            钢琴 RH
          </span>
          <span
            className={`inline-flex items-center gap-1.5 whitespace-nowrap ${
              progression.activePadEnabled ? 'text-[#5B21B6] font-medium' : 'text-[#A1A1AA]'
            }`}
            data-testid="roll-legend-pad"
          >
            <span
              className={`inline-block w-2.5 h-2.5 rounded-xs border ${
                progression.activePadEnabled
                  ? 'bg-[#7C3AED]/35 border-[#6D28D9]'
                  : 'bg-[#E4E4E7] border-[#D4D4D8]'
              }`}
            />
            {progression.activePadEnabled
              ? `PAD · PC ${progression.padProgram} ${PAD_PROGRAM_CATALOG[progression.padProgram]?.enName ?? ''}`
              : 'PAD 静默'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono-tabular text-[#52525B]">
          {progression.drums.length > 0 && (
            <div className="flex items-center gap-1.5" data-testid="drum-skeleton-hud">
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold transition-colors ${
                  kickHot ? 'bg-[#18181B] text-white' : 'bg-[#E7E2D8] text-[#52525B]'
                }`}
              >
                BOOM
              </span>
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold transition-colors ${
                  snareHot ? 'bg-[#B45309] text-white' : 'bg-[#E7E2D8] text-[#52525B]'
                }`}
              >
                BAP
              </span>
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold transition-colors ${
                  tomFillHot || inFillBar
                    ? 'bg-[#0369A1] text-white'
                    : 'bg-[#E7E2D8] text-[#71717A]'
                }`}
              >
                {inFillBar ? `FILL B${currentBar}` : 'GROOVE'}
              </span>
            </div>
          )}
          <span aria-hidden="true">·</span>
          <span>
            踏板:{' '}
            <strong className={activePedal ? 'text-[#B45309]' : 'text-[#71717A]'}>
              {activePedal ? `CC64=${activePedal.depth}` : 'CC64=24'}
            </strong>
          </span>
        </div>
      </div>

      <div className="relative w-full h-[250px] sm:h-[280px]">
        <canvas
          ref={canvasRef}
          data-testid="piano-roll-canvas"
          aria-label="钢琴卷帘，点击音符区定位或点击琴键试听"
          title="点击卷帘定位，点击琴键试听"
          onPointerDown={e => {
            const r = e.currentTarget.getBoundingClientRect();
            hitTest.current((e.clientX - r.left) * Math.max(320, Math.floor(r.width)) / r.width,
              (e.clientY - r.top) * Math.max(220, Math.floor(r.height)) / r.height);
          }}
          className="w-full h-full block cursor-pointer"
        />
      </div>
    </div>
  );
};
