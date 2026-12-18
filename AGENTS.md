# Target Hardware & Migration Constraints (ESP32-S3 + SAM5504 DREAM)

> 🔴 **[音乐规则修改前必读 · 音乐性升级指南](MUSIC_RULES.md)** · L1b 音色白名单与编曲起伏 · L2 和声 · L3 织体与合奏 · L4 演奏听感

本仓库（`gemini-music-generate`）是和声/律动/编曲算法原型与 GNU C17 导出仓，其算法核心最终将迁移并集成至目标硬件固件仓库（`/Users/mynority/vibe_coding/jianan/02_aurafow_tap_esp32s3` 的 `components/auraflow_engine/core`）。

**强制要求：每次修改本仓库的引擎、和声、编曲、MIDI 导出、C17 代码生成或 Web 试听逻辑前，必须完整遵守以下硬件基线与约束红线。**

---

## 1. 目标硬件与技术栈基线

- **主控与框架**：ESP32-S3 N16R8（双核 240MHz / 16MB Flash / 8MB Octal PSRAM），ESP-IDF 5.5.x + ESP-ADF v2.8，纯 C（C17）。
- **主从协处理器架构**：ESP32-S3 负责音乐生成、走带、UI、无线/USB 与存储；板控从机 MCU 通过 **UPDPU 协议（UART 460800）** 统一提供 3×5 压感键盘（单键/力度/压力流）、编码器、实体按键（电源/FN）、GPIO 输入、ADC、PWM（RGB/背光/马达）和 RTC/BKP 寄存器。
- **音频唯一出口**：`afmidi → UART2 → 板载 SAM5504 (DREAM) + PCM5102 DAC`（**本机 SF2 合成链已退役**）。SAM5504 支持双端口模型（Port 1 主通道 + Port 2 独占 PerVoice 声部池、外部 BLE 键盘、提示打击音 `afe_click` 与设置试听）。
- **显示与灯效**：NV3007 76×284 SPI LCD（全帧 TE 同步刷新，vendored LVGL 9.3.0 + EEZ Studio）+ IO38 RMT 直驱 135 颗 WS2818 灯幕。

---

## 2. 分层与模块边界

1. **BSP 与统一设备层**（`devices/`）
   - X-macro 设备表（`dev_table.c`）+ 统一调度核心 `drv_core`（`driver_core.c`），抽象 SPI/I2C/I2S/UART/UPDPU/SGM41511 充电等外设，事件与 IRQ 统一分发。
2. **启动、电源与主循环**（`main/main.c`）
   - `app_main` 按序完成 NVS、UART0 协议化日志/shell（`test_dispatch` / `letter-shell` / TCP console）、`afe_engine_input_boot`、`driver_core`、UPDPU 握手、压感配置、SAM5504 唯一上电复位脉冲，随后进入启动判定树（开机意图 → 低电拒绝 → 工程模式 → 充电待机 → 正常开机），进入主循环驱动电源状态机与后端 20ms tick。
3. **音乐生成与演奏播放链**（严格分层）
   - **算法核心（submodule）**：`components/auraflow_engine/core` **仅管「曲子长什么样」**（和声 / 编曲 / 织体 / 接管取音 / 量化）；`components/auraflow_midi` 负责 MIDI/传输基础能力。
   - **主仓接线层（零作曲逻辑）**：`main/afe_engine/`（`input/ gen/ out/ tko/ service/`），承担异步生成、导出准备、5ms 实时走带、三档演奏接管（标准/辅助/追光）与 DREAM 传输/通道管理。
   - **三条实时走带链路**（均在 Core 1 prio 6，**5ms 节拍**）：
     - `afe_out`：程序化伴奏生成与旋律扩写。
     - `sky_out`（`main/sky_play/`）：光遇曲谱播放/接力/跟弹。
     - `smf_out`（`main/audio_rander/` + `mod_smf_player`）：AI 伴奏存档、普通 `.mid`（流式回放，**强制保留 ch0 给键盘**）与节奏工坊 BGM 共用。
4. **后端服务层（Broadcast 模块化）**（`main/backend_service/`）
   - 以 `g_modules[]` 显式顺序组织的 15 个模块（`init / tick / handle_cmd`），每 20ms 消费来自 UI 的业务命令队列并广播给各模块。
5. **UI 与视觉表现层**（`components/ui/`）
   - UI Dispatch + Page Manager 与业务层完全通过 FreeRTOS 队列解耦；支持 Lua32 主题沙盒、AuraDoll 玩偶资源、创意工坊。
6. **服务、连接与升级**
   - `main/services/`（`sys_config`、OCV、时钟、压感、灯效 `keyled`、演奏手感 `performance_feel`）；USB 用途保护层（`main/usb_midi`）、BLE（`main/ble_midi` & `main/ble_midi_host`）、WiFi/BluFi/HTTP（`main/net`）；双槽 OTA（`app0/app1`）遵循严格依赖隔离红线。

---

## 3. 双核调度、存储与内存红线

- **双核分工**：
  - **Core 0**：`midi_uart_tx`(12) → `afe_tko / updpu_key_ack`(10) → `lcd_refresh / main+backend`(9) → `taskLVGL`(8，必须绑核 0) → 网络/USB/BLE/各类低优异步 worker（2~5）。
  - **Core 1**：三条 5ms 音乐走带 `afe_out / sky_out / smf_out`(6) → `drv_core / rw_voice`(5) → `afe_gen`(4，**32KB PSRAM 栈**) → `theme_lua / ad_local`(2~3)。
- **Flash 分区布局**（`partitions.csv`）：
  - `nvs` / `nvs_factory` / `otadata` / `efuse_em`
  - `app0` (0x20000, ~4.19MB) & `app1` (0x450000, ~4.19MB) 双 OTA 槽
  - `ui_assets` (0x880000, 2.5MB)：外移 EEZ 资源，开机 mmap
  - `assets` (0xB00000, 5MB)：`auraflow_engine` 的 AFAS 语料包，开机 mmap 并校验 digest
  - 外扩 8MB Flash（FAT `/flash`）+ TF 卡（FatFS）。
- **内存与栈纪律**：
  - 构建期有 **PSRAM 静态预算门**（`tools/psram_budget/check_psram_budget.py`，保证 ≥ 1.5MB 动态堆余量）。
  - 业务缓存/大工作区/图像/纯搬运 worker 栈放 PSRAM；**凡会触碰 NVS 或 `esp_partition_mmap`（关 cache）的代码必须运行在 internal 栈任务上**。

---

## 4. 针对本仓开发与算法修改的强制约束

1. **纯 MIDI / SAM5504 可落地的音乐性（严禁依赖 WebAudio 私有 DSP）**
   - 真机无本机软件合成器、无自定义逐轨 Biquad EQ/侧链压缩/自定义波形；音频效果必须仅靠发往 SAM5504 的标准 MIDI 事件实现：**Note-On / Note-Off 时值、Velocity (1..127)、Program/Bank、CC7/CC11/CC64/CC72/CC74/CC91/CC93、鼓组 NRPN**，以及干净的声部/音区编排。
   - **禁止**靠在浏览器 `pianoAudio.ts` 里加自定义 DSP 滤波或魔改波形去掩盖编排缺陷；相反，Web 试听引擎必须如实反映 MIDI 事件本身（如连续力度、门控时值、踏板语义），避免误导算法调参。
2. **Note-Off 门控（`durationTicks`）、5ms 走带粒度与 CC64 交互**
   - `durationTicks` 对应真机 `afe_out` 在 `startTick + durationTicks` 发送的标准 `AFE_EV_NOTE_OFF`，**SAM5504 原生支持并按通道 TVA Release (CC72) 收音**。
   - 所有音符门控与微时间（micro-timing）需考虑 **Core 1 5ms 走带节拍**（~3–4 ticks @ 84–112 BPM, 480 PPQN），避免依赖亚毫秒级微差；严格保证**同通道同音高零重叠**（`NOTE_OFF` 严格先于下一次 `NOTE_ON`）。
   - 若使用 `CC64` 延音踏板，需明确 SAM5504 在踏板有效期间会延缓 `NOTE_OFF` 生效，换和弦前必须干净抬踏板；需要干脆利落切分气口（如 Lo-Fi/Jazz/R&B 伴奏）时，优先依靠精准 `NOTE_OFF` 时值（`durationTicks`）与 CC72，不要滥用 CC64 把声部糊在一起。
3. **通道与音色宿主边界**
   - 真机保留 `ch0`（`AFE_CH_USER`）给用户 3×5 压感键盘与演奏接管，伴奏生成轨使用独立通道（CH-MAP v3：`LEAD=1, COMP=2, BASS=3, PAD=4, DRUM=9, METRONOME=15`）。
   - 真机音色基线与校准由宿主 `afe_voice_profile`（`AFV_PROFILE_SAM5504`）管理；算法核心聚焦于乐谱、声部连接、织体、律动与表现力事件，不把硬件/UI 状态耦合进作曲逻辑。
4. **C17 同步与嵌入式资源纪律**
   - 本仓任何对和声、Groove Contract、伴奏织体、贝斯或鼓组规则的改动，均需保证算法可确定性移植为纯 C17（`src/engine/gnuC17Source.ts`）：无递归、无大栈帧（适配 32KB `afe_gen` 栈）、避免频繁堆分配、表驱动/定长缓冲、只读语料可 `const` / `mmap` 化。
5. **底层流程归一与反补丁叠加红线**
   - **从底层流程梳理，禁止补丁叠补丁与规则嵌套**：修复缺陷或升级音乐性前，必须定位最早产生偏差、信息丢失或隐式回退的层，理顺整条数据流与职责归属；**严禁**靠在下游加局部特判、按谱号/种子/场景堆 `if` 补丁，或在旧兜底之上再嵌套覆盖规则来掩盖上游缺口。
   - **显式契约优于静默默认，禁止注释代替结构**：织体手势、双手职责、步位角色、独奏自洽策略等音乐意图必须用显式字段表达并做完备校验，严禁「未登记即静默回退到另一套行为（如缺手势默认全柱式）」或「注释写分解、代码跑柱式」。
   - **单一所有者，删旧再立新**：同一音乐决策全链只保留一个所有者；引入新机制时必须同步收口并移除被取代的旧分支与矛盾条件，杜绝新旧分支并存或场景倒挂（如仅修有独立 Bass 路径、放任无 Bass 独奏路径退回固定单音）。
   - **测试必须验真实演奏形态，杜绝假绿灯**：严禁只校验静态元数据表或弱代理指标（如仅验 `distinct PCs >= 3` 却放行满手柱式）；必须覆盖关键场景矩阵（有/无鼓、有/无 Bass、宽/窄音域、短/长窗），对实际渲染出的音符形态（单音/多音组、相邻音高流动、首拍低音落点、无鼓织体保留率）做行为级断言。

---

## 5. 目标固件仓 KB 真源与未来移植背景（当前阶段：本地独立调试，暂不做固件接线）

本仓后续将把打磨完成的和声/伴奏算法移植进目标固件仓 `/Users/mynority/vibe_coding/jianan/02_aurafow_tap_esp32s3` 的 `components/auraflow_engine/core`（对外公共 ABI 已冻结在 `core/include/auraflow_engine.h`、`afe_params.h`、`afe_meta.h`、`afe_input.h`，内部已预留 L3 和声 `afe_h44_harmonic_plan_t` 与 L5 渲染 `afe_render_bass.h` / `arranger/gemini_comp.h` / `render/gemini-comp-adapter.inc`）。

### 5.1 本地 KB 真源副本（自包含，不依赖外仓路径运行）
- 本仓已在 `src/engine/kb/afe_source/` 完整复制了一份目标仓知识库快照，并通过 `scripts/sync-afe-kb.py`（`--sync` / `--check`）与 `src/engine/kb/afe_source/kb_provenance.json` 锁定 SHA-256 溯源：
  - `chord_types.json`（46 种 CHTY 规范和弦、159 别名，FNV-1a64 canonical digest）
  - `chord_vocab.json`（114 条 Impro-Visor 词条）
  - `progressions.json`（全量 67 套 H44 原型）
  - `scales.json`（8 条 P3-1 键盘归一化音阶）
  - `afe_groove_kb.json`（Groove Contracts KB）
  - `h44_scales.json`（从 `afe_h44_kb_scales.c` 提取的 37 条 H44 规范音阶）
  - `h44_theory_rules.json`（从 `afe_h44_kb_{tension,modes,tonicization,tsd}.c` 与 `afe_h44_harmony.c` 提取的张力/避音/调式/离调/TSD/旋律策略表）
- 本仓 TS 运行层通过 `src/engine/kb/afeKb.ts`（及大表按需入口 `src/engine/kb/afeVocabGroove.ts`）统一消费上述快照；**严禁手工修改 `src/engine/kb/afe_source/` 下的快照文件**，如需从目标仓更新一律走 `python3 scripts/sync-afe-kb.py --sync <core_dir>`。

### 5.2 本仓当前调试期边界（强制保留）
1. **暂不做目标仓固件接线**：现阶段继续在 `gemini-music-generate` 独立调试与迭代，不修改 `02_aurafow_tap_esp32s3` 仓内文件，也不引入跨仓编译耦合。
2. **完整保留本仓既有和声进行**：本仓全部 62 套进行（11 套精选 + 13 套 `SONG_FORMS` + 38 套已审 H44 原谱）均需保留；其中 38 套 H44 原谱直接索引自 `src/engine/kb/afe_source/progressions.json`，其余 29 套 H44 原型亦可通过 `AFE_H44_PROTOTYPES` 供调试参考。
3. **暂不动既有 38 项和弦表（含 5 个本地扩展和弦）**：`CHORD_QUALITY_REGISTRY` 中与 CHTY 精确匹配的 28 项从 `chord_types.json` 取音程，其余本地项（含 `m6`、`m_maj7`、`dom7_13`、`dom9_b13`、`dom7_sh5_sh9` 等）当前保持不动，待移植收口前再统一裁定是否收编或扩充上游 CHTY。
4. **未来合入固件的硬红线（全文见 `docs/AURAFLOW_MIGRATION_BOUNDARY.md`）**：
   - **替换范围与两道极简契约**：未来仅整体替换 **Arranger（曲式分段）+ Harmony（和声器）+ Comp（伴奏织体）**（Bass/Pad 归属待协商），永久复用 AFE 的 H44 KB、`assemble`、GrooveContract 2.0 时钟/20 套鼓谱、五风格 Direct 主旋律、SAM5504 器配/踏板、`audit`/`takeover`/`wire`；双方仅以**契约 1（分段+和声表，必须准确输出 T/S/D 与 `must_resolve`、`local_tonal_center_pc`、副属链长度 `applied_length` 与目标调式）**与**契约 2（冻结伴奏轨，直拍坐标 + `bass_at` 回调 + 踏板/释放意图位，严守不算 swing/不发 CC64/不选 GM/不动态分配）**对接。
   - **GPL-2.0-or-later IV 语料隔离红线**：`chord_types.json`（`CHTY`）与 `chord_vocab.json`（`VOCB`）在目标固件仓只能打包进 `afe_corpus_iv.afas`（mmap `assets` 分区 `0xB00000`），C 代码必须通过 `afe_h44_kb_chords.h` / `afe_vocab_rom.h` 运行期读取，**严禁** `#include`/codegen 静态嵌入 `libafe.a` / `app0` / `afe.wasm`。
   - **ESP32-S3 物理与编译红线**：纯 GNU C17、零 `malloc/free`、零全局可变静态状态、新增 `.dram0` = **0 B**、大临时区借用宿主 **960 KiB** `g_scratch`（`afe_scratch_begin()`）、生成栈 **32 KiB**、**禁止裸 `double`/`binary64`**（过 `fp_ast_scan` 门禁，改用定宽整数/定点/`float`）、控制代码+`.rodata` 适配双 OTA 槽 **402 KiB** 余量，并最终以 `idf.py fullclean && idf.py build` 收口。
