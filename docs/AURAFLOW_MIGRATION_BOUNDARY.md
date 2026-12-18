# Gemini → AuraFlow 移植边界与交接契约

> 🔴 **原型仓负责给出可复现的四轨参考。固件仓负责生产接线、主旋律、五轨验收和上板。**
>
> 2026-12-17 对照固件 `bc452935` 和引擎候选 `a944d3c8`。该主仓提交锁定的引擎为 `a6fb945d`，复验前核实实际检出版本。工作台以交接包里的源码快照和摘要为准。当前设备默认入口仍走 Direct。

## 1. 交付范围与决策归属

按[音乐规则指南](../MUSIC_RULES.md)的层号说明。以下音乐层均位于目标仓的 `components/auraflow_engine/core` 范围内。设备的 `main/afe_engine` 负责调度、走带与传输，不在这里决定音符、段落或音色组合。以下 `core/` 路径相对引擎子仓。

| 层级 | 交接内容与责任 |
|---|---|
| L1a 输入 | `afe_seed_create` 根据风格、简繁、舒缓程度和一次熵取号。用 SEED v2 完整编号开始作业，`afe_score_begin` 后读取 `afe_score_config`。按显式版本回放，不能截为低 27 位或再抽调性、速度、鼓行 |
| L1b 编曲 | Gemini 决定曲式、段句、复现、连接、收尾与四轨进退。[音色白名单](../src/engine/instrumentWhitelist.ts)在和声生成前确定全曲乐器和能力 |
| L2 和声 | Gemini 写出最终和声时间轴、音阶和调域语义，AFE 按 H44 知识库统一装配。两者交出**契约一** |
| L3 写谱 | [四轨协作](../src/engine/arrangementBlocks.ts)按同一计划写直拍原谱和演奏意图，交出**契约二**。复用 AFE GrooveContract 2.0 时钟与 10 套 GK、20 行鼓谱 |
| L4 演奏与 AFE 主旋律 | AFE 先取得四轨演奏预览，再由真实 MG 读取原谱和预览追加 Lead。冻结五轨后只新增 Lead 的演奏结果。终审、接管、器配、走带、存档与 wire 归 AFE |

**移植范围与比对范围分开确认。** Gemini 确定要替换的是 Arranger、Harmony 和 Comp。Bass、PAD 的生产实现归属由固件侧确认。当前参考覆盖四轨及其协作规则。若保留 AFE 的 Bass 或 PAD，仍须核验鼓与低音共用的击点、钢琴对实际 Bass 的避让、PAD 对已写两轨的避让。旧入口先写 PAD 的次序无法直接复现这三项依赖。

**音色只决定一次。** L1b 的 `plan.instruments` 保存候选与选定的 Program。选到音色不等于该轨发声。候选的 `afe_song_config_t` 记录鼓行、Pop B 及 PAD 分配等信息，`afe_score_intents_t` 带 `pad_program`，两者尚未覆盖四轨定案。固件侧需在同一作业内保留选定结果，交给 `instrumental` 和 `afe_voice_profile` 按 SAM5504 的 Bank、音域、声数与 CC 校准，避免重新随机选择。10 套人工配器按覆盖参数验收，自动回放只用默认 SEED。

## 2. 契约一 · 分段、和声与合奏计划

原型取 [`plan.structure`](../src/engine/sectionPlan.ts)、`plan.slots` 和 `plan.bars`。GNU C17 取 `build_planned_sections`。实奏后的 `song.sectionPlan` 只用于复核出声情况。目标结构见 `core/src/generation/afe_score_stream.h` 和 `core/src/harmony/afe_h44_chord_input.h`。

| 字段 | 传递要求 |
|---|---|
| `sections / phrases` | 传段落角色、起止小节、复现来源、层次峰值、出段 `seam`、转调生效首槽、乐句范围及终止意图。转调量在和声表内。段掩码只含四轨的计划，保留 Lead 位给 AFE。收尾动作读取原有指令和时窗，不能仅凭 OUTRO 角色推断 |
| `slots` | 保留书面 `start / duration`、Comp 的 `grid` 与低音的 `bass_grid`，以及和声步骤、借用范围、`attack_once`、`bass_planned`。提前起音不改所属和弦 |
| `ensemble` | 一小节一项，保留 `kicks / anchors / pulse / solo / bass_rest` 掩码、进场、鼓花、齐停与鼓手接回。只有非零 `release` 关闭本小节剩余合奏窗口，鼓花、静鼓和 Bass 休止各自独立 |
| `harmony / tonal` | 同一次装配的 H44 和声表和等长逐槽调域表，供四轨和 MG 共读。传入同一 SEED、主调、调式和连续段句范围，经 `afe_score_set_plan` 验证后保持只读 |

**H44 装配步骤**

1. 绑定 AFAS 后，用 `afe_h44_written_type_id` 按品质 ID 和**有序音程**绑定 38 项品质。相同音级集合可能对应不同拼写，不能用显示名或本地枚举值替代。
2. 每槽显式提供 `authored`、根音、指定低音、段号、时长、T/S/D、`must_resolve`、借用来源、`tonal_domain_pc` 和 `local_center_pc`（无目标填 −1）。仅在属和弦记录 `applied_length`（0、2 或 3）及目标调式。保留转位和持续低音的区别。
3. **每槽必传完整的根音相对 12 位 `scale_intervals` 和并行的 `tonal[]`**。环境音阶 `env_scale_mask12` 用绝对音级。保留来向、去向及临时目标，允许前一链落点同时作为下一链起点。无三音目标保留 `AFE_H44_TARGET_NEUTRAL`。
4. 调用 `afe_h44_assemble_written_tonal`。四分音级掩码及旋律策略由 AFE H44 装配。装配失败整曲终止，禁止下游补猜。

## 3. 契约二 · 四轨直拍原谱与演奏意图

[分块写谱入口](../src/engine/arrangement_stream.h)为 `arrangement_score_begin / arrangement_score_next`，按 2 或 4 小节连续取页。每页先复制原音、意图与表情点，调用 `afe_score_push` 后再取下一页。允许空页、提前交付的 Bass 或 Comp、迟交的 PAD 和不足整块的尾页。只以 `ARR_DONE` 确认结束。实奏入口 `arrangement_stream_next` 已处理部分门控，不能替代原谱入口。

| 声部 | 依赖与交付 |
|---|---|
| Drum | 与 Bass 共用最终底鼓网格。保留鼓件身份、原始时值、最早进入、释放上限、对齐方式、鼓花与免二次摇摆标记 |
| Bass | 读指定低音和进退窗口，区分锁鼓与独立脉冲。保留实际直拍音高、门长、收音限制、目标音及目标槽 |
| Comp | 读当前和弦、下一槽、实际 Bass 和手型限制。保留左右手、组号、滚奏毫秒偏移、微时差、干奏与释放意图。用 `afe_score_set_comp_limit` 传最迟收音 tick，0 表示固定门长 |
| PAD | 在实际 Bass、Comp 之后写入。允许省略无安全音位的音。保留离键提前量、Program 和直拍 CC11 点 |

**Comp 窗口**　[独立接口](../afe_comp/gemini_comp.h)的 `bass_at` 每个有效窗口只查一次，参数为整曲绝对直拍位置 `song_bar × 12000 + bar_offset_units`。返回 0 会覆盖预填低音。要复现工作台，可置空回调并按[整窗统计](../afe_comp/AURAFLOW_COMP_INTEGRATION_SPEC.md#契约-2-的-bass-输入)一起传首个重叠音、由最高低音推导的 `reg_lo`、`allow_lh_inner`、`lh_wave_floor` 和 `bass_avoid_keys`。Comp 不计算 Swing、不发 CC64、不选 GM、不动态分配。旧固件适配器与当前单轨小包的字段和回调语义不同，不能直接覆盖源文件。

**Comp 选谱**　独立自动选谱使用 `preferred_afe_tex_id = 255`、`pattern_id = 0`、`pattern_resolved = 0`。工作台预先调用 [comp_plan_bar](../afe_comp/AURAFLOW_COMP_INTEGRATION_SPEC.md#基础谱与每小节的执行谱)，传入执行谱号及同一次规划的 `bar_use`，并置 `pattern_resolved = 1` 防止二次换谱。`planned_pattern` 独立控制自动伴奏触键。无鼓独奏由 `solo_policy` 决定是否换谱。

### 坐标与枚举换算

| 项目 | 原型 → AFE |
|---|---|
| 段句小节 | 1 基闭区间 `[firstBar, lastBar]` → 0 基半开区间 `[firstBar − 1, lastBar)`。块、槽和段索引本来就从 0 起 |
| 拍位 | 4/4，谱面 480 tick/拍。Comp 内部 3,000 单位/拍。Bass 和鼓意图 60,000 单位/拍，抖动用有符号 Q31 拍。小节表的 `release` 与 `bass_entry` 是小节内 tick |
| 律动 | Gemini GK 0–9 → AFE token 1–10。工作台鼓行索引 0/1 → Comp 请求 `GA_ROW_A/B` 1/2 |
| 声部 | C17 `WR_BASS/COMP/PAD/DRUM` 0/1/2/3 → AFE 0/1/2/4。AFE 3 是 Lead。段掩码与 MIDI 通道另算 |
| 和声来源 | Gemini 借调 3、后门属 4 → AFE 借调 4、后门属 3。按符号映射，参见固件 `tools/engine_usage_audit/gemini/native_harmony.h` 和 `native_score.h` |

## 4. 冻结、主旋律与发布

1. `afe_score_finish_backing` 固定四轨原谱。意图按排序前的 `(role, source_id)` 关联，不能拿块号或回执下标当随机种子。
2. `afe_score_preview` 依次投影鼓、Bass、Comp、PAD 和控制器。每个原音保留一条回执，只有 SOUND 发音。MERGED 指向同轨发声音，SUPPRESSED 没有独立攻击。保留原谱供 MG 查结构，预览供 MG 查实际发音窗和踏板。
3. MG 通过 `afe_score_lead_window` 按书面 tick 查询，沿 `until` 检查整句。音符可恰好在齐停处结束，不能跨过禁写窗。只用 `afe_score_append_lead` 追加直拍 Lead。
4. `afe_score_freeze` 后由 `afe_score_render` 仅投影新增 Lead。四轨时钟、踏板、门控和人性化结果直接复用。审计通过后才允许发布。走带、接管、wire 和 SMF 使用同一速度表及曲终 tick。失败或取消丢弃整次作业，不发布残谱。

## 5. 固件约束与验收

| 项目 | 要求 |
|---|---|
| 目标代码 | 纯 GNU C17，不依赖 ESP-IDF、POSIX、FreeRTOS、LVGL 或硬件头。零递归、零动态分配、零全局可变静态状态。禁止 `double / binary64`，使用定宽整数、定点或 `float`，通过 `fp_ast_scan` |
| 语料和 Flash | CHTY / VOCB 只从 `afe_corpus_iv.afas` 运行期读取，经 `afe_h44_kb_chords.h` 和 `afe_vocab_rom.h` 访问。不得嵌入 `libafe.a`、App 或 AFE WASM。其余只读谱表用 `const`。核算代码与 `.rodata`，双 OTA 余量以接入后全清构建为准 |
| 容量 | 14 段，H44 最多 320 槽，候选入口受 MG 限制最多 256 槽。总音符池上限 7,168，含 Lead。超限整曲失败 |
| 存储 | 新增 `.dram0.data / .dram0.bss` 均为 0 B。生成总栈 32 KiB，禁放大数组。临时区经 `afe_scratch_begin()` 分时借用，MG 独占 960 KiB scratch。冻结谱、计划、调域、意图和预览必须与 scratch 分开，保活至 render 结束 |
| 发声 | 纯 MIDI，SAM5504 宿主统一校准。Ch0 留给用户，Lead/Comp/Bass/PAD/Drum/节拍器分别为 1/2/3/4/9/15。Comp 最高 MIDI 72，窄窗遵循宿主限制。按 5 ms 走带核对同键先松后按、换和弦前抬踏板和真实 CC72 释放，禁用 Web 私有 DSP 补偿 |

**主机验收**　[完整 C17 参考头生成器](../src/engine/gnuC17Source.ts)含主机双精度路径和本地表，仅用于对照。固件仓已有 `tools/engine_usage_audit/gemini/` 的跨仓工具，按筛选、连续编号和两种块宽核对同一版本。交接包保留默认回放和显式覆盖两类样本。定位时依次对照 #4 槽 25 双重调性关系、#7 槽 20–21 无三音目标、#9 禁写窗 `[22440,23040)`、#320 第 16 小节后半 F9。以上槽号从 0 起，小节从 1 起。

**固件侧待验**　当前跨仓对照到四轨预览，演奏回执来自工作台。真实 MG 选句、五轨输出、同键冲突、接管和存档仍需在目标仓验证。完成资源检查、全清构建和真机走带试听后再评估切换。详见引擎子仓 `docs/design/gemini-score-stream.md` 和固件仓 `docs/reviews/20261215_gemini_preflight.md` 第四轮。
