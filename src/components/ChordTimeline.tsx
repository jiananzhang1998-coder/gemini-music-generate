import React from 'react';
import { midiToNoteName } from '../engine/harmonyEngine';
import { ChordCategory, ChordEvent, ProgressionResult } from '../engine/types';

interface ChordTimelineProps {
  progression: ProgressionResult;
  activeChordId: string | null;
  selectedChordId: string | null;
  onSelectChord: (chord: ChordEvent) => void;
}

const CATEGORY_MARKER: Record<
  ChordCategory,
  { symbol: string; label: string; textClass: string; borderActive: string; bgClass: string }
> = {
  diatonic: {
    symbol: '○',
    label: '顺阶和声',
    textClass: 'text-[#52525B]',
    borderActive: 'border-[#18181B] ring-1 ring-[#18181B]',
    bgClass: 'bg-white',
  },
  secondary_dominant: {
    symbol: '◆',
    label: '副属离调',
    textClass: 'text-[#B45309]',
    borderActive: 'border-[#B45309] ring-1 ring-[#B45309]',
    bgClass: 'bg-[#FFFDF7]',
  },
  modal_interchange: {
    symbol: '▲',
    label: '同主音借用',
    textClass: 'text-[#0369A1]',
    borderActive: 'border-[#0369A1] ring-1 ring-[#0369A1]',
    bgClass: 'bg-[#F8FBFE]',
  },
  passing_chromatic: {
    symbol: '◇',
    label: '经过离调',
    textClass: 'text-[#7C2D12]',
    borderActive: 'border-[#9A3412] ring-1 ring-[#9A3412]',
    bgClass: 'bg-[#FFFBF7]',
  },
};

export const ChordTimeline: React.FC<ChordTimelineProps> = ({
  progression,
  activeChordId,
  selectedChordId,
  onSelectChord,
}) => {
  // Group chords by cycleIndex
  const cycles = new Map<number, { label: string; chords: ChordEvent[] }>();
  for (const chord of progression.chords) {
    const existing = cycles.get(chord.cycleIndex);
    if (existing) {
      existing.chords.push(chord);
    } else {
      cycles.set(chord.cycleIndex, { label: chord.cycleLabel, chords: [chord] });
    }
  }

  const inspectedChord =
    progression.chords.find((c) => c.id === (activeChordId ?? selectedChordId)) ??
    progression.chords[0];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#52525B]">
          <span className="font-medium text-[#18181B] whitespace-nowrap">和声行进图谱（点击任意和弦卡片即时试听）</span>
          <span aria-hidden="true" className="hidden sm:inline">·</span>
          <span className="whitespace-nowrap">○ 顺阶</span>
          <span className="text-[#B45309] whitespace-nowrap">◆ 副属离调</span>
          <span className="text-[#0369A1] whitespace-nowrap">▲ 同主音借用</span>
          <span className="text-[#7C2D12] whitespace-nowrap">◇ 经过离调</span>
        </div>

        <div className="flex items-center gap-3 text-xs font-mono-tabular text-[#52525B]">
          <span>{progression.totalBars} 小节</span>
          <span aria-hidden="true">/</span>
          <span>副属 {progression.stats.secondaryDominantCount}</span>
          <span aria-hidden="true">/</span>
          <span>借用 {progression.stats.modalInterchangeCount}</span>
          <span aria-hidden="true">/</span>
          <span>均声部移动 {progression.stats.averageVoiceLeadMovement} 半音</span>
        </div>
      </div>

      <div className="space-y-4">
        {Array.from(cycles.entries()).map(([cycleIdx, group]) => (
          <div key={cycleIdx} className="space-y-2">
            <div className="flex items-center justify-between text-xs text-[#52525B]">
              <span className="font-medium text-[#27272A]">{group.label}</span>
              <span className="font-mono-tabular">
                {group.chords.reduce((s, c) => s + c.durationBeats, 0) / 4} 小节
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {group.chords.map((chord) => {
                const isLive = activeChordId === chord.id;
                const isSelected = selectedChordId === chord.id;
                const meta = CATEGORY_MARKER[chord.category];

                return (
                  <button
                    key={chord.id}
                    type="button"
                    onClick={() => onSelectChord(chord)}
                    aria-label={`试听和弦 ${chord.symbol}，功能 ${chord.roman}`}
                    data-chord-active={isLive ? 'true' : 'false'}
                    className={`group text-left p-3 rounded-lg border transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18181B] ${
                      isLive
                        ? `${meta.bgClass} ${meta.borderActive} shadow-sm`
                        : isSelected
                        ? `${meta.bgClass} border-[#52525B]`
                        : `${meta.bgClass} border-[#DDD7CD] hover:border-[#A19A8E]`
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-display text-lg font-semibold text-[#18181B] tracking-tight truncate">
                        {chord.symbol}
                      </span>
                      <span className="font-mono-tabular text-[11px] text-[#71717A] shrink-0">
                        {chord.durationBeats}拍
                      </span>
                    </div>

                    <div className={`mt-1 flex items-center gap-1.5 text-xs ${meta.textClass}`}>
                      <span aria-hidden="true">{meta.symbol}</span>
                      <span className="font-mono-tabular font-medium">{chord.roman}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{chord.functionLabel}</span>
                    </div>

                    <div className="mt-2 pt-2 border-t border-[#ECE7DE] flex items-center justify-between text-[11px] font-mono-tabular text-[#71717A]">
                      <span>左手 {chord.lhNotes.map(midiToNoteName).join(' ')}</span>
                      <span className="truncate max-w-[110px]">
                        右手 {chord.rhNotes.map(midiToNoteName).join(' ')}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {inspectedChord && (
        <div
          className="px-4 py-3 rounded-lg border border-[#DDD7CD] bg-[#EFECE5]/75 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
          data-testid="chord-inspector"
        >
          <div className="flex flex-wrap items-center gap-2 text-[#27272A]">
            <span className="font-semibold text-[#18181B]">{inspectedChord.symbol}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">{inspectedChord.roman}</span>
            <span aria-hidden="true">·</span>
            <span>
              双手协同宽十度（C3–C4 中心）：左手 {inspectedChord.lhNotes.map(midiToNoteName).join(' – ')}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              右手补齐：{inspectedChord.rhNotes.map(midiToNoteName).join(' – ')}
            </span>
          </div>
          {inspectedChord.mutationReason && (
            <div className="text-[#B45309] font-medium shrink-0">
              {inspectedChord.mutationReason}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
