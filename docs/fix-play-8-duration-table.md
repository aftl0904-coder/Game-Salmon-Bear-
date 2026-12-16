# fix-play-8 §1 — Minigame duration & 3-phase difficulty

Target per run: **110–130 s** (nominal **120 s** = `MG_TARGET_MS`).
Phases (elapsed): **0–40 s = easy** (baseline) · **40–80 s = mid** (+25%) · **80 s+ = hard** (+25% again from mid).
Helpers: `mgScale(base, elapsed)` / `mgInterval(baseMs, elapsed)` in `src/game/mgDifficulty.ts`.
2P uses the same totals / phase curve as 1P.

| # | Minigame | Original duration / counts | New (~120 s) | Easy constants | Mid (+25%) | Hard (+25% from mid) |
|---|----------|----------------------------|--------------|----------------|------------|----------------------|
| 1 | 扭蛋 gacha | ~short spin | count/time stretched in scene | spin baseline | — (UI paced) | — |
| 2 | 舉旗 flagRace | rounds **12** | rounds **40** | `flagWindowMs` base | window shrink via existing round curve + elapsed | same |
| 3 | 單車上斜 bikeClimb | `CLIMB_PER_SEG` **4** | **12** | mash baseline | — segment denser | — |
| 4 | 倒雞蛋仔 pourGame | rounds **3** | rounds **12** | pour band base | — | — |
| 5 | 撐傘 umbrella | short segments | `UMB_DURATION_MS = 120000` | fall `180+seg*40`, spawn gap `900-seg*80` | `mgScale` / `mgInterval` ×1.25 | ×1.5625 |
| 6 | 夜市揀燈籠 lantern | N `[4,6,8]` OUT `[2,3,4]` | N `[8,10,12]` OUT `[10,14,18]` | watch ms `[4000,3500,3000]` | denser outs by seg | denser |
| 7 | 放風箏 kite | birds `[4,7,10]` | `[24,32,40]` | `KITE_SPD[seg]`, spawn `700-seg*80` | `mgScale`/`mgInterval` | same |
| 8 | 斜板 tilt | ~fast 3 rounds | `roundMs = 40000` ×3 (~120 s) | layout r1 | r2 blocks 2–3 | r3 +2 traps |
| 9 | 渡海 ferry | gate / short | `FERRY_DURATION_MS = 120000` survival | gap/speed base | `mgInterval`/`mgScale` density+speed | same |
| 10 | 切刺身 sashimi | slices `[4,5,6]` | `[28,34,40]` | `SASHIMI_GAP` | tighter by seg | tighter |
| 11 | 砌回憶 memoryPics | `MEM_N` `[6,8,10]` | `[18,24,30]` | flip pace base | — | — |
| 12 | 會員搶答 goldfish | quiz pacing | longer answer windows (fix-play-7/8) | buzz/answer base | hard extras | hard extras |
| 13 | 追籠車 bike-cage | `CHASE_LENGTH` **9200**, OBS `[6,9,12]` | **24000**, OBS `[18,24,30]` | `SPEED=230` | denser OBS by seg | denser |
| 14 | 記住每個籠 memory | `CAGE_N` `[4,6,8]` | `[12,16,20]` | show time base | — | — |
| 15 | 避燈潛入 stealth | `STEALTH_CROSS` **4** | **12** | cone pace | — | — |
| 16 | 配方配對 recipe | slots `[3,4,5]` | `[6,8,10]` | hint count by seg | — | — |
| 17 | 電視搶答 coffee-tray | same quiz | same as goldfish | same | same | same |
| 18 | 夾公仔 claw | `CLAW_TIME_MS` **15s**, segs 15/12/10 | **40s**, segs **40/36/32** | belt speed base | faster segs | faster |
| 19 | 夾公仔（關卡） | same claw | same | same | same | same |
| 20 | 合照 photo | poses `[3,4,5]` | `[10,12,14]` | pose window | — | — |
| 21 | 搖蜜糖 shake | `BEATS_PER_SEG` **4** | **60** | beat interval | — | — |
| 22 | 睇火候 timing | rounds ~few, hard timeout **25s** | rounds **36**, timeout **~135s** | needle `0.55+…` | `mgScale` speed | `mgScale` |
| 23 | 踩單車 bike-ride | `LENGTH` **9000** | **24000** | `SPEED=230` | denser obstacles | denser |

## Placeholder art (PR note — Claude will swap when Gemini/豆包 arrives)

| Path | Used by | Fallback now |
|------|---------|--------------|
| `mini2/leaf.png` | umbrella | ellipse graphics / tinted rect |
| `mini2/branch.png` | umbrella | brown rect |
| `mini2/tilt-block.png` | tilt r2+ | rounded wood rect |
| `mini2/float-crate.png` | ferry | crate rect |
| `mini2/float-log.png` | ferry | log rect |
| `mini2/wave.png` | ferry | wave band |
| `boss/vacuum-boss-3f.png` | mall boss | existing scrubber sheet |
| `boss/wind-pillar.png` | mall wind cover | beige rectangle solids |

## Phase math

- Mid value = `base * 1.25`
- Hard value = `base * 1.25 * 1.25` (= `base * 1.5625`)
- Intervals shrink by the same factors via `mgInterval`.
