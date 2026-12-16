# AuraFlow × Gemini C17 移植边界说明（AFE 复用 vs 整体替换）

> **当前主仓基线**：引擎 `066048fc` / 固件 `e6332208`（旧追光 Aura 与旧 Motif V2 已全量退役，当前为纯 Direct 单通道；五风格 Direct 主旋律已统一主线；ESP32-S3 双 OTA 槽余量 **411,728 B / ~402 KiB**，公用 PSRAM 草稿纸 `g_scratch` = **960 KiB**）。
> **合作原则**：请不要背旧 AFE 历史结构体的包袱字段，也不要重造 AFE 已经做硬的底层真源；双方严格以两道极简纯音乐契约（**契约 1：分段+和声表**、**契约 2：冻结伴奏轨**）对接。

---

## 一、一眼看懂：哪些用 AFE 的，哪些由 Gemini 替换

| 音乐/系统层次 | 归属 | 说明 |
|---|---|---|
| **H44 KB 乐理真源**（和弦/音阶/张力/避用/TSD/四分掩码/`melody_policy`） | **✅ 用 AFE（永久不换）** | 全仓唯一乐理宪法，Gemini 直接对齐，不另建第二套乐理字典 |
| **GrooveContract 2.0 时钟 & 20 套鼓谱**（GK-00..09、奇偶小节、单次时钟换算） | **✅ 用 AFE（永久不换）** | 风格锁定唯一 GK 与鼓谱行；Gemini 只输出直拍，时钟换算归 AFE |
| **Arranger 曲式分段与段落编配** | **🔄 Gemini 整体替换** | 彻底替代旧 `afe_arrange` / `afe_acgform` / `afe_p2org` / `afe_groove_score` |
| **和声器（和声进行 / 循环 / 转调 / 副属规划）** | **🔄 Gemini 整体替换** | 彻底替代旧 `afe_h44_kb_progressions` 与老 ~220 KB 堆和声生成器 |
| **Comp 伴奏织体（选谱 / 排列 / 手势 / 留白）** | **🔄 Gemini 整体替换** | 彻底替代现役过渡版 Comp 3.0 及一切旧 AFE 伴奏残余 |
| **Bass & Pad 伴奏** | **🤝 默认用 AFE（可协商）** | 默认由 AFE 读新分段声部开关与 H44 和声产出；若 Gemini 一并重做请明示 |
| **共享钢琴 CC64 踏板 & 伴奏冻结** | **✅ 用 AFE** | Gemini 只吐踏板/干奏/军鼓前松踏板意图位，实际 CC64 与同键松开归 AFE |
| **主旋律生成与整形**（跨副属 Roadmap + 纯 SLOPE 5,450 条 + 碰撞松键） | **✅ 用 AFE（已完成五风格统一）** | 2,563 首扩样已实现 0 静音窗、0 超预算碰撞，吃契约 1+2 自动运行 |
| **SAM5504 器配 / 音色选库 / 通道合同**（`instrumental` + `gmbk`） | **✅ 用 AFE** | 音色、Bank/PC、音域硬边界、声数上限归 AFE，Gemini 只读边界 |
| **终审裁判 `audit` & 15 键接管 & `ui_projection` & `wire` 导出** | **✅ 用 AFE** | 均消费契约 1+2，与上游换件解耦 |
| **第 2 层固件事件底座 / 第 3 层灯效与玩法（追光等）** | **🚫 严禁碰触** | 纯音乐引擎绝不感知 LED、追光、判分、震动、UI 或硬件驱动 |

---

## 二、必须复用 AFE 的 6 块资产（不要重复造轮子）

1. **H44 KB 乐理真源与唯一 `assemble` 装配口**
   - 和弦定义、音阶、张力、避用音、TSD 规则以 AFE H44 KB 为唯一真源；
   - Gemini 新和声器**不需要自己算四分音级掩码或 `melody_policy`**，只需输出每槽基础和声语义，由 AFE 薄适配层统一调用 H44 `assemble` 装配出全仓权威 `HarmonicPlan`；
   - **已扫清的历史包袱**：老 Impro-Visor 7 族级数表（`MGTH` 7×12）和 flat `(X degree)` 规则已彻底删光，新和声器只需和弦名/品质落在 H44 KB 合法集合内即可，纯 SLOPE 主旋律即可 100% 无缝适配。
2. **GrooveContract 2.0 唯一时钟与鼓轨**
   - 五风格对应 10 套 GK（Lo-fi 0/1、Jazz 2/3、R&B 4/5、Pop 6/7、Pianosong 8/9）及 A/B 两行奇偶小节鼓谱；Pianosong 另支持独立静鼓位；
   - **一次换算铁律**：Gemini 内部全部按**谱面直拍坐标**计算，**绝不自己施加 swing / pocket / 军鼓后仰**；由 AFE 宿主在伴奏冻结前统一换算一次（滚奏/倚音可附带毫秒偏移量由宿主叠加）。
3. **五风格统一主旋律链**
   - AFE 已把 Pop / Jazz / R&B / Lo-fi / Pianosong 五风格的 Direct 旋律统一为单主线（跨副属 Roadmap → 纯 SLOPE → H44 → `direct-lead-release` 全轨碰撞避让）。Gemini 无需输出任何主旋律。
4. **SAM5504 配器、音域与共享钢琴踏板**
   - GM 音色与音域边界（如 Comp 右手硬顶 `<= C5 / MIDI 72`、窄窗 `48..60` 等）由 AFE 下发给 Gemini；
   - 实际 CC64 踏板事件流、物理同键先松后按由 AFE 宿主统一收口；Gemini Comp 只需在音符/窗上标出“干奏 / 续持 / 军鼓前松踏板”意图位。
5. **公用 PSRAM 草稿纸 `g_scratch`（960 KiB）**
   - 生成阶段排队串行执行（Arranger → Harmony → Bass/Comp → Melody → Export）。Gemini 新三件套的临时工作区**不要自己 `malloc` 或开常驻静态大数组**，直接由宿主通过 `afe_scratch_begin()` 借用现成 `960 KiB` PSRAM 草稿纸，用完即还，做到 **0 动态堆、0 额外常驻内存**。
6. **下游出口与门禁**
   - 15 键动态映射（`takeover_note_map`）、`ui_projection`（给固件第 2 层供和声/段落广播）、`audit` 终审与 `wire` 导出全部复用 AFE，只需保证契约 1+2 语义完整即可自动生效。

---

## 三、不用 AFE 旧版、由 Gemini C17 整体替换的 3 块模块与极简交接要求

> **重要原则**：以下 3 块彻底淘汰 AFE 旧代码（旧 `afe_arrange`、`afe_p2org`、`afe_acgform`、`afe_groove_score`、`afe_h44_kb_progressions`、现役过渡版 Comp 3.0 及旧 `afe_source_id/primary_tex_id/borrowed_from[40]` 等历史字段），**请用最干净的纯音乐 C17 结构设计，不要为了兼容旧 AFE 结构体而背历史包袱**。

### 1. 新 Arranger（曲式分段与段落编配）→ 写入「契约 1 · 分段部分」
需要清晰产出：
- 曲级信息：风格、所选 GK 与鼓谱行（或接收宿主选定的 GK/BPM，须与开曲 BPM 预览同源）、拍号、主调与调式；
- 段落表（上限 `<= 14` 段）：`section_idx`、起止小节、**语义段角色**（`INTRO / VERSE / CHORUS / BRIDGE / OUTRO`）、复现来源段（标明哪两段是复现关系）、段能量/密度档、**该段各声部开关掩码（`BASS / COMP / PAD / LEAD / DRUM`）**、收尾方式；
- 乐句边界：起止小节、终止意图（开放/半终止/完全终止/高潮）；
- **段级实际转调表**（`modulation[]`：每段相对主调是否转调及目标调性）。

### 2. 新 Harmony（和声器）→ 经 AFE H44 `assemble` 写入「契约 1 · 和声部分」
需要清晰产出每槽（上限 `<= 320` 槽）纯音乐事实：
- `start_beat / duration_beats / section_idx`；
- `root_pc (0..11)` + **对齐 H44 KB 的和弦类型/品质**；
- 斜杠低音或踏板低音标记（`bass_pc / pedal`）；
- **⚠️ 必须准确输出的 3 项关键事实（供 AFE 下游跨副属 Roadmap 识别完整多和弦砖）**：
  1. **逐槽和声功能（`T / S / D`）与必须解决标记**；
  2. **逐槽局部调性中心（`local_tonal_center_pc`）**；
  3. **副属 / 应用和声链长度与目标调式（如 `V-I` 长度 2、`ii-V-I` 长度 3）**。
- *(不要求输出四分音级掩码或 `chord_scale`，这些由 AFE H44 `assemble` 唯一算出。)*

### 3. 新 Comp（伴奏织体）→ 写入「契约 2 · 伴奏冻结前」
- **输入**：读取契约 1 的当前 H44 冻结和弦 + 下一和弦前瞻 + GK/鼓谱行/绝对小节号/直拍窗 + 宿主音域与声数边界 + 实际 Bass 查询回调 `bass_at(ctx, straight_units)`；
- **输出**：直拍坐标下的有序音符数组（精确 `midi` 严守音域不强夹、`velocity`、声部槽、左/右手、`start / dur`、滚奏 `group_id` + 毫秒偏移 `roll_offset_ms`、踏板/干奏/军鼓前释放意图位）；
- **严守四不管**：不算 swing 时钟、不发 CC64、不选 GM 音色、不动态分配内存；
- **伴奏冻结后只读**：产出经宿主单次 GK 时钟 + 共享 CC64 踏板收口后彻底冻结，绝不回写。

---

## 四、请对面明确的两个协作待定项

1. **Bass 与 Pad 归属**：确认是继续使用 AFE 现有 Bass/Pad（只吃新 Arranger 声部开关 + 新 Harmony 的 H44 和声），还是 Gemini 新方案一并替换 Bass 和/或 Pad？
2. **未来“新旋律续写”预留口**：旧 Motif V2 已清空，本次移植以 **Direct 五风格** 为交付目标；建议在新 Arranger + 新和声器的请求结构中预留一个可选指针/字段（未来传入用户网格化原句，由新 Arranger 分配呈示/发展窗、新和声器配和声），避免以后再造第二套编曲系统。

---

## 五、ESP32-S3 不可突破的物理与工程红线

| 红线项 | 硬要求 |
|---|---|
| 语言与依赖 | 纯 GNU C17；零 ESP-IDF / POSIX / FreeRTOS / LVGL / 硬件头文件 |
| 内存分配 | **0 `malloc / free / calloc`**；**0 全局可变静态状态**（调用方持有状态，可重入）；大临时区走宿主 `afe_scratch_begin()` 借用 960 KiB PSRAM |
| 片内 DRAM | **新增静态 `.dram0.data / .dram0.bss` = 0 B**；所有静态谱表/配置表必须加 `const` 放 Flash `.rodata` |
| 生成栈 | 生成任务总栈仅 32 KiB PSRAM，单函数局部变量严禁放大数组 |
| 数值与确定性 | **禁止裸 `double` / `binary64`**（仓库有 Clang AST `fp_ast_scan` 强门禁，请用定宽整数/定点或 `float`）；同种子跨 x86/ARM/Xtensa 逐位确定性 |
| Flash 空间 | 整机双 OTA 槽当前余 **402 KiB**（替换旧三件套后还会再释放一笔），请随交付附带代码 + `.rodata` 体积估算与独立 C17 Host 单测 |
