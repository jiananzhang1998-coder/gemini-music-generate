import React from 'react';
import { GeneratorConfig } from '../engine/types';

interface NestedTheorySectionProps {
  onApplyPreset: (preset: Partial<GeneratorConfig>) => void;
}

export const NestedTheorySection: React.FC<NestedTheorySectionProps> = ({ onApplyPreset }) => {
  const rules = [
    {
      index: '01.',
      title: '段落咬合：卡农欺骗切入 4536251 与 C7 跳板',
      detail:
        '卡农末尾的 Dm7 - G7 不回到稳固的 C，而是利用欺骗进行直接滑入 Fmaj7，瞬间开启 4536251；当 4536251 走到末尾 Cmaj7 时，在后两拍加入降七音变成 C7 (V7/IV)，如同磁铁将听觉拉回下一轮 Fmaj7。',
      example: 'C - G/B - Am - Em/G - F - C/E - Dm7 - G7 → Fmaj7 ... → Cmaj7 - C7 → Fmaj7',
      actionLabel: '载入嵌套四重奏试听',
      preset: {
        template: 'nested' as const,
        groove: 'pianosong' as const,
        auditionTexture: 'groove_pulse' as const,
        secondaryDominantProb: 0.3,
        modalInterchangeProb: 0.3,
        rhythmicDisplacement: true,
      },
    },
    {
      index: '02.',
      title: '内部套娃：3625 延缓与卡农低音阶梯',
      detail:
        '将 4536 根音跳进改造为半音/全音级进低音（F - G/F - Em7 - Am7 - Dm7 - C/E - F - G7），并允许在 vi 级向 IV 级过渡时压缩节拍，嵌入微型 Gm7 - C7 离调小二五。',
      example: 'Fmaj7 - G/F - Em7 - Am7 - [Gm7 - C7] - Fmaj7 - Dm7 - C/E - F - G7',
      actionLabel: '载入 4536251 高阶变奏',
      preset: {
        template: '4536251' as const,
        groove: 'pop' as const,
        auditionTexture: 'groove_comp' as const,
        secondaryDominantProb: 0.3,
        modalInterchangeProb: 0.3,
        rhythmicDisplacement: true,
      },
    },
    {
      index: '03.',
      title: '色彩升级：副属多米诺与同主音小四级 Fm6',
      detail:
        '把顺阶三、六级小和弦改造成属七（E7/G# → Am7 → A7(b9) → Dm7）制造张力；高潮后的收尾以温柔的同主音小调借用 Fm6 替代 G7，配合宽阔的九音排列，带来久石让式的意犹未尽。',
      example: 'Fmaj7 - G7 - E7/G# - Am7 - Dm7 - Fm6 - Cmaj9',
      actionLabel: '试听 Fm6 小四级收尾',
      preset: {
        template: '4536251' as const,
        groove: 'pianosong_cinematic' as const,
        auditionTexture: 'groove_pulse' as const,
        secondaryDominantProb: 0.3,
        modalInterchangeProb: 0.3,
        rhythmicDisplacement: true,
      },
    },
    {
      index: '04.',
      title: '钢琴织体：C3–C4 为中心的双手协同宽十度排列',
      detail:
        '避免单手极限跨度或过远的高音层叠：左手舒适承担低音与纯五度（5–8 半音握距），右手在 C4 附近无缝接力补齐九音与十度引导音，共同组成集中于 C3–C4 暖色中音区的流畅伴奏。',
      example: 'Cadd9 → LH: C3 - G3  |  RH 补齐十度: D4 - E4  （双手共享 C3–C4 核心音区）',
      actionLabel: '试听爵士摇摆律动',
      preset: {
        template: 'jazz' as const,
        groove: 'jazz' as const,
        auditionTexture: 'groove_comp' as const,
        secondaryDominantProb: 0.3,
        modalInterchangeProb: 0.3,
        rhythmicDisplacement: true,
      },
    },
  ];

  return (
    <section id="nested-theory" className="space-y-4">
      <div className="border-b border-[#DDD7CD] pb-4">
        <h2 className="font-display text-2xl font-semibold text-[#18181B]">
          核心算法规则与嵌套编曲范式
        </h2>
        <p className="text-sm text-[#52525B] mt-1">
          结合五度圈下行逻辑、顺阶低音线条与流行钢琴宽阔织体，以下四条编曲规则已全部编码进引擎状态机中。
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {rules.map((r) => (
          <div
            key={r.index}
            className="bg-white border border-[#DDD7CD] rounded-xl p-5 flex flex-col justify-between gap-4"
          >
            <div className="space-y-2.5">
              <h3 className="text-base font-semibold text-[#18181B]">
                <span className="font-mono-tabular text-[#B45309] mr-2">{r.index}</span>
                {r.title}
              </h3>
              <p className="text-xs leading-relaxed text-[#52525B]">{r.detail}</p>
              <div className="px-3 py-2 rounded-lg bg-[#F7F5F0] border border-[#E7E2D8] font-mono-tabular text-[11px] text-[#27272A] overflow-x-auto">
                {r.example}
              </div>
            </div>

            <div>
              <button
                type="button"
                onClick={() => onApplyPreset(r.preset)}
                className="text-xs font-semibold text-[#18181B] underline underline-offset-4 decoration-[#B45309] hover:text-[#B45309] transition-colors cursor-pointer"
              >
                {r.actionLabel} →
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
