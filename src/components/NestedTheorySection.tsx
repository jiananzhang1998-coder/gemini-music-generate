export function NestedTheorySection() {
  const rules = [
    {
      index: '01.',
      title: '卡农的级进低音与段末回转',
      detail:
        '在卡农进行中，转位和弦使低音逐级下行。保留这条低音线，在段尾用副属和弦或回转和弦引向下一段。',
      example: 'C - [G/B] - Am - [Em/G] - F - [C/E] - Dm7 - G7 → (连接器平滑回接 C)',
    },
    {
      index: '02.',
      title: '用短暂离调延缓解决',
      detail:
        '将 4536 根音跳进改造为半音/全音级进低音（F - G/F - Em7 - Am7 - Dm7 - C/E - F - G7），并允许在 vi 级向 IV 级过渡时压缩节拍，嵌入微型 Gm7 - C7 离调小二五。',
      example: 'Fmaj7 - G/F - Em7 - Am7 - [Gm7 - C7] - Fmaj7 - Dm7 - C/E - F - G7',
    },
    {
      index: '03.',
      title: '连续副属和弦与借用的 Fm6',
      detail:
        '用 E7/G# 引向 Am7，再用 A7(b9) 引向 Dm7。段末从同主音小调借用 Fm6，让降六级音向五级音下行。',
      example: 'Fmaj7 - G7 - E7/G# - Am7 - Dm7 - Fm6 - Cmaj9',
    },
    {
      index: '04.',
      title: '钢琴左手为贝斯留出音区',
      detail:
        '贝斯演奏时，钢琴左手上移以留出低音区。贝斯休止时，左手可以向下扩展，用宽十度补足低音。',
      example: '合奏 · Bass A1–B2 + 左手 C3–B3 + 右手 F3–Eb5  |  独奏 · 左手宽十度',
    },
  ];

  return (
    <section id="nested-theory" className="space-y-4">
      <div className="border-b border-[#DDD7CD] pb-4">
        <h2 className="font-display text-2xl font-semibold text-[#18181B]">
          和声与声部编排示例
        </h2>
        <p className="text-sm text-[#52525B] mt-1">
          下面的示例说明和声与声部如何配合。当前曲目使用的原谱和编排见上方抽取结果。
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
          </div>
        ))}
      </div>
    </section>
  );
}
