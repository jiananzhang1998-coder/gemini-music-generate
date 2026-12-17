import React, { useState } from 'react';
import { Download, Lock, Shuffle } from 'lucide-react';
import {
  GROOVE_MODE_META, GROOVE_STYLE_META, GROOVE_STYLE_ORDER,
  KEY_OPTIONS, PAD_PROGRAM_CATALOG, TEMPLATE_META,
} from '../engine/harmonyEngine';
import { MIDI_PPQN } from '../engine/midiNotes';
import { INTRO_LABELS, OUTRO_LABELS, STYLES, STYLE_FORM_OPTIONS } from '../engine/sectionArrangement';
import { getGrooveBpmRange, STYLE_PAD_PCT } from '../engine/seedFunnel';
import type { BassStyleTimbre, GrooveStyleBankId, ProgressionResult } from '../engine/types';
import { validSeed, withCondition, type Conditions } from '../workbenchSeed';

interface ControlDeckProps {
  progression: ProgressionResult;
  constraints: Conditions;
  seedNotice?: string | null;
  onReroll: (next: Conditions) => void;
  onSeed: (seed: number) => void;
  onExportMidi: () => void;
}

const STYLE_NAMES: Record<GrooveStyleBankId, string> = {
  boombap: 'Lo-Fi', jazz: 'Jazz', rnb: 'R&B', pop: 'Pop', pianosong: '钢琴曲',
};

const BASS_NAMES: Record<BassStyleTimbre, string> = {
  fretless: '无品贝斯', sub_sine: '合成低音', upright_acoustic: '原声贝斯',
  finger_electric: '指弹电贝斯', pick_electric: '拨片电贝斯',
};

function SeedBar({ seed, onSeed, onReroll, constraints, seedNotice }: Pick<ControlDeckProps,
  'onSeed' | 'onReroll' | 'constraints' | 'seedNotice'> & { seed: number }) {
  const [input, setInput] = useState(String(seed));
  const [invalid, setInvalid] = useState(false);

  function loadSeed(event: React.FormEvent) {
    event.preventDefault();
    const value = input.trim().replace(/^#/, '');
    if (!/^\d{1,10}$/.test(value) || !validSeed(Number(value))) {
      setInvalid(true);
      return;
    }
    setInput(String(Number(value)));
    onSeed(Number(value));
  }

  return (
    <section className="space-y-2 rounded-xl bg-[#18181B] p-3.5 text-[#F7F5F0]" data-testid="pipeline-step-seed-sandbox">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">整曲 Seed</h2>
        <span className="font-mono-tabular text-xs text-[#FCD34D]" aria-live="polite">当前 #{seed}</span>
      </div>
      <form onSubmit={loadSeed} className="flex items-center gap-1.5">
        <input
          type="text"
          inputMode="numeric"
          aria-label="主 Seed"
          aria-invalid={invalid}
          data-testid="master-seed-input"
          value={input}
          onChange={(e) => { setInput(e.target.value); setInvalid(false); }}
          className="h-9 min-w-0 flex-1 rounded-lg border border-[#52525B] bg-[#27272A] px-2.5 font-mono-tabular text-sm focus:border-[#F59E0B] focus:outline-none"
        />
        <button
          type="submit"
          data-testid="load-seed-btn"
          className="h-9 cursor-pointer rounded-lg border border-[#52525B] px-2.5 text-xs font-semibold hover:bg-[#3F3F46]"
        >
          载入
        </button>
        <button
          type="button"
          data-testid="roll-style-variation-btn"
          onClick={() => onReroll(constraints)}
          className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-lg bg-[#F59E0B] px-2.5 text-xs font-semibold text-[#18181B] hover:bg-[#FBBF24]"
        >
          <Shuffle className="size-3.5" aria-hidden />重抽
        </button>
      </form>
      <p className="text-[11px] text-[#D6D3D1]">载入编号会复现原曲并清空条件。重抽保留已选项。</p>
      {(invalid || seedNotice) && (
        <p role="alert" className="text-xs text-[#FCD34D]">
          {invalid ? '请输入 1 到 4294967295 之间的整数。' : seedNotice}
        </p>
      )}
    </section>
  );
}

interface ChoiceProps<T> {
  field: keyof Conditions;
  label: string;
  current: T | undefined;
  selected?: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  columns?: string;
  onChoose: (value: T | undefined) => void;
}

function Choice<T extends string | boolean | number>({
  field, label, current, selected, options, columns = 'grid-cols-2', onChoose,
}: ChoiceProps<T>) {
  const auto = selected === undefined;
  return (
    <div role="group" aria-label={label} data-testid={`condition-${field}`} className="space-y-1">
      <div className="flex items-center justify-between gap-1">
        <span className="text-xs font-semibold">{label}</span>
        <button
          type="button"
          aria-label={`${label}跟随 Seed`}
          aria-pressed={auto}
          data-testid={`condition-${field}-auto`}
          disabled={auto}
          onClick={() => onChoose(undefined)}
          className="inline-flex min-h-6 items-center gap-1 rounded px-1 text-[11px] text-[#92400E] enabled:cursor-pointer enabled:hover:bg-[#FEF3C7] disabled:text-[#64646C]"
        >
          {auto ? '跟随 Seed' : <><Lock className="size-3" aria-hidden />已固定 · 恢复自动</>}
        </button>
      </div>
      <div className={`grid gap-1 ${columns}`}>
        {options.map(({ value, label: text }) => (
          <button
            key={String(value)}
            type="button"
            data-testid={`condition-${field}-${value}`}
            aria-pressed={selected === value}
            aria-current={current === value}
            disabled={selected === value}
            onClick={() => onChoose(value)}
            className={`min-h-8 min-w-0 enabled:cursor-pointer rounded-lg border px-1 py-1.5 text-xs leading-snug transition-colors ${
              selected === value
                ? 'border-[#78350F] bg-[#78350F] font-semibold text-white'
                : current === value
                  ? 'border-[#E7B15F] bg-[#FFF5DC] font-semibold text-[#78350F] hover:border-[#B45309]'
                  : 'border-[#E5E0D7] bg-[#FAF9F6] text-[#52525B] hover:border-[#A19A8E]'
            }`}
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

function ConditionsPanel({ progression: { config }, constraints, onReroll }:
  Pick<ControlDeckProps, 'progression' | 'constraints' | 'onReroll'>) {
  const style = GROOVE_MODE_META[config.groove].bankGroove;
  const count = Object.values(constraints).filter(v => v !== undefined).length;

  function choose<K extends keyof Conditions>(key: K, value: Conditions[K]) {
    onReroll(withCondition(constraints, key, value));
  }

  return (
    <section className="space-y-2.5" data-testid="pipeline-step-foundation">
      <div>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">生成条件</h2>
          <button
            type="button"
            data-testid="clear-invariants-btn"
            onClick={() => onReroll({})}
            disabled={count === 0}
            className="min-h-7 text-xs font-medium text-[#92400E] enabled:cursor-pointer enabled:hover:underline disabled:text-[#71717A]"
          >
            清空已选（{count}）
          </button>
        </div>
        <p className="text-[11px] leading-relaxed text-[#63636B]">
          更改条件、恢复自动或清空已选都会重抽新 Seed。<br />
          浅金色为自动抽取的结果，深色为固定条件。
        </p>
      </div>
      <Choice<boolean> field="songMinor" label="调性" current={config.songMinor} selected={constraints.songMinor}
        options={[{ value: false, label: '大调' }, { value: true, label: '小调' }]}
        onChoose={value => choose('songMinor', value)} />
      <Choice<number> field="keyRootPc" label="调号 · 主音" current={config.keyRootPc} selected={constraints.keyRootPc}
        columns="grid-cols-6 sm:grid-cols-12 lg:grid-cols-6"
        options={KEY_OPTIONS.map(({ pc, name }) => ({ value: pc, label: name.replace('b', '♭') }))}
        onChoose={value => choose('keyRootPc', value)} />
      <Choice field="style" label="风格" current={style} selected={constraints.style} columns="grid-cols-5"
        options={GROOVE_STYLE_ORDER.map(value => ({ value, label: STYLE_NAMES[value] }))}
        onChoose={value => choose('style', value)} />
      <Choice field="groove" label="律动" current={config.groove} selected={constraints.groove}
        options={GROOVE_STYLE_META[style].grooves.map(value => ({ value, label: GROOVE_MODE_META[value].compactLabel }))}
        onChoose={value => choose('groove', value)} />
      <p className="text-[11px] text-[#63636B]">选律动会固定风格。更改或解除风格会重抽律动。</p>
      <Choice field="textureComplexity" label="复杂度" current={config.textureComplexity} selected={constraints.textureComplexity}
        options={[{ value: 'simple', label: '简洁' }, { value: 'complex', label: '复杂' }]}
        onChoose={value => choose('textureComplexity', value)} />
    </section>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[3.25rem_minmax(0,1fr)] gap-1.5">
      <dt className="text-[#68686F]">{label}</dt>
      <dd className="[overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

const SongReadout = React.memo(function SongReadout({ progression: p }: { progression: ProgressionResult }) {
  const { config, songPalette: song, arrangementPlan: plan, stats } = p;
  const style = GROOVE_MODE_META[config.groove].bankGroove;
  const range = getGrooveBpmRange(config.groove);
  const padChance = STYLE_PAD_PCT[STYLES.indexOf(style)];
  const form = song && STYLE_FORM_OPTIONS[song.style].find(option => option.id === song.form);
  const fills = [...new Set(p.drums.filter(note => note.isFill).map(note => note.bar))];
  const soloBars = plan?.bars.filter(bar => bar.transition === 'solo').map(bar => bar.bar) ?? [];

  return (
    <div className="space-y-4 border-t border-[#E5E0D7] pt-4 text-xs leading-relaxed" data-testid="song-readout">
      <section className="space-y-2">
        <div className="flex items-center justify-between gap-1">
          <h2 className="text-sm font-semibold">本曲抽取结果</h2>
          <span className="font-mono-tabular text-[#92400E]">{p.totalBars} 小节</span>
        </div>
        <dl className="space-y-1.5">
          <Row label="速度">
            <strong>{config.tempoBpm} BPM</strong>
            <span className="ml-2 text-[11px] text-[#68686F]">律动范围 {range.min}–{range.max}</span>
          </Row>
          {song && (
            <>
              <Row label="曲式">
                {form?.shortLabel ?? song.form} · {song.arc === 'progressive' ? '渐进' : '跌宕'}
                <div className="text-[11px] text-[#92400E]">{song.sections.map(s => s.label).join(' → ')}</div>
              </Row>
              <Row label="前 / 尾">{INTRO_LABELS[song.intro]} / {OUTRO_LABELS[song.outro]}</Row>
              {(['A', 'B', 'C'] as const).map(role => {
                const section = song.sections.find(s => s.slotRef === role);
                return section && (
                  <Row key={role} label={`${role} 和声`}>{TEMPLATE_META[section.template].title}</Row>
                );
              })}
            </>
          )}
          {plan && <Row label="鼓谱">{plan.kit.code} · {plan.kit.name}</Row>}
          <Row label="PAD">
            {padChance === 0 ? '风格不使用' : `${config.padEnabled ? '已抽中' : '未抽中'} · 风格概率 ${padChance}%`}
          </Row>
        </dl>
      </section>
      <section className="space-y-2 border-t border-[#E5E0D7] pt-4" data-testid="performed-tracks">
        <div className="flex items-center justify-between gap-1">
          <h2 className="text-sm font-semibold">编排与实际出声</h2>
          <span className="text-[11px] text-[#68686F]">MIDI 音符数</span>
        </div>
        <dl className="space-y-1.5">
          <Row label="和声">
            {stats.totalChords} 和弦 · 离调 {stats.step2TonicizeCount} · 借用 {stats.step2BorrowCount}
            <div>经过 {stats.step2PassingCount} · 段间连接 {stats.step3ConnectorCount}</div>
          </Row>
          <Row label="伴奏">
            {p.notes.length} 音 · PC {p.pianoProgram} · 踏板 {p.pedals.length} 次
            <div className="font-mono-tabular text-[11px] text-[#68686F]">{p.compPatterns?.join(' · ')}</div>
          </Row>
          <Row label="贝斯">
            {p.bassNotes.length ? `${p.bassNotes.length} 音 · ${BASS_NAMES[p.bassTimbre]} · PC ${p.bassProgram}` : '未出声'}
          </Row>
          <Row label="鼓组">
            {p.drums.length ? `${p.drums.length} 音 · PC ${p.drumProgram}` : '未出声'}
            <div>{fills.length ? `鼓过门在第 ${fills.join('、')} 小节` : '无鼓过门'}</div>
            {soloBars.length > 0 && <div>第 {soloBars.join('、')} 小节留给钢琴过门</div>}
          </Row>
          <Row label="PAD">
            {p.padNotes.length ? (
              <>
                {p.padNotes.length} 音 · PC {p.padProgram} · {PAD_PROGRAM_CATALOG[p.padProgram].name}
                <div className="text-[11px] text-[#68686F]">{p.padModeLabel}</div>
              </>
            ) : config.padEnabled ? `未出声 · ${p.padModeLabel}` : '未出声'}
          </Row>
        </dl>
      </section>
    </div>
  );
});

export function ControlDeck(props: ControlDeckProps) {
  const { progression, onSeed, onReroll, seedNotice, constraints, onExportMidi } = props;
  const { seed } = progression.config;
  return (
    <aside className="min-w-0 space-y-4 rounded-xl border border-[#DDD7CD] bg-white p-4">
      <SeedBar key={seed} seed={seed} onSeed={onSeed} onReroll={onReroll} constraints={constraints} seedNotice={seedNotice} />
      <ConditionsPanel progression={progression} constraints={constraints} onReroll={onReroll} />
      <SongReadout progression={progression} />
      <button
        type="button"
        data-testid="export-midi-btn"
        onClick={onExportMidi}
        className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#18181B] bg-[#FAF9F6] px-3 py-2.5 text-xs font-semibold hover:bg-[#18181B] hover:text-[#F7F5F0]"
      >
        <Download className="size-3.5" aria-hidden />导出多轨 MIDI · {MIDI_PPQN} PPQN
      </button>
    </aside>
  );
}
