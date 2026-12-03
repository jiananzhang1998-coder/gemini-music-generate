import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { ChordTimeline } from './components/ChordTimeline';
import { ControlDeck } from './components/ControlDeck';
import { GnuC17EngineSection } from './components/GnuC17EngineSection';
import { NestedTheorySection } from './components/NestedTheorySection';
import { PianoStageCanvas } from './components/PianoStageCanvas';
import {
  AUDITION_TEXTURE_META,
  generateProgression,
  getChordPreviewNotes,
  getGrooveDrumKit,
  getGroovePianoTexture,
  GROOVE_MODE_META,
  KEY_OPTIONS,
  LOCKED_MODAL_INTERCHANGE_PROB,
  LOCKED_RHYTHMIC_DISPLACEMENT,
  LOCKED_SECONDARY_DOMINANT_PROB,
  TEMPLATE_META,
} from './engine/harmonyEngine';
import { exportProgressionToMidiBytes } from './engine/midiExport';
import { Gm128BankStatus, pianoAudio } from './engine/pianoAudio';
import { ChordEvent, DrumPiece, GeneratorConfig, SoundEngineMode } from './engine/types';

const INITIAL_CONFIG: GeneratorConfig = {
  template: 'nested',
  groove: 'boombap',
  drumKitVariant: 0,
  auditionTexture: 'groove_pulse',
  keyRootPc: 0, // C Major
  tempoBpm: 84,
  secondaryDominantProb: LOCKED_SECONDARY_DOMINANT_PROB,
  modalInterchangeProb: LOCKED_MODAL_INTERCHANGE_PROB,
  rhythmicDisplacement: LOCKED_RHYTHMIC_DISPLACEMENT,
  drumsEnabled: true,
  drumFillEnabled: true,
  bassMode: 'auto',
  seed: 202604,
};

export default function App() {
  const [config, setConfig] = useState<GeneratorConfig>(INITIAL_CONFIG);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playheadBeat, setPlayheadBeat] = useState(0);
  const [activeChordId, setActiveChordId] = useState<string | null>(null);
  const [selectedChordId, setSelectedChordId] = useState<string | null>('ch-0');
  const [activeMidis, setActiveMidis] = useState<Set<number>>(() => new Set());
  const [activeDrums, setActiveDrums] = useState<Set<DrumPiece>>(() => new Set());
  const [soundMode, setSoundMode] = useState<SoundEngineMode>(() => pianoAudio.getSoundMode());
  const [gm128Status, setGm128Status] = useState<Gm128BankStatus>(() =>
    pianoAudio.getGm128Status()
  );

  const progression = useMemo(() => generateProgression(config), [config]);

  const selectedChord = useMemo(() => {
    const id = activeChordId ?? selectedChordId;
    return progression.chords.find((c) => c.id === id) ?? progression.chords[0] ?? null;
  }, [progression.chords, activeChordId, selectedChordId]);

  useEffect(() => {
    const unsub = pianoAudio.onStatusChange((status, mode) => {
      setGm128Status(status);
      setSoundMode(mode);
    });
    void pianoAudio.preloadGm128Bank();
    return () => {
      unsub();
      pianoAudio.stop();
    };
  }, []);

  useEffect(() => {
    if (isPlaying) {
      pianoAudio.setProgression(progression);
    }
  }, [progression, isPlaying]);

  const handleToggleSoundMode = useCallback(() => {
    const next: SoundEngineMode = soundMode === 'gm128' ? 'synth' : 'gm128';
    pianoAudio.setSoundMode(next);
  }, [soundMode]);

  const handleTogglePlay = useCallback(() => {
    if (isPlaying) {
      pianoAudio.stop();
      setIsPlaying(false);
      setActiveChordId(null);
      setActiveMidis(new Set());
      setActiveDrums(new Set());
    } else {
      const startBeat =
        selectedChord && selectedChord.beatStart < progression.totalBeats
          ? selectedChord.beatStart
          : 0;
      setIsPlaying(true);
      pianoAudio.start(progression, startBeat, (beat, chordId, midis, drums) => {
        setPlayheadBeat(beat);
        setActiveChordId(chordId);
        setActiveMidis(midis);
        setActiveDrums(drums);
      });
    }
  }, [isPlaying, progression, selectedChord]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || tag === 'BUTTON') {
          return;
        }
        e.preventDefault();
        handleTogglePlay();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTogglePlay]);

  const handleSelectChord = useCallback(
    (chord: ChordEvent) => {
      setSelectedChordId(chord.id);
      if (isPlaying) {
        pianoAudio.start(progression, chord.beatStart, (beat, chordId, midis, drums) => {
          setPlayheadBeat(beat);
          setActiveChordId(chordId);
          setActiveMidis(midis);
          setActiveDrums(drums);
        });
      } else {
        const preview = getChordPreviewNotes(chord);
        pianoAudio.auditionNotes(preview, config.tempoBpm);
        setPlayheadBeat(chord.beatStart);
        setActiveMidis(
          new Set([...chord.lhNotes, ...chord.rhNotes])
        );
      }
    },
    [isPlaying, progression, config.tempoBpm]
  );

  const handleConfigChange = useCallback((patch: Partial<GeneratorConfig>) => {
    setConfig((prev) => ({
      ...prev,
      ...patch,
      secondaryDominantProb: LOCKED_SECONDARY_DOMINANT_PROB,
      modalInterchangeProb: LOCKED_MODAL_INTERCHANGE_PROB,
      rhythmicDisplacement: LOCKED_RHYTHMIC_DISPLACEMENT,
    }));
  }, []);

  const handleRegenerate = useCallback(() => {
    setConfig((prev) => ({
      ...prev,
      seed: ((prev.seed * 1664525 + 1013904223) >>> 0) % 999999,
    }));
  }, []);

  const handleApplyPreset = useCallback(
    (preset: Partial<GeneratorConfig>) => {
      setConfig((prev) => ({
        ...prev,
        ...preset,
        secondaryDominantProb: LOCKED_SECONDARY_DOMINANT_PROB,
        modalInterchangeProb: LOCKED_MODAL_INTERCHANGE_PROB,
        rhythmicDisplacement: LOCKED_RHYTHMIC_DISPLACEMENT,
        seed: ((prev.seed + 7919) >>> 0) % 999999,
      }));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    []
  );

  const handleExportMidi = useCallback(() => {
    const bytes = exportProgressionToMidiBytes(progression);
    const arrayBuffer = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength
    ) as ArrayBuffer;
    const blob = new Blob([arrayBuffer], { type: 'audio/midi' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const keyName =
      KEY_OPTIONS.find((k) => k.pc === config.keyRootPc)?.name ?? 'C';
    a.href = url;
    a.download = `harmonic-atelier-${config.template}-${keyName}-${config.tempoBpm}bpm.mid`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }, [progression, config]);

  const activeKeyLabel =
    KEY_OPTIONS.find((k) => k.pc === config.keyRootPc)?.label ?? 'C 大调';
  const activeTemplateTitle = TEMPLATE_META[config.template].title;
  const activeGroove = config.groove ?? 'boombap';
  const activeGrooveTitle = GROOVE_MODE_META[activeGroove].title;
  const activeDrumKitCode = getGrooveDrumKit(activeGroove, config.drumKitVariant ?? 0).code;
  const activePianoTexture = getGroovePianoTexture(
    activeGroove,
    config.auditionTexture ?? 'groove_comp'
  );
  const activeAuditionLabel =
    activePianoTexture?.shortLabel ??
    AUDITION_TEXTURE_META[config.auditionTexture ?? 'groove_comp'].shortLabel;

  return (
    <div
      className="min-h-screen flex flex-col bg-[#F7F5F0] text-[#18181B]"
      data-playback-state={isPlaying ? 'playing' : 'idle'}
    >
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-[#F7F5F0]/95 backdrop-blur-xs border-b border-[#DDD7CD]">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-xl font-semibold tracking-tight text-[#18181B] whitespace-nowrap shrink-0"
          >
            Harmonic Atelier
          </a>

          <nav
            aria-label="主导航"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#52525B]"
          >
            <a
              href="#piano-stage"
              className="hover:text-[#18181B] transition-colors whitespace-nowrap shrink-0"
            >
              钢琴织体
            </a>
            <a
              href="#progression-score"
              className="hover:text-[#18181B] transition-colors whitespace-nowrap shrink-0"
            >
              和声行进
            </a>
            <a
              href="#nested-theory"
              className="hover:text-[#18181B] transition-colors whitespace-nowrap shrink-0"
            >
              嵌套规则
            </a>
            <a
              href="#gnuc17-engine"
              className="hover:text-[#18181B] transition-colors whitespace-nowrap shrink-0"
            >
              GNU C17 源码
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleToggleSoundMode}
              data-testid="sound-mode-toggle-btn"
              title="切换 GM128 标准采样音源 (FluidR3_GM.sf2) 与 WebAudio 物理建模合成器"
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                soundMode === 'gm128'
                  ? 'border-[#B45309]/40 bg-[#FEF3C7]/70 text-[#92400E] hover:bg-[#FEF3C7]'
                  : 'border-[#DDD7CD] bg-[#F3F0EA] text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              <span
                className={`inline-block w-2 h-2 rounded-full ${
                  soundMode === 'gm128'
                    ? gm128Status === 'ready'
                      ? 'bg-[#B45309]'
                      : 'bg-[#D97706] animate-pulse'
                    : 'bg-[#71717A]'
                }`}
              />
              {soundMode === 'gm128'
                ? gm128Status === 'ready'
                  ? '音源: GM128 (FluidR3)'
                  : '音源: GM128 加载中…'
                : '音源: WebAudio 合成'}
            </button>

            <button
              type="button"
              onClick={handleTogglePlay}
              data-testid="play-toggle-btn"
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isPlaying
                  ? 'bg-[#B45309] text-white hover:bg-[#92400E]'
                  : 'bg-[#18181B] text-[#F7F5F0] hover:bg-[#27272A]'
              }`}
            >
              {isPlaying ? (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  暂停演奏
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  试听演奏
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1 max-w-[1400px] w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-10">
        {/* Editorial Workbench Title Strip */}
        <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#DDD7CD] pb-5">
          <div className="space-y-1.5 max-w-3xl">
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#18181B] tracking-tight text-balance">
              嵌套和声演进与流行钢琴宽阔织体工坊
            </h1>
            <p className="text-sm text-[#52525B] leading-relaxed">
              以 4536251、1645、卡农五度圈与爵士进行为骨架，由 GNU C17 (-std=gnu17) 同构概率状态机动态注入副属离调与同主音借用和弦，生成 C3–C4 宽阔流动钢琴伴奏。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono-tabular text-[#52525B] shrink-0">
            <span className="font-medium text-[#18181B]">{activeKeyLabel}</span>
            <span aria-hidden="true">·</span>
            <span>96 PPQN (4/4)</span>
            <span aria-hidden="true">·</span>
            <span>{config.tempoBpm} BPM</span>
            <span aria-hidden="true">·</span>
            <span>{activeTemplateTitle}</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#B45309] font-semibold">{activeGrooveTitle}</span>
            <span aria-hidden="true">·</span>
            <span>
              {activeDrumKitCode} × {activeAuditionLabel}
            </span>
          </div>
        </section>

        {/* Two-Zone Interactive Workbench */}
        <section className="grid grid-cols-1 lg:grid-cols-[1fr_350px] gap-6 items-start">
          <div className="space-y-6 min-w-0">
            <div id="piano-stage">
              <PianoStageCanvas
                progression={progression}
                playheadBeat={playheadBeat}
                isPlaying={isPlaying}
                activeMidis={activeMidis}
                activeDrums={activeDrums}
                selectedChord={selectedChord}
              />
            </div>

            <div id="progression-score">
              <ChordTimeline
                progression={progression}
                activeChordId={activeChordId}
                selectedChordId={selectedChordId}
                onSelectChord={handleSelectChord}
              />
            </div>
          </div>

          <ControlDeck
            config={config}
            activeBassEnabled={progression.activeBassEnabled}
            onChange={handleConfigChange}
            onRegenerate={handleRegenerate}
            onExportMidi={handleExportMidi}
          />
        </section>

        {/* Nested Theory Reference */}
        <NestedTheorySection onApplyPreset={handleApplyPreset} />

        {/* GNU C17 Source Code & Spec */}
        <GnuC17EngineSection config={config} />
      </main>

      <footer className="border-t border-[#DDD7CD] bg-[#F3F0EA] mt-10">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#71717A]">
          <span>Harmonic Atelier · 算法和声与宽阔流行钢琴编曲实验室</span>
          <span>GM128 标准音源 (FluidR3_GM.sf2) & Web Audio 合成双引擎 · Standard MIDI 导出 · GNU C17 (-std=gnu17) 算法内核</span>
        </div>
      </footer>
    </div>
  );
}
