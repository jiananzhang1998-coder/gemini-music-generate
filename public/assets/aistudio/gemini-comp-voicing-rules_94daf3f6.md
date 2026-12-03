# AFE 的 Comp 和弦排列与织体写法

给 Gemini 的作谱参考。开发引擎版本为 `fd4d537156c284e8d48b8305df0bbfe4505bb7e8`，主仓已记录的固件锚点为 `a6fb945d`。下文按开发版实际调用路径写成。中央 C 为 C4（MIDI 60），GM Program 从 0 计数。第 5 节的数值在宿主机直接调用本版 C 函数取得。文末附关键 C 实现，阅读本文件无需访问仓库。

**写谱时，先说明右手要弹当前排列中的哪些声部，再写这些声部何时落键、保持和松开。** 例如，第一拍弹最低声与顶声，内声顺次在组头后 0.045 和 0.075 拍加入。这样的谱可随和弦移调，并能沿用 AFE 的选音和 Groove。若作品的辨识度确实依赖连续纯四度、指定顶音或必须有九音，请把这个前提写在谱上，留给宿主判定该时窗能否采用。

## 1. 谁决定一个音

```text
实际和弦时窗（根音、和弦型、T/S/D、稳定／可用音）
  + 器配（Comp 的乐器、音域、段落职责）
  + Arranger（段落、织体、Lo-fi foundation 或钢琴专谱）
    → 当前和弦的 Comp 候选音组：哪些成员、在哪个八度
    → 织体选择整组、某个成员或若干声部：齐奏、分解、滚奏、休止
    → 同一 GrooveContract 换算组头时刻，按奏法保留指间距
    → 已定伴奏供旋律填音和接缝使用
```

Bass 有独立声部和节奏，即使用同一台钢琴演奏也分别记轨。C/G 的 C 仍是和弦根，G 是指定低音。在普通键盘排列中，初始参考低音由和弦根映射至 MIDI 36–47。只有满足条件的具名奏法路径才比较与已生成 Bass 的实际持音重叠。因此，外部谱既不能把参考低音当成实奏 Bass，也不应根据自己挑的最低 Comp 音改写斜杠低音。Pad 可在宿主原有策略要求时占用音位，Comp 某次发声还可能据此避开同一 MIDI 音。

整曲入口见 `core/src/render/afe_render.c` 的 ST10（Bass）、ST11（Comp）。ST11 调用 `afe_h44_render_accompaniment`。编配所用的音高规则有一部分实装在 `render/` 下。新谱只消费这些规则，不需要在素材库中再做一个和声器。

## 2. 五种风格分别走哪条路

| 风格与 Groove 2.0 | 当前 Comp 入口 | 给谱作者的含义 |
|---|---|---|
| Pop · GK-06/07 | 普通键盘排列。非 close 模式允许低外声部放根。 | 柱式、短切可直接起整组；需要特定顶声或开阔指型的谱，写明要取哪几个声部。 |
| Jazz · GK-02/03 | 同一键盘排列，将低外声部的 `include_root_in_comp` 关掉。色彩档仍可能在中声部或上外声部加倍根音。 | 可以留底部给 Bass。严格要求右手全组省根的谱须注明该条件。`Jazz_Drop_2_Comp` 这个织体名不保证每次都做第二高音下移。 |
| R&B · GK-04/05 | 普通键盘排列，加上具名奏法。`RnB_Quartal_Breath_Roll` 取当前底声、内声、顶声按顺序奏出。 | 写出声部进入顺序和组内指间距。顶声可能是五音、根音或扩展音，须按音组实际成员判断。 |
| Lo-fi · GK-00/01 | 启用 foundation 后，调用 `lofi_foundation_voicing`，在 Close、Drop 2、Rootless Guide 三个家族中按选定计划执行。 | 五份计划按表序分别为 Drop 2（48–72，最多 4 声）、Rootless Guide（48–72，3 声）、Close（48–72，4 声）、Rootless Guide（50–72，3 声）、Rootless Guide（48–72，3 声）。精简 shell 以 2 声为上限。Comp 承担该段低部基础时允许含根。 |
| Pianosong · GK-08/09，内部名 `acg` | 普通双手谱与 Piano Flow 有各自的音高路径。双手谱可把已有音组重新安排到 48–60，通常 3 声，LIFT/RETURN 可 4 声。绑定 Flow 的时窗直接使用规划好的音高。 | Flow 从器配范围与 48–72 的交集选低／中／高三条线，音高递增、音级互异；单次事件用 `voice_mask` 取其中若干声部。仅有计划音域（`PLANNED_UNKNOWN`）时，最高收至 60。静鼓也可使用同样的声部写法。 |

上述风格入口以钢琴 Comp 为讨论对象。目前五份原声模板的 Comp 候选是 GM 0、1、3，首选音域均为 **C3–C5（48–72）**。实际分流用 `afe_h44_is_keyboard_family`。物理乐器范围、角色首选范围、严格范围、排列中间值与最终事件各有用途。新谱以 48–72 为外框，全 Lo-fi 通用版兼容下界 50，Pianosong 给出可在 48–60 成立的骨架。上一份交接稿建议的“常用 1–3 声，可选第 4 声”是**新谱写作预算**；现行普通键盘函数可给出更多候选音。

## 3. 普通键盘怎样排成一个和弦

**选宽度。** `accomp_span_spread` 按全曲和声时窗序号的四等分，得到建立、发展、抬升、收束位置，再看 `span->func` 和段落。它传给选择器的“句尾”在这个入口具体指下一和弦换段或曲终。闭合条件优先；普通段落取最高分，只有并列最高时才随机选。缺少排列 RNG 或段落角色时，调用方采用 Wide。

| 模式 | 声部如何分配 |
|---|---|
| `CLOSE` | 只建内声。内低放五音、内中可放七音、内高按色彩档选九音或三音。此处的 close 表示用内声区域构建，实际音符由本和弦拥有的成员决定。 |
| `HALF_WIDE` | 在内声外加入低外声部，可放根及三音类成员。色彩档打开时，中声部可加倍根音。 |
| `WIDE` | 继续加上外声部的五音，高色彩档可再放根音。上一和弦的同一声区、同一角色优先作为八度锚点，其次看同一声区，最后才用区域中心。 |
| `DROP2_WIDE` | 先按宽排列搭好。有至少 4 个音时，尝试将第二高音下移 12 半音，要求新音 **严格高于**参考 Bass 加 4 半音，且 MIDI ≥33。之后仍做音区校正。 |

段尾与曲终直接用 Close。其余引子／尾段在 Close、Half-wide 间按 70%／30% 选。普通段落从 Half-wide 基础分 2 开始，属功能给 Wide、Drop2-wide 各加 2；副歌给 Wide 加 2，桥段给 Drop2-wide 加 3、Wide 加 1。`PRECHORUS` 权重写在底层选择器中，当前 `section_fn` 处理 Intro、Verse、Chorus、Bridge、Outro，其余映射为 Verse。新谱不需复制这些概率或分数。

**填声部。** `chord_type_role_pcs` 从已绑定的 CHTY 读当前和弦的半音程。根、三、五、六、七、九、十一、十三和变音分配到角色槽。六音本身不会打开键盘高色彩档，九、十一、十三或变音会。`full` 采用选中的宽度及色彩档，`shell` 单独按 Close、色彩 0 构建；`air` 在相应路径保存经过乐器范围筛选、尚未按角色上界折叠的 full。键盘 shell 的实际数量取决于和弦，Lo-fi 的双音上限只作用在 Lo-fi 的专用 shell 上。

| 键盘声区 | 搜索中心所在范围（MIDI） | 常承担的成员 |
|---|---:|---|
| 低外声 | 50–61 | 根、三音类，非 Close 时进入 |
| 内低、内中 | 62–66、65–70 | 五、七与可选的根音加倍 |
| 内高 | 68–72 | 九音或三音；允许额外色彩时再按 13、6、11、变音的顺序取一个可用成员 |
| 上外声 | 73–79 | 宽排列中的五音、可选的根音加倍 |

这些是寻找八度的区间。窄区找不到需要的音级时，算法会在扩展八度内再找。宽排列随后处理与参考 Bass 相距 13 半音的音，以及下方音低于 E4（64）的相邻半音，优先移动八度；总跨度目标上限为 29 半音。再按实际乐器范围筛选，用角色上界将过高的音下折，不能容纳的折叠音可让位。因此，宽排列原始有 79 并不等于允许新谱把固定 G5 写进普通 Comp。这里的八度选择只涉及 Comp 的纵向布局，旋律 brick 的 Voiceleading 另有入口。

**实际 Bass 的影响。** 在具备实奏 Bass 资料并满足资格的 Pop、Jazz、R&B 具名路径，会按键实际重叠时间统计“Comp 恰高 13 半音”的次数。选出最常发生冲突的 Bass 音高，以同一个 spread 重做一次候选。只有织体的音头、时值、力度和事件数形状一致，且重叠数下降，才采用新排列。普通外部事件谱在自己的分支直接发音，不能假设它也经过这次比较。

## 4. 通用 Drop 规则、色彩和四度写法

通用 `afe_h44_apply_arrangement` 接收一个已经确定的 MIDI 音组。Close 只排序。Drop 2 对至少 3 音的组尝试降第二高音，Drop 3 对至少 4 音的组尝试降第三高音。Spread 对 3 音试 Drop 2；对 4 音及以上先试降第二高，再试降**原来的第四高**，第二步失败可保留第一步。该函数变动 Comp 的八度，Bass 音符独立。

通用下降尝试要求新音 ≥33，有 Bass 时还须 ≥ Bass＋4。有 Bass 时会拒绝结果中相对 Bass 的 13/25 半音、下方音低于 64 的相邻半音，以及下方音低于 50 的相邻全音。边界与键盘 Drop2-wide 有区别。**生产 Comp 对这个通用转换器的直接调用是 Lo-fi 指定 Drop 2 和非键盘属功能的 Drop 2。** 底层虽定义 Drop 3 与 Spread，在此版本的普通 Comp 调用点中找不到请求它们的分支。

通用 `afe_h44_assemble_voicing` 从和弦成员选音，用 `root_policy`、`density`、`add_color_on_triad` 控制省根、数量与色彩。允许加色且当前音级数 ≤4 时可补自然九音。相邻半音先按 KB 角色决定取舍；超密度时优先保留和弦身份成员，再按角色和张力排序。通用八度搜索在 48–81 枚举，重视与 Bass 约 11 半音的间距、上一音组的近距离移动和顶声连续；顶声跳过 5 半音、并行同向纯五／八度、低区紧邻和贴 Bass 的小九度会加代价。此搜索允许 Comp 底音与 Bass 同高，分离时则至少相距 4 半音。Lo-fi 还会按 foundation 音域折叠、去重并控制声数。非键盘普通分支从窄和弦品质 `quality` 取类型，不能据此保证完整保留所有扩展音。

**四度排列要写清楚希望听到什么。** `RnB_Quartal_Breath_Roll` 按传入音组取底、顶和内声滚奏；`Pop_Rnb_Expensive_Add9_Quartal` 的具名实现切出已有音组的上部；`ACG_Quartal_Arp_Wave` 在其专用路径用上方和弦音及色彩音做琶音。三者各有规则，但它们的名字都不能保证相邻两声恰好隔 5 半音。若 Gemini 的新谱确实依赖例如 D4–G4–C5 这两个连续纯四度，请标 `需要三个声部、相邻音程 5/5、和弦须允许全部成员`；另列没有合适排列时能否接受双音或留白。宿主可以据此筛选，新谱仍沿用已定和弦与 Bass。

## 5. 两组可复核的实际输出

**A. 同一组 Cmaj7，改变 Bass。** 输入 Comp 从低到高为 C4–E4–G4–B4（60、64、67、71）。下表直接调用通用 `afe_h44_apply_arrangement`。以 Drop 2 为例，尝试移动的是 G4→G3（67→55）。Bass 为 E3（52）时，移动后仅差 3 半音，函数保留输入排列。

| 通用模式 | Bass = C2（36） | Bass = E3（52） |
|---|---|---|
| Close | 60、64、67、71 | 60、64、67、71 |
| Drop 2 | 55、60、64、71 | 60、64、67、71 |
| Drop 3 | 52、60、67、71 | 60、64、67、71 |
| Spread | 48、55、64、71 | 60、64、67、71 |

**B. 同一台键盘，给 Cmaj9 或 Csus2。** 调用生产函数 `accomp_build_keyboard`，绑定开发版 AFAS 的 CHTY。单一时窗、无前一组、参考 Bass=C2，物理范围 21–108，角色折叠下界 48、上界 73（排除 73）；允许低外声部含根。结果是传给下游织体的候选，与某一首歌最后弹了几声属于两个测量点。

| 和弦／模式 | full（MIDI） | shell（MIDI） |
|---|---|---|
| Cmaj9 · Close | 62、67、71 | 64、67、71 |
| Cmaj9 · Half-wide | 48、52、62、67、71、72 | 64、67、71 |
| Cmaj9 · Wide | 48、52、62、67、67、71、72、72 | 64、67、71 |
| Cmaj9 · Drop2-wide | 48、52、62、67、67、71、72、72 | 64、67、71 |
| Csus2 · Close | 67 | 67 |
| Csus2 · Wide | 60、67 | 67 |

Cmaj9 的 Close 取到 D、G、B；切换 shell 后取到 E、G、B。Wide 的原始声部先去重、再做八度校正，校正后可能有两个声部落到同一键。这解释了表里的两个 67、两个 72。另测关闭低外声部根音的 Cmaj9 Wide，full 为 **62、64、67、71、72**，中／上声区仍可保留 C。Gemini 应分别标出“需要几条声部线”和“需要几个不同琴键”。

Csus2 是此次核对发现的宿主缺口。CHTY 正确返回 `0,2,7`（C、D、G），但普通键盘角色映射只把复音程 `14` 分给九音槽，单音程 `2` 没有对应分支。因此这里漏 D。保留 Gemini 原谱对挂二音的要求，在交回表标记“需要宿主支持”；这个例子只证实上述键盘路径。

## 6. Gemini 交回时，让每条谱说清四件事

| 项目 | 一条可用的写法 |
|---|---|
| 和弦与音域条件 | 例：允许任意含七音的和弦，右手 C3–C5，最少 2 个不同音。若必须包含挂二音、九音、纯四度堆叠或必须全组省根，单列要求。 |
| 每次取哪些声部 | 例：第 1 组取最低和最高，内声稍后加入；第 2 组只取最高两个。同名“顶声”默认指音高排名，若要求和弦九音，请写“九音”。 |
| 起音、松键与组内时差 | 写直拍坐标、持时、力度、同时按键峰值；注明哪个音是组头。A/B 小节、过门、留白沿用本曲既定 GK；已计算的 Swing、固定 Bass 音或新的鼓击不用写进谱。 |
| 哪些条件可以让步 | 例：3 键齐全采用完整滚奏，只有 2 键时采用已写出的双音版，必需成员缺失时换谱或留白。这样移调和缩小音域后仍然能执行同一手势。 |

普通 Comp 外谱事件为 `at_units, dur_units, selector, velocity, op_flags`，每四分音符 3000 单位。`op_flags=0、selector=0` 触发当窗选定的整个音组。`op_flags=1` 表示在当前和弦音阶上选相对级数，按当拍 stable/acceptable 合同复核音高；此处的 selector 不表示“取最高声部”。要表达手指顺序或多个指定声部，在交接稿用 `pattern_id + event_index` 单列手势、所取声部及最低可用声数，对应既有具名奏法或钢琴专谱消费点。

## 关键 C 实现

以下代码直接摘自上述引擎版本。每段给出子仓内路径和行号，用于核对所属入口。示例输出只验证函数级行为，本轮未重新生成五风格整曲或烧录设备。

### 把 CHTY 的半音程映射到键盘声部

引擎文件 `core/src/render/afe_render_accomp.c` 第 192–215 行。源码许可标识 `LicenseRef-Proprietary`。

```c
static void chord_type_role_pcs(int root_pc, const char *chord_type, afe_h44_chord_quality_t narrow_q,
                                afe_h44_chord_role_pcs_t *out)
{
    memset(out, 0, sizeof(*out));
    int8_t ivs[7];
    int niv;
    if (afe_h44_is_known_chord_type(chord_type)) niv = afe_h44_chord_type_intervals(chord_type, ivs);
    else { int8_t t[4]; niv = afe_h44_chord_tone_intervals(narrow_q, t); for (int i = 0; i < niv; i++) ivs[i] = t[i]; }
    for (int i = 0; i < niv; i++) {
        int iv = ivs[i];
        int p = AP12(root_pc + iv);
#define SET(role) do { out->has[role] = true; out->pc[role] = p; } while (0)
        if (iv == 0) SET(AFE_H44_VROLE_ROOT);
        else if (iv == 3 || iv == 4 || iv == 5) SET(AFE_H44_VROLE_THIRD);
        else if (iv == 6 || iv == 7 || iv == 8) SET(AFE_H44_VROLE_FIFTH);
        else if (iv == 9) SET(AFE_H44_VROLE_SIXTH);
        else if (iv == 10 || iv == 11) SET(AFE_H44_VROLE_SEVENTH);
        else if (iv == 14) SET(AFE_H44_VROLE_NINTH);
        else if (iv == 17) SET(AFE_H44_VROLE_ELEVENTH);
        else if (iv == 21) SET(AFE_H44_VROLE_THIRTEENTH);
        else if (iv == 13 || iv == 15 || iv == 18 || iv == 20) SET(AFE_H44_VROLE_COLOR);
#undef SET
    }
}
```

### 把段落、和声功能传给宽度选择器

引擎文件 `core/src/render/afe_render_accomp.c` 第 1120–1136 行。源码许可标识 `LicenseRef-Proprietary`。

```c
static afe_h44_spread_mode_t accomp_span_spread(const afe_h44_harmonic_plan_t *plan,
    const afe_h44_accomp_context_t *ctx, int idx)
{
    const afe_h44_chord_span_t *span=&plan->chords[idx];
    const int N=plan->chord_count;
    afe_h44_spread_mode_t mode=AFE_H44_SPREAD_WIDE;
    if(ctx->voicing_rng && ctx->section_role){
        float i4=N/4.0f,i2=N/2.0f,i34=N*3.0f/4.0f;
        afe_h44_spread_cell_role_t cell=(float)idx<i4?AFE_H44_SCELL_ESTABLISH
            :(float)idx<i2?AFE_H44_SCELL_DEVELOP
            :(float)idx<i34?AFE_H44_SCELL_LIFT:AFE_H44_SCELL_CADENCE;
        int end=(idx+1>=N)||plan->chords[idx+1].section_idx!=span->section_idx;
        mode=afe_h44_pick_spread_mode(harm_func(span->func),cell,
            section_fn(ctx->section_role[span->section_idx]),end,idx==N-1,ctx->voicing_rng);
    }
    return mode;
}
```

### 键盘宽度选择器的完整得分表

引擎文件 `core/src/render/afe_render_kb_wide_piano.c` 第 320–352 行。源码许可标识 `LicenseRef-Proprietary`。

```c
afe_h44_spread_mode_t afe_h44_pick_spread_mode(afe_h44_harm_func_t func, afe_h44_spread_cell_role_t cell_role,
                                     afe_h44_spread_section_func_t section_func,
                                     bool is_phrase_end, bool is_last, afe_h44_rng_t *rng)
{
    if (is_last || is_phrase_end) return AFE_H44_SPREAD_CLOSE;
    if (section_func == AFE_H44_SSEC_INTRO || section_func == AFE_H44_SSEC_OUTRO)
        return afe_h44_rng_next(rng) < 0.7f ? AFE_H44_SPREAD_CLOSE : AFE_H44_SPREAD_HALF_WIDE;

    /* scores 槽位序 = SpreadMode 枚举序：close / half_wide / wide / drop2_wide */
    float scores[4] = { 0, 2, 0, 0 };

    if (cell_role == AFE_H44_SCELL_ESTABLISH) scores[AFE_H44_SPREAD_HALF_WIDE] += 1;
    if (cell_role == AFE_H44_SCELL_DEVELOP) { scores[AFE_H44_SPREAD_HALF_WIDE] += 1; scores[AFE_H44_SPREAD_WIDE] += 1; }
    if (cell_role == AFE_H44_SCELL_LIFT) { scores[AFE_H44_SPREAD_WIDE] += 3; scores[AFE_H44_SPREAD_DROP2_WIDE] += 1; }
    if (cell_role == AFE_H44_SCELL_CADENCE) { scores[AFE_H44_SPREAD_HALF_WIDE] += 1; scores[AFE_H44_SPREAD_CLOSE] += 2; }

    if (func == AFE_H44_HFUNC_T) scores[AFE_H44_SPREAD_HALF_WIDE] += 1;
    if (func == AFE_H44_HFUNC_S) { scores[AFE_H44_SPREAD_HALF_WIDE] += 1; scores[AFE_H44_SPREAD_WIDE] += 1; }
    if (func == AFE_H44_HFUNC_D) { scores[AFE_H44_SPREAD_WIDE] += 2; scores[AFE_H44_SPREAD_DROP2_WIDE] += 2; }

    if (section_func == AFE_H44_SSEC_PRECHORUS) { scores[AFE_H44_SPREAD_WIDE] += 1; scores[AFE_H44_SPREAD_DROP2_WIDE] += 1; }
    if (section_func == AFE_H44_SSEC_CHORUS) scores[AFE_H44_SPREAD_WIDE] += 2;
    if (section_func == AFE_H44_SSEC_BRIDGE) { scores[AFE_H44_SPREAD_DROP2_WIDE] += 3; scores[AFE_H44_SPREAD_WIDE] += 1; }
    if (section_func == AFE_H44_SSEC_VERSE) scores[AFE_H44_SPREAD_HALF_WIDE] += 1;

    float max = scores[0];
    for (int i = 1; i < 4; i++) if (scores[i] > max) max = scores[i];
    afe_h44_spread_mode_t top[4];
    int top_n = 0;
    for (int i = 0; i < 4; i++) if (scores[i] == max) top[top_n++] = (afe_h44_spread_mode_t)i;
    if (top_n == 1) return top[0];
    return top[afe_h44_rng_pick_index(rng, top_n)];
}
```

### 生成 full、shell 并应用乐器范围和上界

引擎文件 `core/src/render/afe_render_accomp.c` 第 1137–1171 行。源码许可标识 `LicenseRef-Proprietary`。

```c
static void accomp_build_keyboard(const afe_h44_chord_span_t *span,
    const afe_h44_accomp_context_t *ctx,afe_h44_sp_accompaniment_t *sp,int idx,
    int range_lo,int range_hi,int comp_floor,int include_root,int generic_source,
    int bass_midi,afe_h44_spread_mode_t spread,
    const afe_h44_wide_piano_voicing_t *prev,afe_h44_wide_piano_voicing_t *wide)
{
    afe_h44_chord_role_pcs_t roles;
    chord_type_role_pcs(span->root_pc,span->chord_type,span->quality,&roles);
    int color=roles.has[AFE_H44_VROLE_NINTH]||roles.has[AFE_H44_VROLE_ELEVENTH]
        ||roles.has[AFE_H44_VROLE_THIRTEENTH]||roles.has[AFE_H44_VROLE_COLOR];
    int filt[MAXV];
    for(int pass=0;pass<2;++pass){
        int full=pass==1;
        afe_h44_wide_piano_options_t opt={include_root!=0,
            full&&color?2:0,full?spread:AFE_H44_SPREAD_CLOSE};
        afe_h44_build_wide_piano_voicing(span->root_pc,span->chord_type,bass_midi,
            &opt,prev,&roles,wide);
        int fn=0;
        for(int i=0;i<wide->n&&fn<MAXV;++i)
            if(wide->notes[i].midi>=range_lo&&wide->notes[i].midi<=range_hi)
                filt[fn++]=wide->notes[i].midi;
        int *voiced=full?sp->s_voiced[idx]:sp->s_shell[idx];
        int count;
        if(generic_source)count=cf_wide_clamp(filt,fn,ctx->melody_floor_midi,
            comp_floor,voiced,full?sp->generic_tags[idx].full:sp->generic_tags[idx].shell,wide);
        else if(ctx->melody_floor_midi<0){
            count=fn;for(int i=0;i<fn;++i)voiced[i]=filt[i];
        }else count=afe_h44_yield_under_melody(filt,fn,ctx->melody_floor_midi,comp_floor,voiced);
        if(full){
            sp->s_voiced_n[idx]=count;
            if(!generic_source){sp->s_air_n[idx]=fn;
                for(int i=0;i<fn;++i)sp->s_air[idx][i]=filt[i];}
        }else sp->s_shell_n[idx]=count;
    }
}
```

### 钢琴宽排列的声部顺序、去重、Drop 与八度校正

引擎文件 `core/src/render/afe_render_kb_wide_piano.c` 第 196–309 行。源码许可标识 `LicenseRef-Proprietary`。

```c
void afe_h44_build_wide_piano_voicing(int root_pc, const char *chord_type, int bass_midi,
                                 const afe_h44_wide_piano_options_t *options,
                                 const afe_h44_wide_piano_voicing_t *prev,
                                 const afe_h44_chord_role_pcs_t *role_pcs_override,
                                 afe_h44_wide_piano_voicing_t *out)
{
    afe_h44_chord_role_pcs_t pcs_storage;
    const afe_h44_chord_role_pcs_t *pcs = role_pcs_override;
    if (!pcs) { afe_h44_get_chord_role_pcs(root_pc, chord_type, &pcs_storage); pcs = &pcs_storage; }

    afe_h44_spread_mode_t mode = options->spread_mode;
    afe_h44_piano_voicing_note_t work[AFE_H44_WIDE_PIANO_MAX_NOTES];
    int wn = 0;

#define HAS(role) (pcs->has[role])
#define PC(role) (pcs->pc[role])
#define ADD(role_, lane_, hand_, midi_expr, vel_) do {            \
        int _m = (midi_expr);                                      \
        if (_m >= 0 && wn < AFE_H44_WIDE_PIANO_MAX_NOTES) {             \
            work[wn].midi = _m; work[wn].pc = WP12(_m);            \
            work[wn].role = (role_); work[wn].lane = (lane_);      \
            work[wn].hand = (hand_); work[wn].velocity = (vel_);   \
            wn++;                                                  \
        }                                                          \
    } while (0)

    /* ① lowOuter（结构）：root + 3rd（仅 mode != close） */
    if (mode != AFE_H44_SPREAD_CLOSE) {
        if (options->include_root_in_comp && HAS(AFE_H44_VROLE_ROOT))
            ADD(AFE_H44_VROLE_ROOT, AFE_H44_PVL_LOW_OUTER, AFE_H44_HAND_LH,
                nearest_midi_for_pc(PC(AFE_H44_VROLE_ROOT), LO_LO, LO_LO + 7,
                                    prev_anchor(prev, AFE_H44_PVL_LOW_OUTER, AFE_H44_VROLE_ROOT, LO_LO + 3)), 58);
        if (HAS(AFE_H44_VROLE_THIRD))
            ADD(AFE_H44_VROLE_THIRD, AFE_H44_PVL_LOW_OUTER, AFE_H44_HAND_LH,
                nearest_midi_for_pc(PC(AFE_H44_VROLE_THIRD), LO_LO + 2, LO_HI,
                                    prev_anchor(prev, AFE_H44_PVL_LOW_OUTER, AFE_H44_VROLE_THIRD, LO_LO + 6)), 54);
    }
    /* ② inner cluster（色彩）：5/7/root-double/9/color */
    if (HAS(AFE_H44_VROLE_FIFTH))
        ADD(AFE_H44_VROLE_FIFTH, AFE_H44_PVL_INNER_LOW, AFE_H44_HAND_RH,
            nearest_midi_for_pc(PC(AFE_H44_VROLE_FIFTH), IL_LO, IL_HI,
                                prev_anchor(prev, AFE_H44_PVL_INNER_LOW, AFE_H44_VROLE_FIFTH, IL_LO + 2)), 48);
    if (HAS(AFE_H44_VROLE_SEVENTH))
        ADD(AFE_H44_VROLE_SEVENTH, AFE_H44_PVL_INNER_MID, AFE_H44_HAND_RH,
            nearest_midi_for_pc(PC(AFE_H44_VROLE_SEVENTH), IM_LO, IM_HI,
                                prev_anchor(prev, AFE_H44_PVL_INNER_MID, AFE_H44_VROLE_SEVENTH, IM_LO + 2)), 46);
    if (mode != AFE_H44_SPREAD_CLOSE && options->color_level >= 1 && HAS(AFE_H44_VROLE_ROOT))
        ADD(AFE_H44_VROLE_DOUBLING, AFE_H44_PVL_INNER_MID, AFE_H44_HAND_RH,
            nearest_midi_for_pc(PC(AFE_H44_VROLE_ROOT), IM_LO + 1, IM_HI,
                                prev_anchor(prev, AFE_H44_PVL_INNER_MID, AFE_H44_VROLE_DOUBLING, IM_LO + 3)), 42);
    if (options->color_level >= 1 && HAS(AFE_H44_VROLE_NINTH))
        ADD(AFE_H44_VROLE_NINTH, AFE_H44_PVL_INNER_HIGH, AFE_H44_HAND_RH,
            nearest_midi_for_pc(PC(AFE_H44_VROLE_NINTH), IH_LO, IH_HI,
                                prev_anchor(prev, AFE_H44_PVL_INNER_HIGH, AFE_H44_VROLE_NINTH, IH_LO + 2)), 40);
    else if (HAS(AFE_H44_VROLE_THIRD))
        ADD(AFE_H44_VROLE_THIRD, AFE_H44_PVL_INNER_HIGH, AFE_H44_HAND_RH,
            nearest_midi_for_pc(PC(AFE_H44_VROLE_THIRD), IH_LO, IH_HI,
                                prev_anchor(prev, AFE_H44_PVL_INNER_HIGH, AFE_H44_VROLE_THIRD, IH_LO + 2)), 40);
    if (mode != AFE_H44_SPREAD_CLOSE && options->color_level >= 2) {
        int ext_pc = -1;
        if (HAS(AFE_H44_VROLE_THIRTEENTH)) ext_pc = PC(AFE_H44_VROLE_THIRTEENTH);
        else if (HAS(AFE_H44_VROLE_SIXTH)) ext_pc = PC(AFE_H44_VROLE_SIXTH);
        else if (HAS(AFE_H44_VROLE_ELEVENTH)) ext_pc = PC(AFE_H44_VROLE_ELEVENTH);
        else if (HAS(AFE_H44_VROLE_COLOR)) ext_pc = PC(AFE_H44_VROLE_COLOR);
        if (ext_pc >= 0)
            ADD(AFE_H44_VROLE_THIRTEENTH, AFE_H44_PVL_INNER_HIGH, AFE_H44_HAND_RH,
                nearest_midi_for_pc(ext_pc, IH_LO + 1, IH_HI,
                                    prev_anchor(prev, AFE_H44_PVL_INNER_HIGH, AFE_H44_VROLE_THIRTEENTH, IH_LO + 3)), 38);
    }
    /* ③ upperOuter（air voice）：5/root 高八度 —— wide / drop2_wide */
    if (mode == AFE_H44_SPREAD_WIDE || mode == AFE_H44_SPREAD_DROP2_WIDE) {
        if (HAS(AFE_H44_VROLE_FIFTH))
            ADD(AFE_H44_VROLE_FIFTH, AFE_H44_PVL_UPPER_OUTER, AFE_H44_HAND_RH,
                nearest_midi_for_pc(PC(AFE_H44_VROLE_FIFTH), UO_LO, UO_HI,
                                    prev_anchor(prev, AFE_H44_PVL_UPPER_OUTER, AFE_H44_VROLE_FIFTH, UO_LO + 2)), 38);
        if (options->color_level >= 2 && HAS(AFE_H44_VROLE_ROOT))
            ADD(AFE_H44_VROLE_ROOT, AFE_H44_PVL_UPPER_OUTER, AFE_H44_HAND_RH,
                nearest_midi_for_pc(PC(AFE_H44_VROLE_ROOT), UO_LO + 3, UO_HI,
                                    prev_anchor(prev, AFE_H44_PVL_UPPER_OUTER, AFE_H44_VROLE_ROOT, UO_LO + 6)), 34);
    }

    /* 排序去重（稳定 sort by midi，首见 midi 保留） */
    sort_notes(work, wn);
    afe_h44_piano_voicing_note_t dedup[AFE_H44_WIDE_PIANO_MAX_NOTES];
    int dn = 0;
    for (int i = 0; i < wn; i++) {
        bool seen = false;
        for (int j = 0; j < dn; j++) if (dedup[j].midi == work[i].midi) { seen = true; break; }
        if (seen) continue;
        dedup[dn++] = work[i];
    }

    /* 后置校正：drop2 → muddy → span 压缩 */
    if (mode == AFE_H44_SPREAD_DROP2_WIDE && dn >= 4) {
        sort_notes(dedup, dn); /* asc */
        int i2 = dn - 2;
        int dropped = dedup[i2].midi - 12;
        if (dropped > bass_midi + 4 && dropped >= 33) {
            dedup[i2].midi = dropped;
            dedup[i2].pc = WP12(dropped);
            sort_notes(dedup, dn);
        }
    }
    sanitize_muddy_voices(dedup, dn, bass_midi);
    compress_voicing_span(dedup, dn, VOICING_MAX_TOTAL_SPAN);

    out->n = dn;
    out->spread_mode = mode;
    for (int i = 0; i < dn; i++) out->notes[i] = dedup[i];

#undef HAS
#undef PC
#undef ADD
}
```

### 通用成员装配和密度裁剪

引擎文件 `core/src/render/afe_render_kb_voicing_styles.c` 第 81–147 行。源码许可标识 `LicenseRef-Proprietary`。

```c
int afe_h44_assemble_voicing(const char *chord_type, int root_pc, const afe_h44_voicing_style_t *style, int *out)
{
    int8_t iv[7];
    int niv = afe_h44_chord_type_intervals(chord_type, iv);
    int pcs[16], n = 0;
    for (int i = 0; i < niv; i++) {
        int pc = VM12(root_pc + iv[i]);
        if (!contains_pc(pcs, n, pc)) pcs[n++] = pc;
    }
    /* ② addColorOnTriad: 补 9 */
    if (style->add_color_on_triad) {
        int ninth = VM12(root_pc + 2);
        if (!contains_pc(pcs, n, ninth) && n <= 4) pcs[n++] = ninth;
    }
    /* ③ 成对小二度撞音消解 */
    int changed = 1;
    while (changed) {
        changed = 0;
        for (int i = 0; i < n && !changed; i++) {
            for (int j = i + 1; j < n; j++) {
                int a = pcs[i], b = pcs[j];
                int dist = VM12(a - b) < VM12(b - a) ? VM12(a - b) : VM12(b - a);
                if (dist != 1) continue;
                int drop = resolve_clash(a, b, chord_type, root_pc);
                if (drop >= 0) {
                    int m = 0;
                    for (int k = 0; k < n; k++) if (pcs[k] != drop) pcs[m++] = pcs[k];
                    n = m;
                    changed = 1;
                    break;
                }
            }
        }
    }
    /* ④ rootPolicy omit */
    if (style->root_policy == AFE_H44_ROOTP_OMIT && n > 1) {
        int m = 0;
        for (int k = 0; k < n; k++) if (pcs[k] != root_pc) pcs[m++] = pcs[k];
        n = m;
    }
    /* ⑤ 超 density 按优先级丢 */
    if (n > style->density) {
        const afe_h44_chord_interval_aesthetic_t *table = afe_h44_chord_voicing_aesthetics(chord_type);
        int ident[12];
        chord_identity_intervals(chord_type, ident);
        float prio[16];
        for (int i = 0; i < n; i++) {
            int ivv = VM12(pcs[i] - root_pc);
            prio[i] = drop_priority(table[ivv].role, table[ivv].tension_level, ident[ivv]);
        }
        /* 稳定排序 by priority desc（TS sort 不稳定，但 slice 前 density 个；这里逐位需稳定→保留 pcs 序）。
         * TS: scored.sort((x,y)=>y.priority-x.priority) 后 slice(density)。V8 sort 稳定 → 同 priority 保原序。 */
        for (int i = 1; i < n; i++) {
            int vp = pcs[i];
            float vpr = prio[i];
            int j = i - 1;
            while (j >= 0 && prio[j] < vpr) { pcs[j + 1] = pcs[j]; prio[j + 1] = prio[j]; j--; }
            pcs[j + 1] = vp;
            prio[j + 1] = vpr;
        }
        n = style->density;
    }
    /* sort 升序 */
    for (int i = 1; i < n; i++) { int v = pcs[i], j = i - 1; while (j >= 0 && pcs[j] > v) { pcs[j + 1] = pcs[j]; j--; } pcs[j + 1] = v; }
    for (int i = 0; i < n; i++) out[i] = pcs[i];
    return n;
}
```

### 通用模式下降八度的准入规则

引擎文件 `core/src/render/afe_render_kb_voicing_styles.c` 第 150–192 行。源码许可标识 `LicenseRef-Proprietary`。

```c
#define ARR_BASS_SAFETY 4
#define ARR_ABS_FLOOR 33
#define MUDDY_M2_BELOW 64
#define MUDDY_M2_GAP_BELOW 50

static int has_muddy(const int *midis, int n, int bass_midi)
{
    if (n < 2) return 0;
    int b9 = VM12(VM12(bass_midi) + 1);
    for (int i = 0; i < n; i++) {
        int iv = midis[i] - bass_midi;
        if (iv < 8 || iv > 25) continue;
        if (VM12(midis[i]) == b9 && (iv == 13 || iv == 25)) return 1;
    }
    for (int i = 1; i < n; i++) {
        int gap = midis[i] - midis[i - 1];
        int lower = midis[i - 1];
        if (gap == 1 && lower < MUDDY_M2_BELOW) return 1;
        if (gap == 2 && lower < MUDDY_M2_GAP_BELOW) return 1;
    }
    return 0;
}

static void sort_int(int *a, int n)
{
    for (int i = 1; i < n; i++) { int v = a[i], j = i - 1; while (j >= 0 && a[j] > v) { a[j + 1] = a[j]; j--; } a[j + 1] = v; }
}

/* tryDrop：把 idx 声部下移八度，越界/muddy → 返回 0（失败），否则填 out 升序返回 1。 */
static int try_drop(const int *sorted, int n, int idx, int bass_midi, int has_bass, int *out)
{
    if (idx < 0 || idx >= n) return 0;
    int dropped = sorted[idx] - 12;
    int safety = has_bass ? bass_midi + ARR_BASS_SAFETY : ARR_ABS_FLOOR;
    if (dropped < safety || dropped < ARR_ABS_FLOOR) return 0;
    int tmp[16];
    for (int i = 0; i < n; i++) tmp[i] = sorted[i];
    tmp[idx] = dropped;
    sort_int(tmp, n);
    if (has_bass && has_muddy(tmp, n, bass_midi)) return 0;
    for (int i = 0; i < n; i++) out[i] = tmp[i];
    return 1;
}
```

### Close、Drop 2、Drop 3、Spread 的实际转换

引擎文件 `core/src/render/afe_render_kb_voicing_styles.c` 第 194–230 行。源码许可标识 `LicenseRef-Proprietary`。

```c
int afe_h44_apply_arrangement(const int *midis, int n, afe_h44_arrangement_mode_t mode,
                         int bass_midi, int has_bass, int *out)
{
    int sorted[16];
    for (int i = 0; i < n; i++) sorted[i] = midis[i];
    sort_int(sorted, n);
    if (mode == AFE_H44_ARR_CLOSE || n < 3) {
        for (int i = 0; i < n; i++) out[i] = sorted[i];
        return n;
    }
    int tmp[16];
    if (mode == AFE_H44_ARR_DROP2) {
        if (try_drop(sorted, n, n - 2, bass_midi, has_bass, tmp)) { for (int i = 0; i < n; i++) out[i] = tmp[i]; return n; }
        for (int i = 0; i < n; i++) out[i] = sorted[i];
        return n;
    }
    if (mode == AFE_H44_ARR_DROP3) {
        if (n >= 4 && try_drop(sorted, n, n - 3, bass_midi, has_bass, tmp)) { for (int i = 0; i < n; i++) out[i] = tmp[i]; return n; }
        for (int i = 0; i < n; i++) out[i] = sorted[i];
        return n;
    }
    /* spread */
    if (n < 4) {
        if (try_drop(sorted, n, n - 2, bass_midi, has_bass, tmp)) { for (int i = 0; i < n; i++) out[i] = tmp[i]; return n; }
        for (int i = 0; i < n; i++) out[i] = sorted[i];
        return n;
    }
    int fourth_from_top = sorted[n - 4];
    int after2[16];
    if (!try_drop(sorted, n, n - 2, bass_midi, has_bass, after2)) { for (int i = 0; i < n; i++) out[i] = sorted[i]; return n; }
    int idx4 = -1;
    for (int i = 0; i < n; i++) if (after2[i] == fourth_from_top) { idx4 = i; break; }
    if (idx4 < 0) { for (int i = 0; i < n; i++) out[i] = after2[i]; return n; }
    if (try_drop(after2, n, idx4, bass_midi, has_bass, tmp)) { for (int i = 0; i < n; i++) out[i] = tmp[i]; return n; }
    for (int i = 0; i < n; i++) out[i] = after2[i];
    return n;
}
```

### 通用八度搜索的评分类目和权重

引擎文件 `core/src/render/afe_render_voicing_placement.c` 第 46–132 行。源码许可标识 `LicenseRef-Proprietary`。

```c
static float eval_cost(place_ctx_t *c)
{
    int sorted[8];
    for (int i = 0; i < c->n; i++) sorted[i] = c->cur[i];
    sort_int(sorted, c->n);
    int bottom = sorted[0], top = sorted[c->n - 1];
    int gap = bottom - c->bass;
    if (!afe_h44_voicing_clears_bass(bottom, c->bass)) return -1; /* 硬约束 */
    if (!c->prepared) {
        const afe_h44_chord_interval_aesthetic_t *a = afe_h44_chord_voicing_aesthetics(c->ct);
        for (int i = 0; i < c->n; ++i)
            c->reg[i] = (unsigned char)a[VP12(c->pcs[i] - c->root)].reg;
        if (c->prev_n > 0) {
            c->prev_top = c->prev[0];
            for (int p = 1; p < c->prev_n; ++p)
                if (c->prev[p] > c->prev_top) c->prev_top = c->prev[p];
        }
        if (c->prev_n >= 2 && c->n >= 2) {
            for (int p = 0; p < c->prev_n; ++p) c->prev_sorted[p] = c->prev[p];
            sort_int(c->prev_sorted, c->prev_n);
        }
        c->bass_ninth_pc = VP12(VP12(c->bass) + 1);
        c->prepared = 1;
    }
    float cost = 0;
    /* 1. bass gap */
    cost += fabsf((float)(gap - GAP_TARGET)) * 2;
    if (gap > GAP_MAX_SOFT) cost += (gap - GAP_MAX_SOFT) * 3;
    /* 2. 偏好音区 */
    for (int i = 0; i < c->n; i++) {
        afe_h44_register_hint_t reg = (afe_h44_register_hint_t)c->reg[i];
        int m = c->cur[i];
        if (reg == AFE_H44_REG_LOW && m > 64) cost += (m - 64) * 0.5f;
        if (reg == AFE_H44_REG_HIGH && m < 62) cost += (62 - m) * 0.5f;
    }
    /* 3. 声部进行 + 顶音连续 */
    if (c->prev_n > 0) {
        for (int i = 0; i < c->n; i++) {
            int m = sorted[i], min_dist = 1 << 30;
            for (int p = 0; p < c->prev_n; p++) { int d = abs(m - c->prev[p]); if (d < min_dist) min_dist = d; }
            cost += min_dist * 1.2f;
        }
        int curr_top = sorted[c->n - 1];
        int top_jump = abs(curr_top - c->prev_top);
        if (top_jump > 5) cost += (top_jump - 5) * 20;
    }
    /* 3b. 平行 5/8 */
    if (c->prev_n >= 2 && c->n >= 2) {
        const int *ps = c->prev_sorted;
        for (int i = 0; i < c->n - 1 && i < c->prev_n - 1; i++) {
            int prev_iv = ps[i + 1] - ps[i];
            int curr_iv = sorted[i + 1] - sorted[i];
            if (prev_iv != curr_iv) continue;
            if (prev_iv != 7 && prev_iv != 12) continue;
            int dl = (sorted[i] > ps[i]) - (sorted[i] < ps[i]);
            int du = (sorted[i + 1] > ps[i + 1]) - (sorted[i + 1] < ps[i + 1]);
            if (dl == 0 || du == 0) continue;
            if (dl != du) continue;
            cost += prev_iv == 7 ? 25 : 30;
        }
    }
    /* 4. span */
    int span = top - bottom;
    if (span > SPAN_MAX) cost += (span - SPAN_MAX) * 2;
    /* 5. PIANO LIL */
    for (int i = 1; i < c->n; i++) {
        int dist = sorted[i] - sorted[i - 1], lower = sorted[i - 1];
        if (dist < 1) { cost += 100; continue; }
        if (dist == 1) cost += lower < 64 ? 40 : LIL_HIGH_M2_PENALTY;
        else if (dist == 2) cost += lower < 55 ? 10 : 0;
    }
    /* 6. bass m9 cluster */
    int b9 = c->bass_ninth_pc;
    for (int i = 0; i < c->n; i++) {
        if (VP12(sorted[i]) != b9) continue;
        int iv = sorted[i] - c->bass;
        if (iv == 13) cost += 80;
        else if (iv == 25) cost += 20;
    }
    /* 记录 best */
    if (!c->has_best || cost < c->best_cost) {
        c->has_best = 1;
        c->best_cost = cost;
        for (int i = 0; i < c->n; i++) c->best_midi[i] = sorted[i];
    }
    return cost;
}
```

### Lo-fi 在同一函数内应用排列、声数、音域

引擎文件 `core/src/render/afe_render_accomp.c` 第 281–311 行。源码许可标识 `LicenseRef-Proprietary`。

```c
static int lofi_foundation_voicing(const afe_h44_chord_span_t *span,
                                   uint8_t family,
                                   const int *previous, int previous_n,
                                   int include_root, int maximum,
                                   int low, int high, int *out)
{
    if (maximum < 2) maximum = 2;
    if (maximum > MAXV) maximum = MAXV;
    int density = family == AFE_LOFI_VOICING_ROOTLESS_GUIDE
                  ? (maximum < 3 ? maximum : 3) : maximum;
    afe_h44_voicing_style_t pref = {
        include_root ? AFE_H44_ROOTP_INCLUDE : AFE_H44_ROOTP_OMIT,
        density,
        family == AFE_LOFI_VOICING_ROOTLESS_GUIDE,
    };
    int pcs[MAXV], placed[MAXV], arranged[MAXV], folded[MAXV];
    int pn = afe_h44_assemble_voicing(span->chord_type, span->root_pc, &pref, pcs);
    int bass_midi = nominal_bass_midi(span->root_pc);
    int vn = afe_h44_place_voicing_midi(pcs, pn,
                previous_n > 0 ? previous : NULL, previous_n,
                bass_midi, span->chord_type, span->root_pc, placed);
    if (family == AFE_LOFI_VOICING_DROP2)
        vn = afe_h44_apply_arrangement(placed, vn, AFE_H44_ARR_DROP2,
                                       bass_midi, 1, arranged);
    else
        for (int i = 0; i < vn; ++i) arranged[i] = placed[i];
    int fn = fold_to_range(arranged, vn, low, high, folded);
    fn = trim_to_center(folded, fn, maximum, low, high);
    for (int i = 0; i < fn; ++i) out[i] = folded[i];
    return fn;
}
```

### Pianosong 的稳定音与三声部资格

引擎文件 `core/src/arranger/afe_piano_flow.c` 第 186–268 行。源码许可标识 `GPL-3.0-only`。

```c
int afe_piano_flow_candidates(const afe_piano_flow_args_t *a, const afe_acgs_plan_t *p,
                      uint16_t si, const uint8_t previous[3], int have_previous,
                      const afe_piano_flow_register_t *r,
                      afe_piano_flow_candidate_t out[8])
{
    const afe_acgs_span_t *s = &p->spans[si];
    const uint16_t allowed = flow_pc_mask(a->harmony->chords[si].tension.stable,a->harmony->chords[si].tension.stable_n);
    const uint16_t extensions=flow_extension_mask(a,&a->harmony->chords[si],r);
    const uint16_t required = afe_piano_flow_identity_mask(&a->harmony->chords[si]);
    uint8_t choice[3][4] = {{0}}, count[3] = {0}, target[3];
    if (s->comp.floor_midi < 48 || s->comp.ceiling_midi > 72 ||
        s->comp.floor_midi > s->comp.ceiling_midi) return AFE_PIANO_FLOW_E_ROUTE;
    /* Noncore and partial coverage keep the original conservative permit.
     * A few observed notes do not certify the unobserved part of a span. */
    int ceiling=s->comp.ceiling_midi;
    if (r->evidence==AFE_PIANO_REGISTER_PLANNED_UNKNOWN && ceiling>60)ceiling=60;
    if (s->comp.floor_midi>ceiling)return AFE_PIANO_FLOW_E_ROUTE;
    int top = (int)r->center - 5;
    if (top < s->comp.floor_midi) top = s->comp.floor_midi;
    if (top > ceiling) top = ceiling;
    for (uint8_t v = 0; v < 3; ++v) {
        int center = top - 5*(2-v);
        if (center < s->comp.floor_midi) center = s->comp.floor_midi;
        target[v] = (uint8_t)center;
        /* Without a complete actual melody window, retain the established
         * register ordering as well as its permit. A theme-relative ranking
         * can otherwise move a colour tone into a sustained inner voice. */
        if (r->evidence==AFE_PIANO_REGISTER_PLANNED_UNKNOWN) {
            center=have_previous ? previous[v] : 49+4*v;
            target[v]=(uint8_t)(v==0 ? 49 : v==1 ? 54 : 58);
        }
        for (int m = s->comp.floor_midi; m <= ceiling; ++m) {
            if (!((allowed | (m>=55 ? extensions : 0u)) & (1u << (m % 12)))) continue;
            int rank = distance(m,center);
            if (r->evidence!=AFE_PIANO_REGISTER_PLANNED_UNKNOWN)
                rank=4*rank+(have_previous ? distance(m,previous[v]) : 0);
            uint8_t pos = 0;
            while (pos < count[v]) {
                int old = distance(choice[v][pos],center);
                if (r->evidence!=AFE_PIANO_REGISTER_PLANNED_UNKNOWN)
                    old=4*old+(have_previous ? distance(choice[v][pos],previous[v]) : 0);
                if (old > rank) break;
                ++pos;
            }
            if (pos >= 4) continue;
            if (count[v] < 4) ++count[v];
            for (int k = count[v]-1; k > pos; --k) choice[v][k] = choice[v][k-1];
            choice[v][pos] = (uint8_t)m;
        }
    }
    int n = 0;
    for (uint8_t i=0;i<count[0];++i) for (uint8_t j=0;j<count[1];++j)
    for (uint8_t k=0;k<count[2];++k) {
        const uint8_t x=choice[0][i], y=choice[1][j], z=choice[2][k];
        if (!(x < y && y < z) || x%12==y%12 || x%12==z%12 || y%12==z%12) continue;
        const uint16_t pcs=(uint16_t)((1u<<(x%12))|(1u<<(y%12))|(1u<<(z%12)));
        if((pcs&required)!=required)continue;
        int32_t score = distance(x,target[0])+distance(y,target[1])+distance(z,target[2]);
        if (r->evidence!=AFE_PIANO_REGISTER_PLANNED_UNKNOWN) score*=4;
        /* With three voices in 48..72, both spans' soft costs and transition
         * total less than 4096. Conditional sustained-risk therefore wins
         * before register preference; final event overlap is checked later. */
        score += 4096 * (((r->sustain_risk_mask >> (x-48)) & 1u)
                      + ((r->sustain_risk_mask >> (y-48)) & 1u)
                      + ((r->sustain_risk_mask >> (z-48)) & 1u));
        if (r->evidence!=AFE_PIANO_REGISTER_PLANNED_UNKNOWN && z-x > 12) score += 2*(z-x-12);
        if (r->evidence == AFE_PIANO_REGISTER_LOCAL_KNOWN) {
            if ((int)r->high-x > 24) score += 2*((int)r->high-x-24);
            if (z > (int)r->low-3) score += 4*(z-((int)r->low-3));
        }
        if (have_previous) for (uint8_t v=0;v<3;++v) {
            const int m = v==0 ? x : v==1 ? y : z;
            score += distance(m, previous[v]) *
                (r->evidence==AFE_PIANO_REGISTER_PLANNED_UNKNOWN ? 3 : 1);
        }
        int pos=0; while (pos<n && out[pos].fit_score<=score) ++pos;
        if (pos>=8) continue;
        if (n<8) ++n;
        for (int q=n-1;q>pos;--q) out[q]=out[q-1];
        out[pos]=(afe_piano_flow_candidate_t){{x,y,z},1,score};
    }
    return n ? n : AFE_PIANO_FLOW_E_ROUTE;
}
```

### R&B 四度滚奏织体取用既有声部

引擎文件 `core/src/render/afe_render_texture_chord.c` 第 250–269 行。源码许可标识 `LicenseRef-Proprietary`。

```c
    } else if (!strcmp(tc, "RnB_Quartal_Breath_Roll")) {
        int bottom = cm[0], topColor = cm[cm_n - 1];
        int inner_start = 1, inner_n = (cm_n > 2) ? (cm_n - 2) : 0;
        /* roll = Array.from(new Set([...inner, topColor])).sort 升序：cm 已升序 → combined 升序 → 去相邻重复。 */
        int comb[AFE_H44_TEX_CHORD_MAX_VOICES + 1], comb_n = 0;
        for (int i = 0; i < inner_n && comb_n < (int)(sizeof(comb) / sizeof(comb[0])); i++) comb[comb_n++] = cm[inner_start + i];
        if (comb_n < (int)(sizeof(comb) / sizeof(comb[0]))) comb[comb_n++] = topColor;
        for (int i = 1; i < comb_n; i++) { int v = comb[i], j = i - 1; while (j >= 0 && comb[j] > v) { comb[j + 1] = comb[j]; j--; } comb[j + 1] = v; }
        int roll[AFE_H44_TEX_CHORD_MAX_VOICES + 1], roll_n = 0;
        for (int i = 0; i < comb_n; i++) if (roll_n == 0 || roll[roll_n - 1] != comb[i]) roll[roll_n++] = comb[i];
        push_two(&c, bottom, topColor, 0.0f, 0.72f, 0.33f);
        for (int i = 0; i < roll_n; i++)
            push_one(&c, roll[i], (i < 2) ? (0.045f + i * 0.030f) : (0.18f + (i - 2) * 0.075f), 0.92f, 0.32f + i * 0.025f);
        if (dur > 1.55f) push_two(&c, bottom, topColor, 1.48f, 0.74f, 0.35f);
        if (dur > 2.45f && roll_n > 0) {                                                     /* roll.reverse().slice(0,3) */
            int lim = roll_n < 3 ? roll_n : 3;
            for (int i = 0; i < lim; i++)
                push_one(&c, roll[roll_n - 1 - i], 2.36f + i * 0.11f, 0.44f, 0.28f - i * 0.02f);
        }
    }
```
