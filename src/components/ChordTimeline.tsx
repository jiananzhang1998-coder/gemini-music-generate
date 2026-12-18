import { BORROW_LABEL } from '../engine/modalBorrowing';
import { DRUM_LABELS } from '../engine/sectionArrangement';
import { PAD_MOTION_LABEL } from '../engine/padEngine';
import React from 'react';
import { midiToNoteName, PAD_PROGRAM_CATALOG, TEMPLATE_META } from '../engine/harmonyEngine';
import { BorrowScope, ChordCategory, ChordEvent, ProgressionResult } from '../engine/types';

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

const STEP_BADGE: Record<
  1 | 2 | 3,
  { label: string; authoredColorLabel?: string; pillClass: string }
> = {
  1: {
    label: '① 原谱',
    authoredColorLabel: '① 原谱彩',
    pillClass: 'bg-[#F4F1EA] text-[#52525B] border border-[#E2DDD3]',
  },
  2: {
    label: '② 离调',
    pillClass: 'bg-[#FEF3C7] text-[#92400E] border border-[#F59E0B]/50',
  },
  3: {
    label: 'M3 连接',
    pillClass: 'bg-[#EEF2FF] text-[#3730A3] border border-[#818CF8]/60',
  },
};

const PC_LABELS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

function stepLabelForChord(chord: ChordEvent): { text: string; pillClass: string } {
  const step = chord.harmonyStep ?? 1;
  const spec = STEP_BADGE[step];
  if (step === 1 && chord.category !== 'diatonic') {
    return { text: spec.authoredColorLabel ?? spec.label, pillClass: spec.pillClass };
  }
  if (chord.step2Module === 'M1_tonicize') {
    const name = chord.category === 'diatonic' ? '终止' : '离调';
    return { text: 'M1 ' + name, pillClass: spec.pillClass };
  }
  if (step === 2 && chord.step2Module === 'M2_borrow') {
    return {
      text: BORROW_LABEL[chord.borrowScope ?? BorrowScope.Local],
      pillClass: chord.modalShiftSemitones
        ? 'bg-[#F3E8FF] text-[#6B21A8] border border-[#C084FC]/60'
        : 'bg-[#E0F2FE] text-[#075985] border border-[#38BDF8]/50',
    };
  }
  if (step === 2 && chord.step2Module === 'M3_passing') {
    return { text: 'M3 经过', pillClass: 'bg-[#FFEDD5] text-[#9A3412] border border-[#FB923C]/50' };
  }
  return { text: spec.label, pillClass: spec.pillClass };
}

export function formatContractSticker(chord: ChordEvent): string {
  const parts: string[] = [];
  if ((chord.modalShiftSemitones ?? 0) > 0) {
    const domLabel =
      chord.modalDomainLabel ||
      `${PC_LABELS[(((chord.tonalDomainPc ?? 0) % 12) + 12) % 12]} (+${chord.modalShiftSemitones})`;
    if (chord.step2Module !== 'M2_borrow' && chord.borrowScope) parts.push(BORROW_LABEL[chord.borrowScope]);
    parts.push(`调域 → ${domLabel}`);
  }
  if (chord.tsdFunction) parts.push(`功能 ${chord.tsdFunction}`);
  if (chord.localTonalCenterPc !== undefined) {
    const quality = chord.tonalContext?.departure?.nextTargetQuality;
    const mode = quality === 'neutral' ? '无三度，调式待定' : chord.appliedTargetMinor ? '小调' : '大调';
    const modeTag = chord.appliedLength
      ? `${mode} · 链长 ${chord.appliedLength}`
      : '局部中心';
    parts.push(`局部调 → ${PC_LABELS[((chord.localTonalCenterPc % 12) + 12) % 12]} (${modeTag})`);
  }
  if (chord.borrowedFrom) parts.push(`来源: ${chord.borrowedFrom}`);
  if (chord.mustResolve) parts.push('需解决');
  return parts.join(' · ');
}

function formatGridPosition(beat: number): string {
  const step = Math.round(beat * 4);
  const subdivision = ['', 'e', '&', 'a'][step % 4];
  return `第 ${Math.floor(step / 16) + 1} 小节 ${Math.floor(step % 16 / 4) + 1}${subdivision}`;
}

export const ChordTimeline: React.FC<ChordTimelineProps> = ({
  progression,
  activeChordId,
  selectedChordId,
  onSelectChord,
}) => {
  const trackPresence = React.useMemo(() => {
    const bassByChord = new Map<string, Set<number>>();
    const padByChord = new Map<string, { midis: Set<number>; tiedOnly: boolean; motion: string; passing?: number }>();
    for (const ch of progression.chords) {
      const cStart = ch.beatStart;
      const cEnd = ch.beatStart + ch.durationBeats;
      const bSet = new Set<number>();
      for (const b of progression.bassNotes) {
        if (b.chordId === ch.id || (b.startBeat < cEnd - 0.05 && b.startBeat + b.durationBeats > cStart + 0.05)) {
          bSet.add(b.midi);
        }
      }
      if (bSet.size > 0) bassByChord.set(ch.id, bSet);

      const pSet = new Set<number>();
      let hasOwnAttack = false;
      let motion = '';
      let passing: number | undefined;
      for (const p of progression.padNotes ?? []) {
        if (p.startBeat < cEnd - 0.05 && p.startBeat + p.durationBeats > cStart + 0.05) {
          if (p.isPassing) passing = p.midi;
          else pSet.add(p.midi);
          if (p.chordId === ch.id) hasOwnAttack = true;
          motion = PAD_MOTION_LABEL[p.motion];
        }
      }
      if (pSet.size > 0) {
        padByChord.set(ch.id, { midis: pSet, tiedOnly: !hasOwnAttack, motion, passing });
      }
    }
    return { bassByChord, padByChord };
  }, [progression.chords, progression.bassNotes, progression.padNotes]);
  const chordsWithBass = trackPresence.bassByChord;
  const chordsWithPad = trackPresence.padByChord;
  const formatMidis = (set?: Set<number>) =>
    set && set.size > 0 ? [...set].sort((a, b) => a - b).map(midiToNoteName).join(' ') : '休止';
  const padProgramShort =
    progression.padProgram === 42
      ? 'CELLO'
      : `PAD`;
  const formatPad = (id: string) => {
    const info = chordsWithPad.get(id);
    if (!info) return '休止';
    const passing = info.passing === undefined ? '' : ` → ${midiToNoteName(info.passing)}（经过音）`;
    return `${info.motion} ${formatMidis(info.midis)}${passing}${info.tiedOnly ? '（共同音延留）' : ''}`;
  };
  const pitches = React.useMemo(() => {
    const groups = new Map<string, { LH: Set<number>; RH: Set<number>; passing: Set<number> }>();
    for (const n of progression.notes) {
      const group = groups.get(n.chordId) ?? { LH: new Set<number>(), RH: new Set<number>(), passing: new Set<number>() };
      group[n.articulation === 'passing' ? 'passing' : n.hand].add(n.midi);
      groups.set(n.chordId, group);
    }
    return groups;
  }, [progression.notes]);
  const played = (ch: ChordEvent, hand: 'LH' | 'RH' | 'passing') =>
    [...(pitches.get(ch.id)?.[hand] ?? [])].sort((a, b) => a - b).map(midiToNoteName).join(' ') || '休止';
  // Group chords by cycleIndex
  const cycles = new Map<number, { label: string; chords: ChordEvent[] }>();
  for (const chord of progression.chords) {
    const group = progression.songPalette ? chord.cycleIndex : Math.floor((chord.bar-1)/4);
    const existing = cycles.get(group);
    if (existing) {
      existing.chords.push(chord);
    } else {
      cycles.set(group, { label: chord.cycleLabel, chords: [chord] });
    }
  }

  const inspectedChord =
    progression.chords.find((c) => c.id === (activeChordId ?? selectedChordId)) ??
    progression.chords[0];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#52525B]">
          <span className="font-medium text-[#18181B] whitespace-nowrap">和声行进图谱（点击任意和弦卡片即时试听）</span>
          <span aria-hidden="true" className="hidden sm:inline">·</span>
          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-[#F4F1EA] text-[#52525B] border border-[#E2DDD3] whitespace-nowrap">
            ① 原谱 {progression.stats.step1BaseCount ?? progression.stats.totalChords}
          </span>
          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-[#FEF3C7] text-[#92400E] border border-[#F59E0B]/50 whitespace-nowrap">
            ② M2 借用 {progression.stats.step2BorrowCount ?? 0} · M1 离调 {progression.stats.step2TonicizeCount ?? 0} · M3 经过 {progression.stats.step2PassingCount ?? 0}
          </span>
          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-[#EEF2FF] text-[#3730A3] border border-[#818CF8]/60 whitespace-nowrap">
            ③ 换段连接器 {progression.stats.step3ConnectorCount ?? 0}
          </span>
          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#CCFBF1] text-[#0F766E] border border-[#5EEAD4]/80 whitespace-nowrap">
            BASS {chordsWithBass.size}/{progression.chords.length}
          </span>
          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#EDE9FE] text-[#5B21B6] border border-[#C4B5FD]/80 whitespace-nowrap">
            {padProgramShort} {chordsWithPad.size}/{progression.chords.length}
          </span>
        </div>

        <div className="flex items-center gap-3 text-xs font-mono-tabular text-[#52525B]">
          <span>{progression.totalBars} 小节</span>
          <span aria-hidden="true">/</span>
          <span>○ 顺阶 · ◆ 副属 {progression.stats.secondaryDominantCount} · ▲ 借用 {progression.stats.modalInterchangeCount}</span>
          <span aria-hidden="true">/</span>
          <span>均声部移动 {progression.stats.averageVoiceLeadMovement} 半音</span>
        </div>
      </div>

      <div className="space-y-4">
        {Array.from(cycles.entries()).map(([cycleIdx, group]) => {
          const secMeta = progression.songPalette?.sections.find((s) => s.cycleIndex === cycleIdx);
          const {config} = progression;
          const drums = secMeta && (config.drumsEnabled ? [...new Set(secMeta.directives.map(d =>
            d.drum === 'fill_in' && !config.drumFillEnabled ? '留白' : DRUM_LABELS[d.drum]))].join(' → ') : '鼓休止');
          const textures = secMeta && [...new Set(group.chords.flatMap(ch =>
            ch.directive?.hold ? ['落锤长音'] : ch.afePatterns ?? ['C17']))].join(' / ');
          const next = progression.songPalette?.sections[cycleIdx+1];
          return (
          <div key={cycleIdx} className="space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs text-[#52525B]">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-medium text-[#27272A] truncate">{group.label}</span>
                {secMeta && (() => {
                  const e0 = Math.round(secMeta.directives[0].energy * 100);
                  const e1 = Math.round(secMeta.directives[secMeta.directives.length - 1].energy * 100);
                  const energyLabel = Math.abs(e1 - e0) >= 4 ? `能量 ${e0}%→${e1}%` : `能量 ${e0}%`;
                  return (
                    <span className="text-[10px] font-mono-tabular px-1.5 py-0.5 rounded bg-[#EFECE5] text-[#78350F] truncate">
                      {TEMPLATE_META[secMeta.template].title} · {energyLabel}
                    </span>
                  );
                })()}
                {secMeta && (secMeta.modalShiftSemitones ?? 0) > 0 && (
                  <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-[#F3E8FF] text-[#6B21A8] border border-[#C084FC]/60 shrink-0">
                    {BORROW_LABEL[secMeta.borrowScope ?? BorrowScope.Section]} · {secMeta.modalDomainLabel ?? `+${secMeta.modalShiftSemitones}`}
                    {secMeta.modalPhraseStart ? ' · 后四小节' : secMeta.modalSustainFromPrev ? ' · 延续上段' : ''}
                  </span>
                )}
                {(() => {
                  const secBassCount = group.chords.filter((c) => chordsWithBass.has(c.id)).length;
                  const secPadCount = group.chords.filter((c) => chordsWithPad.has(c.id)).length;
                  return (
                    <span className="inline-flex items-center gap-1 shrink-0" data-testid={`section-tracks-${cycleIdx}`}>
                      <span
                        className={`text-[9px] font-mono-tabular font-semibold px-1.5 py-0.5 rounded border ${
                          secBassCount > 0
                            ? 'bg-[#CCFBF1]/80 text-[#0F766E] border-[#5EEAD4]/80'
                            : 'bg-[#F4F1EA] text-[#A1A1AA] border-[#E4E0D7]'
                        }`}
                      >
                        {secBassCount > 0
                          ? secBassCount === group.chords.length
                            ? 'BASS'
                            : `BASS ${secBassCount}/${group.chords.length}`
                          : '无BASS'}
                      </span>
                      <span
                        className={`text-[9px] font-mono-tabular font-semibold px-1.5 py-0.5 rounded border ${
                          secPadCount > 0
                            ? 'bg-[#EDE9FE] text-[#5B21B6] border-[#C4B5FD]'
                            : 'bg-[#F4F1EA] text-[#A1A1AA] border-[#E4E0D7]'
                        }`}
                      >
                        {secPadCount > 0
                          ? secPadCount === group.chords.length
                            ? padProgramShort
                            : `${padProgramShort} ${secPadCount}/${group.chords.length}`
                          : `无${padProgramShort}`}
                      </span>
                    </span>
                  );
                })()}
              </div>
              <span className="font-mono-tabular shrink-0">
                {group.chords.reduce((s, c) => s + (c.timing?.scoreDuration ?? c.durationBeats), 0) / 4} 小节
              </span>
            </div>

            {secMeta && <p className="text-[11px] text-[#52525B]">
              {drums} · {textures}{secMeta.bridge && next ? ` · ${secMeta.bridge} → ${next.label}` : ''}
            </p>}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {group.chords.map((chord) => {
                const isLive = activeChordId === chord.id;
                const isSelected = selectedChordId === chord.id;
                const meta = CATEGORY_MARKER[chord.category];
                const stepBadge = stepLabelForChord(chord);

                return (
                  <button
                    key={chord.id}
                    type="button"
                    onClick={() => onSelectChord(chord)}
                    aria-label={`试听和弦 ${chord.symbol}，功能 ${chord.roman}，${stepBadge.text}`}
                    data-chord-active={isLive ? 'true' : 'false'}
                    data-harmony-step={chord.harmonyStep ?? 1}
                    className={`group text-left p-3 rounded-lg border transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18181B] ${
                      isLive
                        ? `${meta.bgClass} ${meta.borderActive} shadow-sm`
                        : isSelected
                        ? `${meta.bgClass} border-[#52525B]`
                        : `${meta.bgClass} border-[#DDD7CD] hover:border-[#A19A8E]`
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-display text-lg font-semibold text-[#18181B] tracking-tight truncate">
                        {chord.symbol}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-semibold leading-none ${stepBadge.pillClass}`}>
                          {stepBadge.text}
                        </span>
                        <span className="font-mono-tabular text-[11px] text-[#71717A]" title="谱面时值">
                          {chord.timing?.scoreDuration ?? chord.durationBeats}拍
                        </span>
                      </div>
                    </div>

                    {chord.timing && chord.timing.compGridStart !== chord.timing.scoreStart && (
                      <div className="mt-1 text-[11px] text-[#92400E]">
                        {formatGridPosition(chord.timing.gridStart)} 换
                        {chord.timing.compGridStart > chord.timing.gridStart
                          ? ` · 钢琴 ${formatGridPosition(chord.timing.compGridStart)} 进`
                          : chordsWithBass.has(chord.id) &&
                            (chord.timing.bassGridStart > chord.timing.gridStart ? ' · 贝斯下拍进' : ' · 贝斯同进')}
                      </div>
                    )}

                    <div className={`mt-1 flex items-center gap-1.5 text-xs ${meta.textClass}`}>
                      <span aria-hidden="true">{meta.symbol}</span>
                      <span className="font-mono-tabular font-medium">{chord.roman}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{chord.functionLabel}</span>
                    </div>

                    <div className="mt-2 pt-2 border-t border-[#ECE7DE] flex items-center justify-between text-[11px] font-mono-tabular text-[#71717A]">
                      <span>左手 {played(chord, 'LH')}</span>
                      <span className="truncate max-w-[110px]">
                        右手 {played(chord, 'RH')}
                      </span>
                    </div>
                    {(() => {
                      const bSet = chordsWithBass.get(chord.id);
                      const pInfo = chordsWithPad.get(chord.id);
                      return (
                        <div className="mt-1.5 flex flex-wrap items-center gap-1 text-[10px] font-mono-tabular">
                          {bSet ? (
                            <span
                              data-testid={`chord-bass-badge-${chord.id}`}
                              title={`Ch3 Bass: ${formatMidis(bSet)}`}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#CCFBF1]/85 text-[#0F766E] border border-[#5EEAD4]/80 font-semibold max-w-full truncate"
                            >
                              <span>BASS</span>
                              <span className="font-normal truncate">{formatMidis(bSet)}</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#F4F1EA] text-[#A1A1AA] border border-[#E7E2D8]">
                              无BASS
                            </span>
                          )}
                          {pInfo ? (
                            <span
                              data-testid={`chord-pad-badge-${chord.id}`}
                              title={`Ch4 ${PAD_PROGRAM_CATALOG[progression.padProgram]?.name ?? 'PAD'} · ${formatPad(chord.id)}`}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#EDE9FE] text-[#5B21B6] border border-[#C4B5FD] font-semibold max-w-full truncate"
                            >
                              <span>{padProgramShort}{pInfo.tiedOnly ? '⌒' : ''}</span>
                              <span className="font-normal truncate">
                                {formatMidis(pInfo.midis)}{pInfo.passing !== undefined && ` → ${midiToNoteName(pInfo.passing)}`}
                              </span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#F4F1EA] text-[#A1A1AA] border border-[#E7E2D8]">
                              无{padProgramShort}
                            </span>
                          )}
                        </div>
                      );
                    })()}
                    {!!pitches.get(chord.id)?.passing.size && (
                      <div className="mt-0.5 text-left text-[11px] text-[#71717A]">经过音 {played(chord, 'passing')}</div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
          );
        })}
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
              本和弦实奏 · 左手 {played(inspectedChord, 'LH')}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              右手 {played(inspectedChord, 'RH')}
            </span>
            <span aria-hidden="true">·</span>
            <span className={chordsWithBass.has(inspectedChord.id) ? 'text-[#0F766E] font-medium' : 'text-[#71717A]'}>
              贝斯 {formatMidis(chordsWithBass.get(inspectedChord.id))}
            </span>
            <span aria-hidden="true">·</span>
            <span className={chordsWithPad.has(inspectedChord.id) ? 'text-[#5B21B6] font-medium' : 'text-[#71717A]'}>
              {padProgramShort} {formatPad(inspectedChord.id)}
            </span>
            {!!pitches.get(inspectedChord.id)?.passing.size && <span>经过音 {played(inspectedChord, 'passing')}</span>}
          </div>
          {inspectedChord && (() => {
            const sb = stepLabelForChord(inspectedChord);
            const sticker = formatContractSticker(inspectedChord);
            return (
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${sb.pillClass}`}>
                  {sb.text}
                </span>
                {sticker && (
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-mono-tabular bg-white/80 text-[#3F3F46] border border-[#DDD7CD]">
                    {sticker}
                  </span>
                )}
                {inspectedChord.mutationReason && (
                  <span className="text-[#B45309] font-medium">
                    {inspectedChord.mutationReason}
                  </span>
                )}
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
};
