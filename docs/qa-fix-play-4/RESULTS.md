# fix-play-4 QA

## 1. 舉旗教學撳唔到（root cause）

**已確認事實**
- `UIScene` 疊喺 `play` 上面；戰鬥掣 depth `UI+400`，舊 party tutorial 只有 `UI+280`。
- `Scale.NONE` + `fitCanvas` CSS letterbox 時，Phaser 曾經用 CSS px 當 buffer px（修咗 `displaySize` sync）。
- HD `camera.setZoom(RENDER_SCALE=2)` 之下，`Container` 內 `setInteractive` 子物件 `hitTestPointer` 經常回傳空陣列（即使 world 座標已喺掣上面）。

**修復**
- `showTutorial`：教學期間關 UIScene visible + `ui.input.enabled=false`。
- Party / flag howto：手動 CSS→`GAME_W×GAME_H` AABB 命中；depth `UI+560`。
- `fitCanvas.installFit`：同步 `game.scale.displaySize` + `refresh()`。
- 鍵盤：Enter＝略過（party）、Space／Z／Enter＝開始（party play / flag howto）。

**功能驗證（Playwright，844×390 touch）**
- tap ▶開始 → party 消失、出現「舉旗大賽・圖解」
- tap 圖解 ▶開始 → 出現「第 1 段」
- Desktop Space 同樣可過兩頁

## 2. 朋友跟隊

- `freeFriend` 唔再行去下一個 checkpoint；兩下 hop 後入 `followPals`。
- 跟喺 噗噗 後 28px，之後每隻 +24px；卡住／>200px 用 `friendWalk` + fade teleport。
- 面向：原圖向左 → `flipX` when moving right；企定跟玩家 facing。
- 動作：無 walk 幀 → 用 `sit`（唔用 wave）。

## 3. 噗噗腳陷地

- `petFeetLift = 6`；所有 grounded `setY` 經 `petStandOn(supportTop)`。
- Probe：stage 1/3/5 `petY = boyY - 6`。

## 畫面截圖

Headless WebGL 下第1關開場 cutscene「跳過」層蓋住畫布，自動截圖多數只有底條＋跳過掣。  
**功能路徑已用 evaluate／tap 驗證**；完整畫面需人手開手機／瀏覽器再截。

## tsc / validate / build

全部通過（見 CI／本地 `npm run build`）。
