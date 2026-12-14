# art-wire-7 — 搵唔到 / wiring notes

## 搵唔到 wiring

| asset | path | note |
|-------|------|------|
| `stall-bg` | `public/art/mini2/stall-bg.jpg` | 檔案存在，但 `src/` 內 **冇** `stall-bg` key／引用。本 ticket **唔** 發明新 minigame 去接；留待之後專票。 |

## Missing title plates

| key | note |
|-----|------|
| `title-s8` … `title-s10` | `public/art/titles/` 只有 `title-s1`–`s7` + `title-tbc`。`showTitleSplash` 缺 texture → 即刻 `onDone`（唔 throw）。 |

## Wired（本票）

- Titles: `title-s{n}` splash + title card bg + `title-tbc` 待續卡
- Map: `marker-cleared` / `marker-locked` / `marker-next`
- Mall: `mall-signboard-wide`、`wet-floor-sign`、`mall-painting`、`mall-bench`、`mall-kiosk`、`mall-plant`
- Market: `lantern-string`、`food-cart`
- Stage 9: `cage-empty` ×2、`junk-pile` ×2（s6 後巷亦有 junk-pile ×2）
- Minigames: `quiz-podium`、`quiz-answer-board`、`camera-instant`、`polaroid-bears`、`salmon-whole`、`chef-knife`、`sashimi-plate`、`ing-*`
- Loading: `badge-frame-wood` + progressive light-up + `sparkle`

## QA

`QA_BASE_URL=http://127.0.0.1:<port>/ node scripts/qa/art-wire-7.mjs`
