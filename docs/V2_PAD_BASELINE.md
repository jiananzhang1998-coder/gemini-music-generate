# V2 Pad 对照档案

此档案保存退役原型的行为，供新 Pad 独立完成后复现、同条件比较。所有通道号与 Program 均从 0 计数，时间基准为 480 PPQN。

## 入场与和声

V2 提供 Off、On、Auto 三档。On 覆盖全部和弦。Auto 在 Jazz Swing、Jazz Bossa 与 Piano Cantabile 中仅对至少 32 小节且当前槽能量 ≥ 0.85 的和弦开启。其余律动默认开启。在至少 12 小节的 Pop 中跳过前 4 小节，在 Cinematic 中跳过前 2 小节。

每个和弦从导音列表及第三个和弦音程（缺省为纯五度）取前三项，在 MIDI 55–71 内为各音级找最接近上一组平均音高的八度，首次以 MIDI 64 为中心。去重后可能少于三音。休止时清空上一组状态。

## MIDI 与浏览器试听

| 项目 | V2 行为 |
|---|---|
| 起音与力度 | 和弦起点齐奏。力度取 36 + 18 × 槽能量，限制在 34–56。 |
| 松键 | 下一和弦在下一小节时提前 16 ticks 松键，否则提前 24 ticks。谱面时值至少一拍，随后经过同音重叠清理。 |
| 音色 | Lo-Fi、Bossa、R&B 慢板及直八 Pop 使用 PC 89，R&B Pocket 使用 91，Cantabile 使用 49，Jazz Swing、Pop Ballad、Cinematic 使用 48。 |
| 轨道 | 原型 Pad 使用 ch2。固件 CH-MAP v3 的 ch2 已分配给 COMP，Pad 预留 ch4。 |
| 通道设置 | CC7=62，CC10=74，CC73=78，CC74=48，CC91=60，CC93=28。 |
| 表情 | 每个和弦分成至少 4 段，长和弦约每八分音符一段。基线为 50 + 12 × 能量，峰值为 74 + 24 × 能量。用 sin(0.88πt + 0.12) 插值，末个 CC11 在门控终点前 8 ticks。 |
| 浏览器 | Pad 总线另有 310 Hz 高通、1150 Hz 低通，干声增益 0.40、混响发送增益 0.68。MIDI 文件只携带音符和控制事件。 |

## 后续对听

新设计定稿后，冻结相同的和声、段落、速度、调性、种子以及鼓、Bass 和 COMP。分别导出两条 Pad 的 MIDI，记录入场小节、同时发声数、最高与最低音、和弦边界松键和 CC11 范围。在同一音色宿主上分别听独奏与合奏，再对比 SAM5504 实板。两版均保留原始力度与控制器数据，试听时记录输出电平。

对照版本为 `gemini-music-generateV2demo` 提交 `8f6e54c`。来源为该版本的 `src/engine/arranger.ts`（`shouldPadPlayInChord`、`generatePadTrack`）、`clock.ts` 的十组 Program 与 Auto 配置，以及 `src/audio/AudioEngine.ts` 的 Pad 总线。文中参数只描述 V2。
