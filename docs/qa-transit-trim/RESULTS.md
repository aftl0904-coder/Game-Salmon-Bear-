# transit-trim (+ APPEND #1) RESULTS

- fails: 0
- 8→9 = **電視搶答節目**（playable；reuse `goldfishQuiz` + quiz-mall bank）
- auto 剩：umbrella / kite / ferry / stealth
- medal id 仍係 `coffee-tray`（gallery 槽位不變；文案改為電視搶答）
- 題庫：普通→難→地產；禁按揭／買樓／睇樓／供款／供樓；`excludeStage6` 唔重複第6關已出題
- 教學頁／評級／略過：有；美術：簡易 TV bezel（之後換 Manus）

## Evidence

- `docs/qa-transit-trim/tv-quiz-tutorial.png`
- `docs/qa-transit-trim/tv-quiz-play.png`
- `docs/qa-transit-trim/tv-quiz-2p.png`
- `docs/qa-transit-trim/results.json`
- `/opt/cursor/artifacts/transit-trim-tv-quiz-*.png`

## Routing

| leg | id | mode |
|-----|-----|------|
| 1→2 | bike-climb | playable |
| 2→3 | umbrella | auto |
| 3→4 | kite | auto |
| 4→5 | ferry | auto |
| 5→6 | memory-pics | playable |
| 6→7 | cage-chase | BikeScene |
| 7→8 | stealth | auto |
| 8→9 | coffee-tray → 電視搶答 | **playable quiz** |
| 9→10 | photo | playable |

`coffeeTrayGame` 仍留喺 `transitMinigames.ts` 但 TransitScene 唔再叫。
