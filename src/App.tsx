import { arrangementChecksum } from './engine/arrangementChecksum';
import { auditUrlFor, readSeed, selectSong, type Conditions, type SongSelection } from './workbenchSeed';
import { resolveSeedToConfig } from './engine/seedFunnel';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { ChordTimeline } from './components/ChordTimeline';
import { ControlDeck } from './components/ControlDeck';
import { HarmonyLabPage } from './components/HarmonyLabPage';
const GnuC17EngineSection = React.lazy(() => import('./components/GnuC17EngineSection').then(m => ({ default: m.GnuC17EngineSection })));
import { NestedTheorySection } from './components/NestedTheorySection';
import { PianoStageCanvas } from './components/PianoStageCanvas';
import {
  generateProgression,
  getGrooveDrumKit,
  GROOVE_MODE_META,
  KEY_OPTIONS,
} from './engine/harmonyEngine';
import { exportProgressionToMidiBytes } from './engine/midiExport';
import { Gm128BankStatus, pianoAudio } from './engine/pianoAudio';
import type { ChordEvent, DrumPiece } from './engine/types';

export default function App() {
  const [activeView, setActiveView] = useState<'workbench' | 'harmony-lab'>(() => {
    if (typeof window === 'undefined') return 'workbench';
    return window.location.hash === '#harmony-lab' ||
      new URLSearchParams(window.location.search).get('view') === 'harmony-lab'
      ? 'harmony-lab'
      : 'workbench';
  });
  // Conditions narrow the next search. Only the resolved number feeds the score.
  const [{ seed, constraints }, setSelection] = useState<SongSelection>(() => ({
    seed: readSeed(typeof window === 'undefined' ? '' : window.location.search),
    constraints: {},
  }));
  const config = useMemo(() => resolveSeedToConfig(seed), [seed]);
  const [seedNotice, setSeedNotice] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playheadBeat, setPlayheadBeat] = useState(0);
  const [activeChordId, setActiveChordId] = useState<string | null>(null);
  const [selectedChordId, setSelectedChordId] = useState<string | null>('ch-0');
  const [activeMidis, setActiveMidis] = useState<Set<number>>(() => new Set());
  const [activeDrums, setActiveDrums] = useState<Set<DrumPiece>>(() => new Set());
  const [gm128Status, setGm128Status] = useState<Gm128BankStatus>(() =>
    pianoAudio.getGm128Status()
  );

  useEffect(() => {
    document.title =
      activeView === 'harmony-lab'
        ? 'Harmonic Atelier — 离调与借用和声手法试听室'
        : 'Harmonic Atelier — GeneralUser GS 32MB SF2 编曲试听工坊';
  }, [activeView]);

  useEffect(() => {
    const syncHash = () => {
      const next =
        window.location.hash === '#harmony-lab' ||
        new URLSearchParams(window.location.search).get('view') === 'harmony-lab'
          ? 'harmony-lab'
          : 'workbench';
      setActiveView((prev) => {
        if (prev !== next) {
          pianoAudio.stop();
          setIsPlaying(false);
        }
        return next;
      });
    };
    window.addEventListener('hashchange', syncHash);
    return () => window.removeEventListener('hashchange', syncHash);
  }, []);

  const switchView = useCallback((target: 'workbench' | 'harmony-lab') => {
    pianoAudio.stop();
    setIsPlaying(false);
    setActiveMidis(new Set());
    setActiveDrums(new Set());
    setActiveChordId(null);
    setActiveView(target);
    if (typeof window !== 'undefined') {
      const nextHash = target === 'harmony-lab' ? '#harmony-lab' : '#top';
      if (window.location.hash !== nextHash || window.location.search.includes('view=')) {
        window.history.replaceState(null, '', `${window.location.pathname}?seed=${seed}${nextHash}`);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [seed]);

  const progression = useMemo(() => generateProgression(config), [config]);
  const auditUrl = auditUrlFor(seed);
  const checksum = useMemo(() => arrangementChecksum(progression).toString(16).padStart(8, '0'), [progression]);

  useEffect(() => {
    const unsub = pianoAudio.onStatusChange((status) => {
      setGm128Status(status);
    });
    void pianoAudio.preloadGm128Bank();
    return () => {
      unsub();
      pianoAudio.stop();
    };
  }, []);

  useEffect(() => {
    if (activeView === 'workbench') {
      pianoAudio.setProgression(progression);
    }
  }, [progression, activeView]);

  const time = React.useRef(0);
  const onPlaybackFrame = useCallback((beat: number, chord: string | null, midis: Set<number>, drums: Set<DrumPiece>) => {
    time.current = beat;
    setPlayheadBeat(beat);
    setActiveChordId(chord);
    setSelectedChordId(chord);
    setActiveMidis(midis);
    setActiveDrums(drums);
  }, []);

  const handleTogglePlay = useCallback(() => {
    if (!isPlaying && gm128Status !== 'ready') return;
    if (isPlaying) {
      pianoAudio.stop();
      setActiveChordId(null);
      setActiveMidis(new Set());
      setActiveDrums(new Set());
    } else {
      pianoAudio.start(progression, time.current % progression.totalBeats, onPlaybackFrame);
    }
    setIsPlaying(!isPlaying);
  }, [isPlaying, progression, onPlaybackFrame, gm128Status]);

  const handleSeek = useCallback((beat: number) => {
    const at = Math.max(0, beat) % progression.totalBeats;
    time.current = at;
    setPlayheadBeat(at);
    setSelectedChordId(progression.chords.find(c => c.beatStart <= at && at < c.beatStart + c.durationBeats)?.id ?? null);
    setActiveMidis(new Set());
    if (isPlaying) pianoAudio.start(progression, at, onPlaybackFrame);
  }, [isPlaying, progression, onPlaybackFrame]);

  const auditionKey = (midi: number) => {
    pianoAudio.auditionNotes([{ id: 'key', chordId: '', midi, hand: 'RH', startBeat: 0, durationBeats: 0.6, velocity: 80 }], config.tempoBpm);
  };

  useEffect(() => {
    if (activeView !== 'workbench') return;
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
  }, [handleTogglePlay, activeView]);

  const handleSelectChord = (chord: ChordEvent) => {
    handleSeek(chord.beatStart);
    if (isPlaying) return;
    const notes = progression.notes.filter(n => n.chordId === chord.id);
    const first = notes[0]?.startBeat ?? 0;
    pianoAudio.auditionNotes(notes.map(n => ({ ...n, startBeat: n.startBeat - first })), config.tempoBpm);
    setActiveMidis(new Set(notes.filter(n => n.startBeat - first < 0.1).map(n => n.midi)));
  };

  const openSong = useCallback((request: number | Conditions) => {
    const next = selectSong(seed, request);
    if (next === null) {
      setSeedNotice(typeof request === 'number'
        ? '请输入 1 至 4294967295 的整数。'
        : '本轮未找到符合全部条件的新 Seed，已保留原曲和已选条件。');
      return;
    }
    setSeedNotice(null);
    if (next.seed !== seed && !isPlaying) {
      time.current = 0;
      setPlayheadBeat(0);
      setSelectedChordId('ch-0');
      setActiveChordId(null);
      setActiveMidis(new Set());
      setActiveDrums(new Set());
    }
    setSelection(next);
    window.history.replaceState(null, '', `${window.location.pathname}?seed=${next.seed}${window.location.hash}`);
  }, [seed, isPlaying]);

  const handleExportMidi = useCallback(() => {
    const bytes = exportProgressionToMidiBytes(progression, 1);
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
    a.download = progression.songPalette
      ? `harmonic-atelier-${seed}-${progression.songPalette.form}-${keyName}-${config.tempoBpm}bpm.mid`
      : `harmonic-atelier-${config.template}-${keyName}-${config.tempoBpm}bpm.mid`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }, [progression, config, seed]);

  const activeIsMinor = progression.songPalette?.isMinor ?? config.songMinor ?? false;
  const activeKeyLabel =
    (KEY_OPTIONS.find((k) => k.pc === config.keyRootPc)?.name ?? 'C') +
    (activeIsMinor ? ' 小调' : ' 大调');
  const songLength = progression.songPalette
    ? `${progression.songPalette.sections.length} 段 · ${progression.totalBars} 小节`
    : `${progression.totalBars} 小节`;
  const activeGroove = config.groove ?? 'boombap';
  const activeGrooveTitle = GROOVE_MODE_META[activeGroove].title;
  const activeDrumKitCode = getGrooveDrumKit(activeGroove, config.drumKitVariant ?? 0).code;
  const complexityLabel = config.textureComplexity === 'simple' ? '简洁' : '复杂';

  return (
    <div
      className="min-h-screen flex flex-col bg-[#F7F5F0] text-[#18181B]"
      data-playback-state={isPlaying ? 'playing' : 'idle'}
    >
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-[#F7F5F0]/95 backdrop-blur-xs border-b border-[#DDD7CD]">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2 lg:gap-6">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              switchView('workbench');
            }}
            className="font-display text-xl font-semibold tracking-tight text-[#18181B] whitespace-nowrap shrink-0"
          >
            Harmonic Atelier
          </a>

          <nav
            aria-label="主导航"
            className="hidden xl:flex items-center gap-6 text-sm font-medium text-[#52525B]"
          >
            {activeView === 'workbench' && (
              <>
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
                  编排示例
                </a>
                <a
                  href="#gnuc17-engine"
                  className="hover:text-[#18181B] transition-colors whitespace-nowrap shrink-0"
                >
                  GNU C17 源码
                </a>
              </>
            )}
            <button
              type="button"
              data-testid="nav-harmony-lab"
              onClick={() => switchView(activeView === 'harmony-lab' ? 'workbench' : 'harmony-lab')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeView === 'harmony-lab'
                  ? 'bg-[#B45309] text-white border-[#B45309]'
                  : 'bg-[#FFFBF2] text-[#92400E] border-[#F3D9A4] hover:bg-[#FEF3C7]'
              }`}
            >
                {activeView === 'harmony-lab' ? '← 返回编曲工坊' : '独立和声示例'}
            </button>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <span
              data-testid="soundfont-bank-status"
              title="官方 GeneralUser GS 32MB SoundFont 2.01 音源（spessasynth_lib AudioWorklet 标准 MIDI 实时合成）"
              className={`inline-flex items-center gap-1.5 p-2 sm:px-3 text-xs font-medium rounded-lg border whitespace-nowrap shrink-0 ${
                gm128Status === 'ready'
                  ? 'border-emerald-600/40 bg-emerald-50 text-emerald-800'
                  : gm128Status === 'error'
                    ? 'border-red-300 bg-red-50 text-red-700'
                    : 'border-[#DDD7CD] bg-[#F3F0EA] text-[#52525B]'
              }`}
            >
              <span
                className={`inline-block w-2 h-2 rounded-full ${
                  gm128Status === 'ready'
                    ? 'bg-emerald-600'
                    : gm128Status === 'error'
                      ? 'bg-red-500'
                      : 'bg-[#D97706] animate-pulse'
                }`}
              />
              <span className="max-sm:sr-only">{gm128Status === 'ready'
                ? 'GeneralUser GS · 32MB SF2'
                : gm128Status === 'error'
                  ? 'GeneralUser GS 加载失败'
                  : 'GeneralUser GS 加载中…'}</span>
            </span>

            {activeView === 'workbench' && (
              <button
                type="button"
                onClick={handleTogglePlay}
                disabled={!isPlaying && gm128Status !== 'ready'}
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
            )}
          </div>
        </div>
      </header>

      {activeView === 'harmony-lab' ? (
        <HarmonyLabPage
          gm128Status={gm128Status}
          onBackToWorkbench={() => switchView('workbench')}
        />
      ) : (
      <main id="top" className="flex-1 max-w-[1400px] w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-10">
        {/* Editorial Workbench Title Strip */}
        <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#DDD7CD] pb-5">
          <div className="space-y-1.5 max-w-3xl">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#18181B] tracking-tight text-balance">
                整曲编曲工坊
              </h1>
              <a href={auditUrl} target="_blank" rel="noopener" data-testid="architecture-audit"
                className="whitespace-nowrap text-xs font-semibold text-[#5145B6] bg-[#F1EFFE] border border-[#DDD9F7] rounded-lg px-3 py-1.5 hover:bg-[#E6E2FF]">
                架构审计 ↗
              </a>
            </div>
            <p className="text-sm text-[#52525B] leading-relaxed">
              更改五项条件中的任意一项，就会按当前选择重抽 Seed。输入同一编号可复现整曲。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs font-mono-tabular text-[#52525B] lg:max-w-[460px] lg:justify-end">
            <span className="font-semibold text-[#18181B]">Seed #{config.seed}</span>
            <span aria-hidden="true">·</span>
            <span className="font-medium text-[#18181B]">{activeKeyLabel}</span>
            <span aria-hidden="true">·</span>
            <span>4/4 · MIDI 480 PPQN</span>
            <span aria-hidden="true">·</span>
            <span>{config.tempoBpm} BPM</span>
            <span aria-hidden="true">·</span>
            <span>{songLength}</span>
            <span title="和声、音高、力度、起止 tick 校验">FNV-1a {checksum}</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#B45309] font-semibold">{activeGrooveTitle}</span>
            <span aria-hidden="true">·</span>
            <span>
              {activeDrumKitCode} · {complexityLabel}
            </span>
          </div>
        </section>

        {/* Two-Zone Interactive Workbench */}
        <section className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_350px] gap-6 items-start">
          <div className="space-y-6 min-w-0 max-lg:order-last">
            <div id="piano-stage">
              <PianoStageCanvas
                progression={progression}
                playheadBeat={playheadBeat}
                isPlaying={isPlaying}
                activeMidis={activeMidis}
                activeDrums={activeDrums}
                onSeek={handleSeek}
                onAuditionKey={auditionKey}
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
            progression={progression}
            constraints={constraints}
            seedNotice={seedNotice}
            onSeed={openSong}
            onReroll={openSong}
            onExportMidi={handleExportMidi}
          />
        </section>

        <NestedTheorySection />

        {/* GNU C17 Source Code & Spec */}
        <React.Suspense fallback={null}><GnuC17EngineSection seed={seed} /></React.Suspense>
      </main>
      )}

      <footer className="border-t border-[#DDD7CD] bg-[#F3F0EA] mt-10">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#71717A]">
          <span>Harmonic Atelier · 算法和声与宽阔流行钢琴编曲实验室</span>
          <span>GeneralUser GS 32MB SF2.01 标准 MIDI 试听 · Standard MIDI 导出 · GNU C17 (-std=gnu17) 算法内核</span>
        </div>
      </footer>
    </div>
  );
}
