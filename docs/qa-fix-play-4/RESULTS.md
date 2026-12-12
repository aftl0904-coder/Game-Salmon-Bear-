# fix-play-4 QA / root cause

## 1. 舉旗教學撳唔到

### Root cause（PR）
1. **UIScene 疊層**：`UIScene` 喺 `play` 之上；戰鬥掣 depth `UI+400`，舊 party tutorial 只有 `UI+280`。即使 `setVisible(false)`，InputPlugin 仍可能活住。
2. **HD zoom + Container hitTest**：`RENDER_SCALE=2` 下，`Container` 內 `setInteractive` 子物件 `hitTestPointer` 經常回空。
3. **fitCanvas letterbox**：`Scale.NONE` + CSS 縮放時，未 sync `game.scale.displaySize` 會令 pointer 用錯座標系。

### Fix
- `showTutorial`：教學期間 `UIScene` visible=false 且 `ui.input.enabled=false`
- Party／flag howto：手動 CSS→`GAME_W×GAME_H` AABB；depth `UI+560`
- `fitCanvas.installFit`：sync `displaySize` + `refresh()`
- 鍵盤：Enter＝略過（party）；Space／Z／Enter＝開始

### 驗證
- 手機 844×390 touch：party ▶開始 → 圖解 → 第 1 段（`21`/`22`/`23`）
- 電腦 Space 兩頁都過（`24`/`25`/`26`）
- `showTutorial` 共用入口，stall／transit／claw／gacha／bike 一併受惠

## 2–3. 朋友跟隊＋面向
- 唔再行去下一個 checkpoint；跟噗噗後 28px，之後 +24px
- friends-hd **預設向右** → 行左 `flipX=true`；企定跟玩家 facing
- 無 walk 幀 → `sit`（唔用 wave／唔用 caged-idle）
- 證據：`27-friends-follow-right`（flip=false）、`28-friends-follow-left`（flip=true）、`30-friends-follow.gif`

## 4. 噗噗腳
- `petFeetLift = 12`；grounded 放置經 `petStandOn`
- Probe：stage 1／3／5 `petY = boyY - 12`
- 證據：`29-pupu-feet-s1` / `s3` / `s5`

## Commands
```
npx tsc --noEmit
npm run validate:data
npm run build
```
全部通過。
