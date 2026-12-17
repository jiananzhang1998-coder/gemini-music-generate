import { BORROW_LABEL } from '../engine/modalBorrowing';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Pause, Play, Sparkles, Volume2 } from 'lucide-react';
import {
  buildHarmonyLabProgression,
  HARMONY_LAB_EXAMPLES,
  HARMONY_LAB_TECHNIQUES,
  HarmonyLabExample,
  HarmonyLabTechniqueId,
  HarmonyLabTimbreId,
  KEY_OPTIONS,
} from '../engine/harmonyLabCatalog';
import { getChordPreviewNotes, midiToNoteName } from '../engine/harmonyEngine';
import { exportProgressionToMidiBytes } from '../engine/midiExport';
import { Gm128BankStatus, pianoAudio } from '../engine/pianoAudio';
import { BorrowScope, ChordEvent, DrumPiece } from '../engine/types';
import { PianoStageCanvas } from './PianoStageCanvas';

interface HarmonyLabPageProps {
  gm128Status: Gm128BankStatus;
  onBackToWorkbench: () => void;
}

export const HarmonyLabPage: React.FC<HarmonyLabPageProps> = ({
  gm128Status,
  onBackToWorkbench,
}) => {
  const [initialExample] = useState(() => {
    const id = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('example');
    return HARMONY_LAB_EXAMPLES.find(e => e.id === id) ?? HARMONY_LAB_EXAMPLES[0];
  });
  const [activeTechId, setActiveTechId] = useState<HarmonyLabTechniqueId>(initialExample.techniqueId);
  const [selectedExampleId, setSelectedExampleId] = useState<string>(initialExample.id);
  const [variant, setVariant] = useState<'plain' | 'colored'>('colored');
  const [keyRootPc, setKeyRootPc] = useState<number>(initialExample.defaultKeyPc);
  const [tempoBpm, setTempoBpm] = useState<number>(initialExample.defaultBpm);
  const [timbre, setTimbre] = useState<HarmonyLabTimbreId>(initialExample.defaultTimbre);
  const [bassEnabled, setBassEnabled] = useState<boolean>(true);

  const [isPlaying, setIsPlaying] = useState(false);
  const [playheadBeat, setPlayheadBeat] = useState(0);
  const [activeChordId, setActiveChordId] = useState<string | null>(null);
  const [selectedChordId, setSelectedChordId] = useState<string | null>(null);
  const [activeMidis, setActiveMidis] = useState<Set<number>>(() => new Set());
  const [activeDrums, setActiveDrums] = useState<Set<DrumPiece>>(() => new Set());

  const activeTech = useMemo(
    () => HARMONY_LAB_TECHNIQUES.find((t) => t.id === activeTechId) ?? HARMONY_LAB_TECHNIQUES[0],
    [activeTechId]
  );

  const techExamples = useMemo(
    () => HARMONY_LAB_EXAMPLES.filter((e) => e.techniqueId === activeTechId),
    [activeTechId]
  );

  const activeExample: HarmonyLabExample = useMemo(
    () => HARMONY_LAB_EXAMPLES.find((e) => e.id === selectedExampleId) ?? techExamples[0] ?? HARMONY_LAB_EXAMPLES[0],
    [selectedExampleId, techExamples]
  );

  const plainProg = useMemo(
    () =>
      buildHarmonyLabProgression({
        example: activeExample,
        variant: 'plain',
        keyRootPc,
        tempoBpm,
        timbre,
        bassEnabled,
      }),
    [activeExample, keyRootPc, tempoBpm, timbre, bassEnabled]
  );

  const coloredProg = useMemo(
    () =>
      buildHarmonyLabProgression({
        example: activeExample,
        variant: 'colored',
        keyRootPc,
        tempoBpm,
        timbre,
        bassEnabled,
      }),
    [activeExample, keyRootPc, tempoBpm, timbre, bassEnabled]
  );

  const progression = variant === 'colored' ? coloredProg : plainProg;
  const seamExample = activeTechId === 'm3_passing_and_step3' && !!activeExample.excerpt;
  const plainLabel = seamExample ? 'A · 关闭 M3' : activeTechId === 'v3_overlay' ? 'A · 仅借用' : 'A · 原谱';
  const coloredLabel = seamExample ? 'B · 开启 M3' : activeTechId === 'm2_phrase' ? 'B · 乐句借用' : 'B · 完整和声';

  // Keep pianoAudio synced so both live A/B switching and single-chord previews use the active timbre
  useEffect(() => {
    pianoAudio.setProgression(progression);
  }, [progression]);

  // Stop audio cleanly on unmount
  useEffect(() => {
    return () => {
      pianoAudio.stop();
    };
  }, []);

  const handleFrame = useCallback(
    (beat: number, chordId: string | null, midis: Set<number>, drums: Set<DrumPiece>) => {
      setPlayheadBeat(beat);
      setActiveChordId(chordId);
      setActiveMidis(midis);
      setActiveDrums(drums);
    },
    []
  );

  const handleTogglePlay = useCallback(() => {
    if (isPlaying) {
      pianoAudio.stop();
      setIsPlaying(false);
      setActiveMidis(new Set());
      setActiveDrums(new Set());
      setActiveChordId(null);
      return;
    }
    if (gm128Status !== 'ready') return;
    setIsPlaying(true);
    pianoAudio.start(progression, 0, handleFrame);
  }, [isPlaying, gm128Status, progression, handleFrame]);

  const applyExample = useCallback((ex: HarmonyLabExample) => {
    setSelectedExampleId(ex.id);
    setKeyRootPc(ex.defaultKeyPc);
    setTempoBpm(ex.defaultBpm);
    setTimbre(ex.defaultTimbre);
    setVariant('colored');
    setSelectedChordId(null);
    setPlayheadBeat(0);
  }, []);

  const handleSelectTechnique = useCallback(
    (techId: HarmonyLabTechniqueId) => {
      setActiveTechId(techId);
      const firstEx = HARMONY_LAB_EXAMPLES.find((e) => e.techniqueId === techId);
      if (firstEx) {
        applyExample(firstEx);
      }
    },
    [applyExample]
  );

  const handleSeek = useCallback(
    (beat: number) => {
      const clamped = Math.max(0, Math.min(progression.totalBeats - 0.05, beat));
      setPlayheadBeat(clamped);
      if (isPlaying) {
        pianoAudio.start(progression, clamped, handleFrame);
      }
    },
    [isPlaying, progression, handleFrame]
  );

  const handleAuditionKey = useCallback(
    (midi: number) => {
      if (gm128Status !== 'ready') return;
      pianoAudio.auditionNotes(
        [{ id: `key-${midi}`, chordId: 'preview', midi, hand: 'RH', startBeat: 0, durationBeats: 0.9, velocity: 82 }],
        tempoBpm
      );
    },
    [gm128Status, tempoBpm]
  );

  const handleSelectChord = useCallback(
    (chord: ChordEvent) => {
      setSelectedChordId(chord.id);
      if (gm128Status !== 'ready') return;
      pianoAudio.auditionNotes(getChordPreviewNotes(chord), tempoBpm);
    },
    [gm128Status, tempoBpm]
  );

  const handleExportMidi = useCallback(() => {
    const bytes = exportProgressionToMidiBytes(progression, 1);
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const blob = new Blob([copy], { type: 'audio/midi' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `harmony-lab-${activeExample.id}-${variant}-${tempoBpm}bpm.mid`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, [progression, activeExample.id, variant, tempoBpm]);

  const inspectedChord = useMemo(() => {
    const targetId = activeChordId ?? selectedChordId;
    return progression.chords.find((c) => c.id === targetId) ?? progression.chords[0];
  }, [progression.chords, activeChordId, selectedChordId]);

  const activeKeyLabel = useMemo(() => {
    const k = KEY_OPTIONS.find((item) => item.pc === keyRootPc);
    if (!k) return 'C';
    return activeExample.isMinorKey ? `${k.name} 小调` : `${k.name} 大调`;
  }, [keyRootPc, activeExample.isMinorKey]);

  return (
    <main
      className="flex-1 max-w-[1400px] w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6"
      data-testid="harmony-lab-page"
    >
      {/* Header Strip */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#DDD7CD] pb-5">
        <div className="space-y-1.5 max-w-3xl">
          <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#FEF3C7] border border-[#F59E0B]/40 text-[#92400E] text-[11px] font-semibold">
            <Sparkles className="w-3.5 h-3.5" />
            V3 · 和声试听室
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#18181B] tracking-tight">
            听借用、离调与低音连接
          </h1>
          <p className="text-sm text-[#52525B] leading-relaxed">
            M2 调式借用分为局部、乐句和段落三种范围。M1 为目标和弦加入引导，M3 最后安排经过和弦与段落衔接。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onBackToWorkbench}
            data-testid="lab-back-workbench"
            className="px-3 py-2 text-xs font-medium rounded-lg border border-[#DDD7CD] bg-white text-[#18181B] hover:bg-[#F3F0EA] transition-colors cursor-pointer"
          >
            ← 返回主编曲工坊
          </button>
          <button
            type="button"
            onClick={handleExportMidi}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#DDD7CD] bg-white text-[#18181B] hover:bg-[#F3F0EA] transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            导出当前示例 .mid
          </button>
        </div>
      </section>

      {/* Technique Tabs */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5" data-testid="lab-technique-tabs">
        {HARMONY_LAB_TECHNIQUES.map((tech) => {
          const isActive = tech.id === activeTechId;
          const count = HARMONY_LAB_EXAMPLES.filter((e) => e.techniqueId === tech.id).length;
          return (
            <button
              key={tech.id}
              type="button"
              data-testid={`lab-tab-${tech.id}`}
              onClick={() => handleSelectTechnique(tech.id)}
              className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                isActive
                  ? 'bg-[#18181B] text-[#F7F5F0] border-[#18181B] shadow-sm'
                  : 'bg-[#FAF8F4] text-[#18181B] border-[#E7E2D8] hover:border-[#B45309]/60 hover:bg-white'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[10px] font-mono-tabular mb-1">
                <span className={isActive ? 'text-[#FCD34D] font-semibold' : 'text-[#B45309] font-semibold'}>
                  {tech.indexLabel}
                </span>
                <span className={isActive ? 'text-[#A1A1AA]' : 'text-[#71717A]'}>{count} 组对比</span>
              </div>
              <div className="text-xs font-semibold leading-snug">{tech.shortTitle}</div>
              <p className={`text-[11px] mt-1 line-clamp-2 ${isActive ? 'text-[#D4D4D8]' : 'text-[#71717A]'}`}>
                {tech.tagline}
              </p>
            </button>
          );
        })}
      </section>

      {/* Active Technique Plain-Chinese Theory Banner + Example Picker */}
      <section className="rounded-xl bg-[#FAF8F4] border border-[#E7E2D8] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-4xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2 py-0.5 rounded bg-[#B45309] text-white text-[11px] font-semibold">
                {activeTech.indexLabel}
              </span>
              <h2 className="text-base sm:text-lg font-semibold text-[#18181B]">{activeTech.title}</h2>
            </div>
            <p className="text-xs sm:text-sm text-[#3F3F46] leading-relaxed">{activeTech.plainTheory}</p>
            <p className="text-xs text-[#71717A]">
              <span className="font-semibold text-[#52525B]">推荐适用风格：</span>
              {activeTech.recommendedStyles}
            </p>
          </div>
        </div>

        {/* Example Cards within this Technique */}
        <div
          className={`grid grid-cols-1 gap-2.5 ${
            techExamples.length >= 5
              ? 'sm:grid-cols-2 lg:grid-cols-5'
              : techExamples.length === 4
                ? 'sm:grid-cols-2 lg:grid-cols-4'
                : 'md:grid-cols-3'
          }`}
          data-testid="lab-example-list"
        >
          {techExamples.map((ex) => {
            const isSel = ex.id === activeExample.id;
            return (
              <button
                key={ex.id}
                type="button"
                data-testid={`lab-example-${ex.id}`}
                onClick={() => applyExample(ex)}
                className={`text-left p-3 rounded-lg border transition-all cursor-pointer ${
                  isSel
                    ? 'bg-white border-[#B45309] ring-1 ring-[#B45309]/40 shadow-xs'
                    : 'bg-[#F3F0EA]/70 border-[#E7E2D8] hover:bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-xs font-semibold ${isSel ? 'text-[#B45309]' : 'text-[#18181B]'}`}>
                    {ex.title}
                  </span>
                  <span className="text-[10px] font-mono-tabular text-[#71717A] shrink-0">
                    {ex.defaultBpm} BPM
                  </span>
                </div>
                <p className="text-[11px] text-[#52525B] mt-1 line-clamp-2">{ex.subtitle}</p>
                <div className="text-[10px] font-mono-tabular text-[#71717A] mt-1.5 truncate">
                  {ex.codeRef}
                </div>
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {ex.suitableStyles.map((st) => (
                    <span
                      key={st}
                      className="px-1.5 py-0.5 rounded text-[10px] bg-[#EFECE5] text-[#52525B]"
                    >
                      {st}
                    </span>
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Main Transport + Live A/B Switcher + Parameters */}
      <section className="rounded-xl bg-white border border-[#E7E2D8] p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Play & Instant Live A/B Switch */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleTogglePlay}
              disabled={!isPlaying && gm128Status !== 'ready'}
              data-testid="lab-play-btn"
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                isPlaying
                  ? 'bg-[#B45309] text-white hover:bg-[#92400E]'
                  : 'bg-[#18181B] text-[#F7F5F0] hover:bg-[#27272A]'
              }`}
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {isPlaying ? '暂停试听' : '循环试听当前对比'}
            </button>

            <div
              className="inline-flex rounded-lg border border-[#DDD7CD] bg-[#FAF8F4] p-0.5"
              data-testid="lab-ab-toggle"
            >
              <button
                type="button"
                data-testid="lab-variant-plain"
                onClick={() => setVariant('plain')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  variant === 'plain'
                    ? 'bg-[#18181B] text-[#F7F5F0]'
                    : 'text-[#52525B] hover:text-[#18181B]'
                }`}
              >
                {plainLabel}
              </button>
              <button
                type="button"
                data-testid="lab-variant-colored"
                onClick={() => setVariant('colored')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  variant === 'colored'
                    ? 'bg-[#B45309] text-white'
                    : 'text-[#52525B] hover:text-[#18181B]'
                }`}
              >
                {coloredLabel}
              </button>
            </div>
          </div>

          {/* Timbre / Bass / Key / BPM Controls */}
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <div className="inline-flex rounded-lg border border-[#DDD7CD] bg-[#FAF8F4] p-0.5">
              <button
                type="button"
                onClick={() => setTimbre('grand_piano')}
                className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer ${
                  timbre === 'grand_piano' ? 'bg-white text-[#18181B] shadow-2xs' : 'text-[#71717A]'
                }`}
              >
                原声大钢琴
              </button>
              <button
                type="button"
                onClick={() => setTimbre('rhodes_ep')}
                className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer ${
                  timbre === 'rhodes_ep' ? 'bg-white text-[#18181B] shadow-2xs' : 'text-[#71717A]'
                }`}
              >
                Rhodes 电钢
              </button>
            </div>

            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#DDD7CD] bg-[#FAF8F4] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={bassEnabled}
                onChange={(e) => setBassEnabled(e.target.checked)}
                className="w-3.5 h-3.5 accent-[#B45309]"
              />
              <span className="text-[11px] font-medium text-[#18181B]">附带低音贝斯</span>
            </label>

            <select
              aria-label="移调"
              data-testid="lab-key-select"
              value={keyRootPc}
              onChange={(e) => setKeyRootPc(Number(e.target.value))}
              className="h-8 px-2 text-xs bg-[#FAF8F4] border border-[#DDD7CD] rounded-lg text-[#18181B]"
            >
              {KEY_OPTIONS.map((k) => (
                <option key={k.pc} value={k.pc}>
                  {activeExample.isMinorKey ? `${k.name} 小调` : `${k.name} 大调`}
                </option>
              ))}
            </select>

            <label className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg border border-[#DDD7CD] bg-[#FAF8F4]">
              <span className="text-[11px] font-mono-tabular text-[#52525B] w-14">{tempoBpm} BPM</span>
              <input
                type="range"
                min={60}
                max={124}
                step={2}
                value={tempoBpm}
                onChange={(e) => setTempoBpm(Number(e.target.value))}
                className="w-20 accent-[#B45309]"
              />
            </label>
          </div>
        </div>

        {/* How It Works Callout */}
        <div className="px-3 py-2.5 rounded-lg bg-[#FFFBF2] border border-[#F3D9A4] text-xs text-[#78350F] flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="font-semibold">听感重点（{activeKeyLabel}）：</span>
            {activeExample.howItWorks}
          </div>
          <span className="text-[11px] font-mono-tabular text-[#92400E] shrink-0">
            {progression.totalBars} 小节 · 均声部移动 {progression.stats.averageVoiceLeadMovement} 半音
          </span>
        </div>

        {/* Live Piano Keyboard Stage */}
        <PianoStageCanvas
          progression={progression}
          playheadBeat={playheadBeat}
          isPlaying={isPlaying}
          activeMidis={activeMidis}
          activeDrums={activeDrums}
          onSeek={handleSeek}
          onAuditionKey={handleAuditionKey}
        />

        {/* Interactive Chord Cards for Active Variant */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-[#18181B]">
                {variant === 'colored' ? coloredLabel : plainLabel}
              </span>
              <span className="text-[#71717A]">（点击任意和弦卡片即可单听该和弦）</span>
            </div>
            {inspectedChord && (
              <div className="inline-flex items-center gap-2 text-[11px] text-[#52525B] font-mono-tabular">
                <Volume2 className="w-3.5 h-3.5 text-[#B45309]" />
                <span className="font-semibold text-[#18181B]">{inspectedChord.symbol}</span>
                <span>LH: {inspectedChord.lhNotes.map(midiToNoteName).join(' ')}</span>
                <span>RH: {inspectedChord.rhNotes.map(midiToNoteName).join(' ')}</span>
              </div>
            )}
          </div>

          <div
            className={`grid grid-cols-2 sm:grid-cols-4 ${activeTechId === 'm2_phrase' ? '' : 'lg:grid-cols-5'} gap-2.5`}
            data-testid="lab-chord-grid"
          >
            {progression.chords.map((ch) => {
              const isActive = activeChordId === ch.id;
              const isSelected = selectedChordId === ch.id;
              const isHighlight = variant === 'colored' && (ch.harmonyStep === 3 ||
                (seamExample ? ch.step2Module === 'M3_passing' : ch.harmonyStep === 2));
              const pcNames = activeExample.isMinorKey
                ? ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B']
                : ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
              const isDomainBorrow = ch.step2Module === 'M2_borrow' && !!ch.modalShiftSemitones;
              const badgeText = ch.harmonyStep === 3 ? 'M3 连接'
                : ch.step2Module === 'M2_borrow' ? BORROW_LABEL[ch.borrowScope ?? BorrowScope.Local]
                : ch.step2Module === 'M3_passing' ? 'M3 经过'
                : ch.category === 'diatonic' ? 'M1 终止' : 'M1 离调';
              const badgeBg =
                ch.harmonyStep === 3
                  ? 'bg-[#4338CA] text-white'
                  : isDomainBorrow
                    ? 'bg-[#7E22CE] text-white'
                    : ch.step2Module === 'M3_passing'
                      ? 'bg-[#C2410C] text-white'
                      : ch.step2Module === 'M2_borrow' || ch.category === 'modal_interchange'
                        ? 'bg-[#0369A1] text-white'
                        : 'bg-[#B45309] text-white';
              const stickerParts: string[] = [];
              if ((ch.modalShiftSemitones ?? 0) > 0) {
                if (!isDomainBorrow && ch.borrowScope) stickerParts.push(BORROW_LABEL[ch.borrowScope]);
                const domPcName = pcNames[(((ch.tonalDomainPc ?? 0) % 12) + 12) % 12];
                stickerParts.push(`调域→${domPcName}(+${ch.modalShiftSemitones})`);
              }
              if (ch.tsdFunction) stickerParts.push(ch.tsdFunction);
              if (ch.localTonalCenterPc !== undefined) {
                const targetName = pcNames[((ch.localTonalCenterPc % 12) + 12) % 12];
                stickerParts.push(
                  ch.appliedLength ? `→${targetName}(链${ch.appliedLength})` : `→${targetName}`
                );
              } else if (ch.borrowedFrom && !(ch.modalShiftSemitones ?? 0)) {
                stickerParts.push(ch.borrowedFrom);
              }
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => handleSelectChord(ch)}
                  data-lab-highlight={isHighlight ? 'true' : 'false'}
                  className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[#18181B] text-[#F7F5F0] border-[#18181B] scale-[1.01] shadow-md'
                      : isHighlight
                        ? ch.harmonyStep === 3
                          ? 'bg-[#EEF2FF]/70 text-[#18181B] border-[#6366F1] ring-1 ring-[#6366F1]/30 hover:bg-[#E0E7FF]/70'
                          : isDomainBorrow
                            ? 'bg-[#FAF5FF] text-[#18181B] border-[#A855F7] ring-1 ring-[#A855F7]/30 hover:bg-[#F3E8FF]/70'
                            : 'bg-[#FFFBF2] text-[#18181B] border-[#D97706] ring-1 ring-[#F59E0B]/30 hover:bg-[#FEF3C7]/60'
                        : isSelected
                          ? 'bg-white text-[#18181B] border-[#71717A]'
                          : 'bg-[#FAF8F4] text-[#18181B] border-[#E7E2D8] hover:bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-[10px] font-mono-tabular">
                    <span className={isActive ? 'text-[#A1A1AA]' : 'text-[#71717A]'}>
                      第 {(activeExample.excerpt?.firstBar ?? 1) + ch.bar - 1} 小节 · {ch.durationBeats} 拍
                    </span>
                    {isHighlight && (
                      <span
                        className={`px-1.5 py-0.5 rounded font-semibold ${
                          isActive ? 'bg-[#F59E0B] text-[#18181B]' : badgeBg
                        }`}
                      >
                        {badgeText}
                      </span>
                    )}
                  </div>
                  <div className="text-lg font-display font-semibold mt-1 tracking-tight">{ch.symbol}</div>
                  <div className={`text-[11px] font-mono-tabular ${isActive ? 'text-[#FCD34D]' : 'text-[#B45309]'}`}>
                    {ch.roman}
                  </div>
                  <div className={`text-[11px] mt-0.5 ${isActive ? 'text-[#D4D4D8]' : 'text-[#52525B]'}`}>
                    {ch.functionLabel}
                  </div>
                  {stickerParts.length > 0 && (
                    <div
                      className={`text-[10px] font-mono-tabular mt-1 px-1.5 py-0.5 rounded inline-block ${
                        isActive ? 'bg-white/10 text-[#E4E4E7]' : 'bg-white/80 text-[#3F3F46] border border-[#E7E2D8]'
                      }`}
                    >
                      贴纸: {stickerParts.join(' · ')}
                    </div>
                  )}
                  {ch.mutationReason && (
                    <p
                      className={`text-[10px] mt-1.5 pt-1.5 border-t leading-snug ${
                        isActive
                          ? 'border-white/15 text-[#E4E4E7]'
                          : isHighlight
                            ? 'border-[#F3D9A4] text-[#92400E]'
                            : 'border-[#ECE7DE] text-[#71717A]'
                      }`}
                    >
                      {ch.mutationReason}
                    </p>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* At-a-glance Side-by-Side A vs B Summary Strip */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-[#ECE7DE] text-xs">
          <div
            className={`p-3 rounded-lg border cursor-pointer transition-colors ${
              variant === 'plain' ? 'bg-[#FAF8F4] border-[#18181B]' : 'bg-[#FAF8F4]/60 border-[#E7E2D8]'
            }`}
            onClick={() => setVariant('plain')}
          >
            <div className="font-semibold text-[#18181B] mb-1">{plainLabel}</div>
            <div className="font-mono-tabular text-[#52525B] flex flex-wrap gap-1.5">
              {plainProg.chords.map((c, idx) => (
                <span key={c.id} className="inline-flex items-center gap-1">
                  <span className="px-1.5 py-0.5 rounded bg-white border border-[#E7E2D8] text-[#18181B]">
                    {c.symbol}
                  </span>
                  {idx < plainProg.chords.length - 1 && <span className="text-[#A1A1AA]">→</span>}
                </span>
              ))}
            </div>
          </div>

          <div
            className={`p-3 rounded-lg border cursor-pointer transition-colors ${
              variant === 'colored' ? 'bg-[#FFFBF2] border-[#B45309]' : 'bg-[#FFFBF2]/50 border-[#F3D9A4]'
            }`}
            onClick={() => setVariant('colored')}
          >
            <div className="font-semibold text-[#92400E] mb-1">{activeExample.excerpt ? coloredLabel : 'B · ' + activeTech.shortTitle}</div>
            <div className="font-mono-tabular flex flex-wrap gap-1.5">
              {coloredProg.chords.map((c, idx) => (
                <span key={c.id} className="inline-flex items-center gap-1">
                  <span
                    className={`px-1.5 py-0.5 rounded border ${
                      c.harmonyStep === 3
                        ? 'bg-[#EEF2FF] border-[#6366F1] text-[#3730A3] font-semibold'
                        : c.step2Module === 'M2_borrow' && c.modalShiftSemitones
                          ? 'bg-[#F3E8FF] border-[#A855F7] text-[#6B21A8] font-semibold'
                          : c.harmonyStep === 2
                            ? 'bg-[#FEF3C7] border-[#D97706] text-[#78350F] font-semibold'
                            : 'bg-white border-[#E7E2D8] text-[#18181B]'
                    }`}
                  >
                    {c.symbol}
                  </span>
                  {idx < coloredProg.chords.length - 1 && <span className="text-[#A1A1AA]">→</span>}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
};
