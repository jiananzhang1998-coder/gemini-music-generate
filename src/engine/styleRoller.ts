import { afePatterns } from './afeComp';
import { drumProgram, getGrooveDrumKit } from './corpus100';
import { DEFAULT_AUDITION_BY_GROOVE } from './harmonyEngine';
import { STYLES } from './sectionArrangement';
import { GROOVE_BPM_MIN, GROOVE_BPM_MAX } from './seedFunnel';
import type {
  DrumKitVariantIndex,
  GrooveAuditionTextureId,
  GrooveModeId,
  GrooveStyleBankId,
} from './types';

export interface UnifiedDrumOption {
  id: string;
  slotLabel: string;
  code: string;
  name: string;
  drumKitVariant: DrumKitVariantIndex;
  program: number;
}

export interface UnifiedCompOption {
  id: string;
  label: string;
  shortLabel: string;
  auditionTexture: GrooveAuditionTextureId;
  afePattern: number;
}

export {
  findSeedMatching,
  findSeedWithRelaxation,
  getGrooveBpmRange,
  GROOVE_BPM_MAX,
  GROOVE_BPM_MIN,
  inspectSeedFunnel,
  isTemplateInPool,
  nextFunnelSeedStart,
  resolveSeedToConfig,
  seedMatchesInvariants,
  seedMix32,
  STYLE_FORM_WEIGHTS,
  STYLE_MINOR_PCT,
  STYLE_PAD_PCT,
} from './seedFunnel';
export type { SeedFunnelSnapshot, SeedInvariants } from './seedFunnel';

// The two grooves in each style occupy adjacent slots in the seed resolver.
export const STYLE_BPM_RANGE = Object.fromEntries(STYLES.map((style, i) => [style, {
  min: Math.min(GROOVE_BPM_MIN[2 * i], GROOVE_BPM_MIN[2 * i + 1]),
  max: Math.max(GROOVE_BPM_MAX[2 * i], GROOVE_BPM_MAX[2 * i + 1]),
}])) as Record<GrooveStyleBankId, { min: number; max: number }>;

/**
 * Unified 20-kit master drum pool (2 kits A/B per groove across 10 grooves = 20 kits).
 * Every kit owns its 2-bar phrasing, SAM5504 GM128 kit program, and dedicated Small/Big Fills.
 */
export function getUnifiedDrumPool(groove: GrooveModeId, popBKitProgram?: 16 | 24): UnifiedDrumOption[] {
  const specs: Array<{ variant: DrumKitVariantIndex; slot: string }> = [
    { variant: 0, slot: '打法 A' },
    { variant: 1, slot: '打法 B' },
  ];
  return specs.map(({ variant, slot }) => {
    const kit = getGrooveDrumKit(groove, variant);
    return {
      id: `kit:${variant}`,
      slotLabel: slot,
      code: kit.code,
      name: kit.name,
      drumKitVariant: variant,
      program: drumProgram(kit, popBKitProgram),
    };
  });
}

const AFE_PATTERN_ZH_LABELS: Record<string, string> = {
  'LF-03': '留白八分分解',
  'JZ-03': '摇摆分解导音对话',
  'RB-02': '内声点奏与顶音应答',
  'RB-01': '福音渐起滚奏',
  'PP-01': '正反拍八分推动',
  'PP-02': '抒情八分分解',
  'PS-01': '阿尔贝蒂分解',
  'PS-02': '渐强双音脉动',

  'PT-00A': '干切柱式 · 2/4 军鼓收音',
  'PT-00B': '52ms 电钢滚奏尾韵',
  'PT-00C': '轻拇指答句 + 倚音',
  'AFE-00D': '柔和铺底 · 2&/4& 收口',
  'AFE-00E': '跨第3拍切分推动',
  'PT-01A': '38ms 柔滚奏 · 第3拍让位',
  'PT-01B': '雨滴下行琶音 · 第3拍留白',
  'PT-01C': '宽十度流动铺垫',
  'AFE-01D': '整小节氛围长音',
  'PT-02A': '摇摆 Charleston 干切',
  'PT-02B': '锁手抢拍块',
  'PT-02C': '跨第3拍手指连奏',
  'AFE-02D': '稀疏反拍悬浮',
  'PT-03A': '半踏板鼓刷柔涌',
  'PT-03B': '48ms 室内乐竖琴滚奏',
  'PT-03C': '干爽留白切分',
  'AFE-03D': '4点反拍轻托',
  'AFE-03E': 'Bud Powell 两小节不对称',
  'PT-04A': '1a 锁拍块 · 2/4 军鼓抬键',
  'PT-04B': '16分瀑布琶音',
  'PT-04C': '军鼓避让口袋',
  'AFE-04D': '1-1a-2& 灵魂短切',
  'AFE-04E': '1-2&-3 宽长延音',
  'PT-05A': '60ms 天鹅绒滚奏',
  'PT-05B': '3e-3&-3a 16分丝带琶音',
  'PT-05C': 'Gospel 双音 · 第3拍让位',
  'AFE-05D': 'Slow-Jam 长托 + 3a/4& 轻答',
  'PT-06A': '棚录半踏板柱式推进',
  'PT-06B': '深踏板宽十度分解',
  'PT-06C': '棚录摇摆切分',
  'AFE-06D': '四分脉冲柱式',
  'AFE-06E': '民谣八分扫弦感',
  'PT-07A': '3+3+2 副歌深踏板',
  'PT-07B': '宽十度抒情扫琶音',
  'PT-07C': '16分马达分解',
  'AFE-07D': '1-1a 附点情感长垫',
  'PT-08A': '音乐厅深踏板滚奏',
  'PT-08B': '久石让 1-5-9-10 流动',
  'PT-08C': '竖琴浪潮琶音',
  'AFE-08D': '抒情歌唱流动 I',
  'AFE-08E': '抒情歌唱流动 II',
  'PT-09A': '电影感跨第3拍深涌',
  'PT-09B': 'Einaudi 3+3+2 钟摆琶音',
  'PT-09C': '新海诚十度+分解混合',
  'AFE-09D': '1-2&-4& 史诗推进',
};

export function afePatternDisplayLabel(code: string): string {
  const desc = AFE_PATTERN_ZH_LABELS[code];
  return desc ? `${code} · ${desc}` : code;
}

export function getUnifiedCompPool(groove: GrooveModeId): UnifiedCompOption[] {
  const auditionTexture = DEFAULT_AUDITION_BY_GROOVE[groove] ?? 'groove_comp';
  const patterns = afePatterns(groove).map((p): UnifiedCompOption => ({
    id: `afe:${p.id}`, label: afePatternDisplayLabel(p.code), shortLabel: p.code,
    auditionTexture, afePattern: p.id,
  }));
  return [{ id: 'auto', label: '随段自动选谱', shortLabel: '随段自动',
    auditionTexture, afePattern: 0 }, ...patterns];
}
