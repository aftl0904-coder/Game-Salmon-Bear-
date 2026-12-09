# fix-play-3 RESULTS

## 已確認事實
- `SHIELD_TURN_DELAY_MS` = 2000；背後一擊 stagger `think=600` 且重置轉身計時。
- 正面擋擊 tip =「繞去後面打！」；1P / 2P（琪寶寶）背後可打死（HP 6）。
- BuildingGuard 加 `blocks()`；GameScene `notifyMethodBlock` 涵蓋盾／櫃／鏡影／跳籠等。
- Gallery modal（iPhone 13 landscape）：panel 同 ◀返回▶ 喺 viewport 內（`navVisible`／`backVisible`）。
- `/guide/#c2-stage2` 補齊機關、四種敵人打法（含盾兵跳過頭頂打背）、Boss 馴獸師提示。

## 證據
- `docs/qa-fix-play-3/s7shield-behind-kill.gif`
- `docs/qa-fix-play-3/gallery-modal-landscape.png`
- `docs/qa-fix-play-3/guide-c2-stage2.png`
- `docs/qa-fix-play-3/results.json`（fails: 0）

## 估計
- 手機實機手感同 Playwright 打 damageEnemy 路徑一致；真機 swipe 節奏未喺此重跑。

## 未驗證
- 真機橫向圖集（證據為 Playwright iPhone 13 landscape emulated）。
- 大陸2 第7關全程人手通關。
