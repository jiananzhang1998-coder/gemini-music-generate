import React, { useState } from 'react';
import { Download, Shuffle } from 'lucide-react';
import {
  ALL_20_GROOVE_DRUM_KITS,
  BASS_STYLE_PROFILES,
  CHORD_QUALITY_REGISTRY,
  createMasterClockSpec,
  DEFAULT_AUDITION_BY_GROOVE,
  getGrooveDrumKit,
  getGroovePianoTexture,
  GROOVE_DRUM_KIT_BANK,
  GROOVE_MODE_META,
  GROOVE_MODES,
  GROOVE_PIANO_TEXTURE_BANK,
  GROOVE_STYLE_META,
  GROOVE_STYLE_ORDER,
  KEY_OPTIONS,
  SIGNATURE_15_PIANO_TEXTURES,
  TEMPLATE_META,
  TEMPLATE_ORDER,
} from '../engine/harmonyEngine';
import {
  BassTrackMode,
  DrumKitVariantIndex,
  GeneratorConfig,
  GrooveAuditionTextureId,
  GrooveModeId,
  TemplateId,
} from '../engine/types';

interface ControlDeckProps {
  config: GeneratorConfig;
  activeBassEnabled: boolean;
  onChange: (next: Partial<GeneratorConfig>) => void;
  onRegenerate: () => void;
  onExportMidi: () => void;
}

type TemplateCategoryFilter =
  | 'all'
  | '核心流行与嵌套'
  | 'Impro-Visor 爵士砖块'
  | 'Neo-Soul / 电影 / 蓝调';

type TemplateBarFilter = 'all' | '4' | '8' | 'ext';

const TEMPLATE_CATEGORY_TABS: Array<{ id: TemplateCategoryFilter; label: string }> = [
  { id: 'all', label: `全部风格 (${TEMPLATE_ORDER.length})` },
  {
    id: '核心流行与嵌套',
    label: `流行/嵌套 (${TEMPLATE_ORDER.filter((id) => TEMPLATE_META[id].brickCategory === '核心流行与嵌套').length})`,
  },
  {
    id: 'Impro-Visor 爵士砖块',
    label: `Impro-Visor (${TEMPLATE_ORDER.filter((id) => TEMPLATE_META[id].brickCategory === 'Impro-Visor 爵士砖块').length})`,
  },
  {
    id: 'Neo-Soul / 电影 / 蓝调',
    label: `Neo-Soul/调式 (${TEMPLATE_ORDER.filter((id) => TEMPLATE_META[id].brickCategory === 'Neo-Soul / 电影 / 蓝调').length})`,
  },
];

const TEMPLATE_BAR_TABS: Array<{ id: TemplateBarFilter; label: string }> = [
  { id: 'all', label: `全小节 (${TEMPLATE_ORDER.length})` },
  {
    id: '4',
    label: `4 小节 (${TEMPLATE_ORDER.filter((id) => TEMPLATE_META[id].bars === 4).length})`,
  },
  {
    id: '8',
    label: `8 小节 (${TEMPLATE_ORDER.filter((id) => TEMPLATE_META[id].bars === 8).length})`,
  },
  {
    id: 'ext',
    label: `长曲式 (${TEMPLATE_ORDER.filter((id) => TEMPLATE_META[id].bars > 8).length})`,
  },
];

const QUALITY_REGISTRY_COUNT = Object.keys(CHORD_QUALITY_REGISTRY).length;

export const ControlDeck: React.FC<ControlDeckProps> = ({
  config,
  activeBassEnabled,
  onChange,
  onRegenerate,
  onExportMidi,
}) => {
  const [templateCategory, setTemplateCategory] = useState<TemplateCategoryFilter>('all');
  const [templateBarFilter, setTemplateBarFilter] = useState<TemplateBarFilter>('all');

  const activeTemplate = TEMPLATE_META[config.template] ?? TEMPLATE_META.nested;
  const filteredTemplates: TemplateId[] = TEMPLATE_ORDER.filter((id) => {
    const meta = TEMPLATE_META[id];
    const matchCategory = templateCategory === 'all' || meta.brickCategory === templateCategory;
    const matchBars =
      templateBarFilter === 'all' ||
      (templateBarFilter === '4' && meta.bars === 4) ||
      (templateBarFilter === '8' && meta.bars === 8) ||
      (templateBarFilter === 'ext' && meta.bars > 8);
    return matchCategory && matchBars;
  });

  const activeGroove: GrooveModeId = config.groove ?? 'boombap';
  const activeDrumVariant: DrumKitVariantIndex = config.drumKitVariant === 1 ? 1 : 0;
  const grooveSpec = GROOVE_MODE_META[activeGroove];
  const activeContract = grooveSpec.contract;
  const activeDrumKit = getGrooveDrumKit(activeGroove, activeDrumVariant);
  const grooveDrumPair = GROOVE_DRUM_KIT_BANK[activeGroove];
  const activeAudition: GrooveAuditionTextureId = config.auditionTexture ?? 'groove_comp';
  const activePianoTexture = getGroovePianoTexture(activeGroove, activeAudition);
  const groovePianoList = GROOVE_PIANO_TEXTURE_BANK[activeGroove];
  const clockSpec = createMasterClockSpec(
    config.tempoBpm,
    activeContract,
    activeGroove
  );

  const handleSelectGroove = (grooveId: GrooveModeId) => {
    const nextMeta = GROOVE_MODE_META[grooveId];
    const nextDefaultTex = DEFAULT_AUDITION_BY_GROOVE[grooveId] ?? 'groove_pulse';
    onChange({
      groove: grooveId,
      tempoBpm: nextMeta.defaultBpm,
      auditionTexture: nextDefaultTex,
    });
  };

  const handleSelectDrumVariant = (variant: DrumKitVariantIndex) => {
    onChange({ drumKitVariant: variant });
  };

  const handleSelectAuditionTexture = (texId: GrooveAuditionTextureId) => {
    onChange({ auditionTexture: texId });
  };

  return (
    <aside className="bg-white border border-[#DDD7CD] rounded-xl p-5 space-y-5">
      {/* Section 1: Base Template (27 Square 4/4 Harmonic Bricks & Roadmaps) */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <label className="text-sm font-semibold text-[#18181B]">
            4/4 和声进行与砖块库 ({TEMPLATE_ORDER.length} 种)
          </label>
          <span className="text-xs text-[#71717A] font-mono-tabular">Seed #{config.seed}</span>
        </div>

        {/* Bar-Length Filter Tabs (4-bar / 8-bar / Extended) */}
        <div className="grid grid-cols-4 gap-1">
          {TEMPLATE_BAR_TABS.map((tab) => {
            const isTabActive = templateBarFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`template-bars-${tab.id}`}
                onClick={() => setTemplateBarFilter(tab.id)}
                className={`px-1.5 py-1 text-[11px] font-medium rounded border transition-colors cursor-pointer truncate ${
                  isTabActive
                    ? 'bg-[#18181B] text-[#F7F5F0] border-[#18181B] font-semibold'
                    : 'bg-[#FAF9F6] text-[#52525B] border-[#E5E0D7] hover:border-[#A19A8E]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Category Filter Tabs */}
        <div className="grid grid-cols-2 gap-1">
          {TEMPLATE_CATEGORY_TABS.map((tab) => {
            const isTabActive = templateCategory === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`template-cat-${tab.id}`}
                onClick={() => setTemplateCategory(tab.id)}
                className={`px-2 py-1 text-[11px] font-medium rounded border transition-colors cursor-pointer truncate ${
                  isTabActive
                    ? 'bg-[#F3EFE6] text-[#78350F] border-[#B45309] font-semibold'
                    : 'bg-[#FAF9F6] text-[#52525B] border-[#E5E0D7] hover:border-[#A19A8E]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Quick Dropdown Selector for all 27 templates */}
        <select
          aria-label="选择和声进行模版"
          data-testid="template-select"
          value={config.template}
          onChange={(e) => onChange({ template: e.target.value as TemplateId })}
          className="w-full h-8 px-2 text-xs font-medium bg-[#FAF9F6] border border-[#DDD7CD] rounded-md text-[#18181B] focus:outline-none focus:border-[#B45309]"
        >
          {TEMPLATE_ORDER.map((id, idx) => {
            const meta = TEMPLATE_META[id];
            return (
              <option key={id} value={id}>
                {String(idx + 1).padStart(2, '0')}. [{meta.bars}小节] {meta.title}
              </option>
            );
          })}
        </select>

        {/* Scrollable Brick List for one-click preview */}
        <div className="grid grid-cols-1 gap-1.5 max-h-60 overflow-y-auto pr-1">
          {filteredTemplates.length === 0 ? (
            <div className="px-3 py-4 text-center text-xs text-[#71717A] bg-[#FAF9F6] rounded-lg border border-dashed border-[#DDD7CD]">
              当前小节长度与风格筛选组合下暂无模板，请切换“全小节”或“全部风格”。
            </div>
          ) : (
            filteredTemplates.map((id) => {
              const meta = TEMPLATE_META[id];
              const active = config.template === id;
              const globalIdx = TEMPLATE_ORDER.indexOf(id) + 1;
              return (
                <button
                  key={id}
                  type="button"
                  data-testid={`template-btn-${id}`}
                  onClick={() => onChange({ template: id })}
                  className={`w-full text-left px-3 py-1.5 rounded-lg border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#18181B] text-[#F7F5F0] border-[#18181B]'
                      : 'bg-[#FAF9F6] text-[#27272A] border-[#E5E0D7] hover:border-[#A19A8E]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold truncate">
                      {String(globalIdx).padStart(2, '0')}. {meta.title}
                    </span>
                    <span
                      className={`text-[10px] font-mono-tabular px-1.5 py-0.5 rounded shrink-0 ${
                        active
                          ? 'bg-[#27272A] text-[#FDE68A]'
                          : 'bg-[#EDE8DD] text-[#78350F]'
                      }`}
                    >
                      {meta.bars}小节
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="p-2.5 rounded-lg bg-[#FAF8F4] border border-[#E7E2D8] space-y-1">
          <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular text-[#78350F]">
            <span className="font-semibold" data-testid="active-template-formula">
              {activeTemplate.brickFormula}
            </span>
            <span className="shrink-0">({QUALITY_REGISTRY_COUNT} 类品质)</span>
          </div>
          <p className="text-xs leading-relaxed text-[#52525B]">
            {activeTemplate.description}
          </p>
        </div>
      </div>

      <div className="h-px bg-[#ECE7DE]" />

      {/* Section 2: Step 1 -> Lock Master Groove Form (5 Styles x 2 = 10 Grooves) */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <label className="text-sm font-semibold text-[#18181B] whitespace-nowrap">
            1. 确定 Groove 律动 (5×2 = {GROOVE_MODES.length} 种)
          </label>
          <span className="text-[11px] font-mono-tabular text-[#B45309] font-semibold whitespace-nowrap">
            {grooveSpec.shortLabel}
          </span>
        </div>

        <div className="space-y-2">
          {GROOVE_STYLE_ORDER.map((styleId) => {
            const styleGroup = GROOVE_STYLE_META[styleId];
            return (
              <div
                key={styleId}
                data-testid={`groove-style-group-${styleId}`}
                className="space-y-1"
              >
                <div className="flex items-center justify-between px-0.5">
                  <span className="text-[10px] font-mono-tabular font-semibold tracking-wider text-[#71717A] uppercase">
                    {styleGroup.label}
                  </span>
                  <span className="text-[10px] font-mono-tabular text-[#78350F]">
                    2 套律动
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {styleGroup.grooves.map((grooveId) => {
                    const spec = GROOVE_MODE_META[grooveId];
                    const active = activeGroove === grooveId;
                    return (
                      <button
                        key={grooveId}
                        type="button"
                        data-testid={`groove-btn-${grooveId}`}
                        onClick={() => handleSelectGroove(grooveId)}
                        className={`w-full text-left px-2.5 py-2 rounded-lg border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#F3EFE6] border-[#B45309] text-[#18181B]'
                            : 'bg-white border-[#E5E0D7] text-[#3F3F46] hover:border-[#A19A8E]'
                        }`}
                      >
                        <div className="text-xs font-semibold truncate">{spec.compactLabel}</div>
                        <div className="text-[10px] font-mono-tabular text-[#71717A] mt-0.5 truncate">
                          {spec.compactTiming}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Step 2: 2 Minimal Groove-Audition Textures + Locked Groove Drum Kit */}
        <div className="mt-2 p-3 rounded-lg bg-[#FAF8F4] border border-[#E7E2D8] space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular text-[#78350F] whitespace-nowrap">
            <span>时钟 {clockSpec.ppqn} PPQN ({clockSpec.usPerTick}μs)</span>
            <span>
              {Math.round(activeContract.swingRatio * 100)}% Swing · +{activeContract.rhLaybackBeats}B
            </span>
          </div>
          <p className="text-[11px] text-[#52525B] leading-snug">
            {grooveSpec.description}
          </p>

          {/* Step 2: 2 Authentic Contrasting Drummer Kits per Groove (10 x 2 = 20 Kits) */}
          <div className="space-y-2 pt-2 border-t border-[#ECE7DE]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#18181B]">
                2. 真实鼓手织体 A/B (10×2 = {ALL_20_GROOVE_DRUM_KITS.length} 套)
              </span>
              <span className="text-[10px] font-mono-tabular text-[#B45309] font-semibold shrink-0">
                {activeDrumKit.code}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {grooveDrumPair.map((kitSpec) => {
                const isSelected = activeDrumVariant === kitSpec.variant;
                return (
                  <button
                    key={kitSpec.code}
                    type="button"
                    data-testid={`drum-variant-btn-${kitSpec.variant}`}
                    onClick={() => handleSelectDrumVariant(kitSpec.variant)}
                    className={`px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#F3EFE6] border-[#B45309] text-[#18181B]'
                        : 'bg-white text-[#3F3F46] border-[#DDD7CD] hover:border-[#A19A8E]'
                    }`}
                  >
                    <div className="text-[11px] font-mono-tabular font-semibold text-[#78350F] truncate">
                      {kitSpec.code} · {kitSpec.variant === 0 ? 'A 主律动' : 'B 对比打法'}
                    </div>
                    <div className="text-xs font-semibold mt-0.5 truncate">
                      {kitSpec.name}
                    </div>
                  </button>
                );
              })}
            </div>

            <p className="text-[11px] text-[#52525B] leading-snug">
              {activeDrumKit.drummerReference}
            </p>
          </div>

          <div className="space-y-2 pt-2 border-t border-[#ECE7DE]">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#18181B]">
                  3. 风格招牌钢琴织体 (5 风格 × 3 = {SIGNATURE_15_PIANO_TEXTURES.length} 套)
                </div>
                <div
                  data-testid="comp-bank-subtitle"
                  className="text-[10px] font-mono-tabular text-[#71717A] mt-0.5"
                >
                  有 Bass 自动切 Rootless+Shell · 无 Bass 自动展开宽十度独奏
                </div>
              </div>
              <span
                data-testid="active-comp-code-badge"
                className="text-[10px] font-mono-tabular text-[#78350F] font-semibold shrink-0 pt-0.5"
              >
                {activePianoTexture.code}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-1.5">
              {groovePianoList.map((ptSpec) => {
                const isSelected = activePianoTexture.auditionId === ptSpec.auditionId;
                return (
                  <button
                    key={ptSpec.code}
                    type="button"
                    data-testid={`audition-btn-${ptSpec.auditionId}`}
                    onClick={() => handleSelectAuditionTexture(ptSpec.auditionId)}
                    className={`w-full px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#18181B] text-[#F7F5F0] border-[#18181B]'
                        : 'bg-white text-[#3F3F46] border-[#DDD7CD] hover:border-[#B45309]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[11px] font-mono-tabular font-semibold truncate ${
                          isSelected ? 'text-[#FDE68A]' : 'text-[#78350F]'
                        }`}
                      >
                        {ptSpec.code} · {ptSpec.archetypeLabel}
                      </span>
                      <span
                        className={`text-[10px] font-mono-tabular shrink-0 ${
                          isSelected ? 'text-[#D4D4D8]' : 'text-[#71717A]'
                        }`}
                      >
                        {ptSpec.strumTicksLabel}
                      </span>
                    </div>
                    <div className="text-xs font-semibold mt-0.5 truncate">
                      {ptSpec.name}
                    </div>
                  </button>
                );
              })}
            </div>

            <p className="text-[11px] text-[#52525B] leading-snug" data-testid="active-comp-reference">
              {activePianoTexture.pianistReference}
            </p>
            <div className="flex items-center justify-between gap-2 text-[10px] font-mono-tabular text-[#78350F] bg-[#FAF6EE] border border-[#E7DEC8] rounded-md px-2 py-1">
              <span className="truncate">{activePianoTexture.rhythmSummary}</span>
              <span className="shrink-0 font-semibold">
                {activePianoTexture.pedalLabel}
              </span>
            </div>
          </div>

          <label className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#ECE7DE] cursor-pointer select-none">
            <span className="text-xs font-medium text-[#18181B]">
              启用鼓组骨架（伴奏对齐鼓）
            </span>
            <input
              type="checkbox"
              data-testid="drums-enabled-toggle"
              checked={config.drumsEnabled}
              onChange={(e) => onChange({ drumsEnabled: e.target.checked })}
              className="w-4 h-4 accent-[#B45309] rounded"
            />
          </label>

          <label className="flex items-center justify-between gap-2 cursor-pointer select-none">
            <span className="text-xs font-medium text-[#3F3F46]">
              启用 4 小节 Turnaround Drum Fill
            </span>
            <input
              type="checkbox"
              data-testid="drum-fill-toggle"
              disabled={!config.drumsEnabled}
              checked={config.drumsEnabled && config.drumFillEnabled}
              onChange={(e) => onChange({ drumFillEnabled: e.target.checked })}
              className="w-4 h-4 accent-[#B45309] rounded disabled:opacity-40"
            />
          </label>

          {/* Step 4: Groove-Locked Bass */}
          <div className="space-y-2.5 pt-2 border-t border-[#ECE7DE]">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#18181B]">
                  4. 独立 Bass 声部 (强咬合 Groove)
                </span>
                <span className="text-[10px] font-mono-tabular font-semibold text-[#0F766E] truncate">
                  {activeBassEnabled ? BASS_STYLE_PROFILES[activeGroove].label : '已休止'}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(['auto', 'on', 'off'] as BassTrackMode[]).map((mode) => {
                  const active = (config.bassMode ?? 'auto') === mode;
                  const label = mode === 'auto' ? '风格智能' : mode === 'on' ? '强制开启' : '关闭';
                  return (
                    <button
                      key={mode}
                      type="button"
                      data-testid={`bass-mode-${mode}`}
                      onClick={() => onChange({ bassMode: mode })}
                      className={`px-2 py-1 text-[11px] font-medium rounded border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#0F766E] text-white border-[#0F766E] font-semibold'
                          : 'bg-white text-[#52525B] border-[#DDD7CD] hover:border-[#0F766E]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        <p className="text-[11px] text-[#71717A] pt-1">
          先锁定 Groove 形态与 96 PPQN 时钟，再由鼓与伴奏共享同一套微时值契约
        </p>
      </div>

      <div className="h-px bg-[#ECE7DE]" />

      {/* Section 3: Key & Tempo */}
      <div className="space-y-4">
        <div>
          <label htmlFor="key-select" className="text-xs font-medium text-[#3F3F46] block mb-1.5">
            调性选择
          </label>
          <select
            id="key-select"
            value={config.keyRootPc}
            onChange={(e) => onChange({ keyRootPc: Number(e.target.value) })}
            className="w-full h-9 px-2.5 text-xs font-medium bg-[#FAF9F6] border border-[#DDD7CD] rounded-lg text-[#18181B] focus:outline-none focus:border-[#18181B]"
          >
            {KEY_OPTIONS.map((k) => (
              <option key={k.pc} value={k.pc}>
                {k.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <div className="flex items-center justify-between text-xs mb-1.5">
            <label htmlFor="bpm-slider" className="font-medium text-[#3F3F46]">
              演奏速度 (Tempo)
            </label>
            <span className="font-mono-tabular font-semibold text-[#18181B]">
              {config.tempoBpm} BPM
            </span>
          </div>
          <input
            id="bpm-slider"
            type="range"
            min={56}
            max={124}
            step={2}
            value={config.tempoBpm}
            onChange={(e) => onChange({ tempoBpm: Number(e.target.value) })}
            className="w-full atelier-slider"
          />
        </div>
      </div>

      <div className="h-px bg-[#ECE7DE]" />

      {/* Section 4: Locked Algorithmic Mutations (30% Secondary Dominants & Modal Interchange + Displacement ON) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold text-[#18181B]">离调与借用和弦算法注入</span>
          <span className="text-[10px] font-mono-tabular text-[#71717A]">引擎锁死</span>
        </div>

        <div className="p-2.5 rounded-lg bg-[#FAF8F4] border border-[#E7E2D8] space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[#B45309]">◆ 离调与副属和弦概率</span>
            <span
              data-testid="locked-sec-dom-value"
              className="font-mono-tabular font-semibold text-[#18181B]"
            >
              30% · 已锁定
            </span>
          </div>
          <p className="text-[11px] text-[#71717A]">
            按 30% 恒定概率注入 E7/G#、A7(b9)、V7/IV 跳板与 Gm7-C7 微型二五
          </p>
        </div>

        <div className="p-2.5 rounded-lg bg-[#FAF8F4] border border-[#E7E2D8] space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[#0369A1]">▲ 同主音借用和弦概率</span>
            <span
              data-testid="locked-modal-int-value"
              className="font-mono-tabular font-semibold text-[#18181B]"
            >
              30% · 已锁定
            </span>
          </div>
          <p className="text-[11px] text-[#71717A]">
            按 30% 恒定概率借用 iv6 (Fm6)、bVImaj7 - bVII、Backdoor bVII9 与 iim7b5
          </p>
        </div>

        <div className="flex items-center justify-between gap-3 px-2.5 py-2 rounded-lg bg-[#FAF8F4] border border-[#E7E2D8]">
          <span className="text-xs font-medium text-[#3F3F46]">
            和声节奏错位与压缩加花
          </span>
          <span
            data-testid="locked-rhythmic-displacement-value"
            className="text-[11px] font-mono-tabular font-semibold text-[#0F766E]"
          >
            默认开启 · 锁定
          </span>
        </div>
      </div>

      <div className="pt-2 grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={onRegenerate}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold rounded-lg border border-[#18181B] bg-[#18181B] text-[#F7F5F0] hover:bg-[#27272A] transition-colors cursor-pointer whitespace-nowrap"
        >
          <Shuffle className="w-3.5 h-3.5" />
          生成新变奏
        </button>

        <button
          type="button"
          onClick={onExportMidi}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold rounded-lg border border-[#DDD7CD] bg-[#FAF9F6] text-[#18181B] hover:border-[#18181B] transition-colors cursor-pointer whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          导出 MIDI
        </button>
      </div>
    </aside>
  );
};
