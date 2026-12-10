# Art Inventory（程式畫／低解像／佔位）

Ticket **art-inventory** · 只列清單，唔改程式。  
審核路徑：封面 → 第1–10關 → 小遊戲／自動過場 → 結局 → 圖集／攻略／貼紙。  
截圖目錄：[`docs/art-inventory/shots/`](./art-inventory/shots/)（亦有 `/opt/cursor/artifacts/art-inv-*.png`）。

## 已排除（唔重複）

| Ticket | 已覆蓋範圍 |
|--------|------------|
| **art-wire-5**（#208） | 第4泥堆、第6地磚／商店擺設／扶手電梯／升降機門／Boss風扇、第7展覽台／展板／倉庫地磚／輸送帶／動物籠、第8–10水管閥門滑閘水面升降機平台、攤檔 tilt／memory／lantern／claw、自動過場**角色**（#204） |
| **mini-polish-1** / **art-wire-4** | 舉旗／搶答／單車／倒漿／合照等小遊戲 **Manus 角色圖**（程式畫 fallback 仍列殘餘） |
| **story-c3** | 故事靜態圖 `c3-market` 等已重畫批 |

---

## 總表（最礙眼 → 次要）

| # | 礙眼度 | 畫面位置 | 截圖 | 而家係乜 | 建議尺寸 | Manus／現有素材未接入？ |
|---|--------|----------|------|----------|----------|------------------------|
| 1 | ★★★★★ | 自動過場 3→4「放風箏」 | [auto-kite.png](./art-inventory/shots/auto-kite.png) | Graphics 黃的士＋黑圓轆＋紅三角風箏＋橢圓海浪；對比 Manus 噗噗 | 的士 ~192×96；風箏 ~64×64；海景底板 640×360 | `public/art/story/c4-taxi.png`（故事的士）未接過場；`minigames/ferry.png`／`bird.png` 僅 48×20 太細 |
| 2 | ★★★★★ | 自動過場 4→5「小輪」 | [auto-ferry.png](./art-inventory/shots/auto-ferry.png) | Graphics 船身／燈塔／海面；角色已 Manus | 船 ~200×80；燈塔 ~48×96；海 640×360 | `minigames/ferry.png` 太細；需新畫過場底板 |
| 3 | ★★★★★ | 自動過場 2→3「撐傘」 | [auto-umbrella.png](./art-inventory/shots/auto-umbrella.png) | 角色已 Manus；**傘仍係藍三角**＋程式山坡／雨線 | 傘 ~96×96；山景 640×360 | 未見專用傘／雨山素材 |
| 4 | ★★★★★ | 自動過場 7→8「避燈」 | [auto-stealth.png](./art-inventory/shots/auto-stealth.png) | Graphics 實驗室外牆＋探射燈三角；角色已 Manus | 建築 ~160×200；光錐可用 soft PNG | 未見 stealth 外牆／探燈素材 |
| 5 | ★★★★★ | 所有小遊戲教學 overlay（扭蛋／搶答／倉務等） | [gacha.png](./art-inventory/shots/gacha.png) · [tutorial-stick-doll.png](./art-inventory/shots/tutorial-stick-doll.png) | `minigameTutorial.ts`：**藍橢圓＋肉色圓**火柴公仔示範 | 示範角色 128×176（或重用 #204 半身） | #204／`art-flag-1` 角色圖已有，教學未接 |
| 6 | ★★★★☆ | 第6關 店舖走廊 x≈1400 | [stage6-junk.png](./art-inventory/shots/stage6-junk.png) | **地下雜物**：低解 `c2-prop-*`（bench/barrier/trash 約 48×24）放大後似黃磚；另有程序畫 **條紋遮陽篷＋shop icon**（`mallDecor.ts`） | 雜物 prop ≥96×96；遮陽篷條 tile 64×32；店招 icon 64×64 | `c2/prop-*` 已有但偏細；`mall-props.png` atlas 可再核對有冇更高清遮陽／垃圾桶 |
| 7 | ★★★★☆ | 第6關 浮空木板／紅白欄 | [stage6-junk.png](./art-inventory/shots/stage6-junk.png) | 薄啡色矩形平台、紅白相間欄（視覺似 fillRect） | 平台 tile 64×16；欄杆 96×24 | 部分可用 `c2-prop-barrier`；多數仍係幾何 |
| 8 | ★★★★☆ | 第7關 倉庫貨架／牆（背景） | [stage7-shelves-ref.png](./art-inventory/shots/stage7-shelves-ref.png) | `GameScene` 仍用 Graphics 畫貨架柱／層板／攤檔剪影；地磚／輸送帶／籠已 art-wire-5 | 貨架單元 96×160；牆面 tile 64×64 | `stage7/` 有 enemy／prop PNG；遠景貨架未見完整 Manus 牆 |
| 9 | ★★★☆☆ | 第2關 蜂巢（吊線）x≈800 | [stage2.png](./art-inventory/shots/stage2.png) | 蜂巢吊住用 **1px 綠線**（Graphics）；坑係純黑矩形 | 藤／繩 16×120；坑口邊緣 tile 64×32 | `props/s2-vine-*.png` 已有，吊線位未必用緊 |
| 10 | ★★★☆☆ | 第1／4／多關 **坑洞** | [stage1.png](./art-inventory/shots/stage1.png) · [stage4-cranes.png](./art-inventory/shots/stage4-cranes.png) | 坑底／壁多為 **純黑 fillRect**，無坑壁貼圖 | 坑壁 strip 32×96；坑底漸層 64×64 | 未見專用 pit art |
| 11 | ★★★☆☆ | 第5關 危險地帶 | [stage5.png](./art-inventory/shots/stage5.png) | `stage5World` Graphics 畫黃黑警示帶／地帶底 | 警示條 tile 64×8 | 無獨立 hazard-tape PNG |
| 12 | ★★★☆☆ | 全關可收集物 | [stage1.png](./art-inventory/shots/stage1.png) 等 | **真／假蜜罐** `jar-*.png` **18×22**、**coin 24×24** 放大後大格仔 | 罐 ≥48×56；金幣 ≥48×48（或 2× nearest 專用） | 現檔太細；`fx/coin-spin.png` 較闊但 HUD／世界幣仍多用 24px |
| 13 | ★★★☆☆ | 第6關 C2 小 prop | [stage6-junk.png](./art-inventory/shots/stage6-junk.png) | `prop-bench` 48×24、`prop-plant` 28×40、`prop-trash` 40×48 等 **原圖＜64** 卻顯示近角色身高 | 各 prop 最短邊 ≥64，常用高度 72–96 | 檔案已有但解像不足（要重畫／2×） |
| 14 | ★★☆☆☆ | 世界地圖 | [world-map.png](./art-inventory/shots/world-map.png) | 鎖關 **紅禁止圓**、腳底白色虛線圓、升吊 Graphics 點（`WorldMapScene`） | 鎖 icon 32×32 pixel；選取環 48×48 | 地圖底板已畫好；UI 標記仍幾何 |
| 15 | ★★☆☆☆ | 第4關遠景（fallback） | [stage4-cranes.png](./art-inventory/shots/stage4-cranes.png) | 現行多已用 `s4-bg-fog-site`；**若缺圖**則 Graphics 吊臂剪影（`drawDepotWorld`） | 遠景板 640×360 | `stage4/bg-fog-site.png` **已接入**；fallback 仍係程式畫 |
| 16 | ★★☆☆☆ | 舉旗小遊戲 fallback | （有 Manus 時唔覺） | `minigames.ts` `drawBearer`／`drawRef` 圓頭火柴人（sheet 未 load 先用） | 同 #204 半身 | Manus flag sheet 已有；只係 fallback |
| 17 | ★★☆☆☆ | 結局重溫／Credits | [ending-c2.png](./art-inventory/shots/ending-c2.png) · [credits.png](./art-inventory/shots/credits.png) | 結局插畫本身 OK；部分 ending 底板偏糊（downsample）；Credits 上下條紋 Graphics（可當 UI） | 結局靜態 ≥640×360 清晰 pixel | `story/ending-c2-*.png` 已有 |
| 18 | ★☆☆☆☆ | 圖集／攻略／貼紙頁 | [gallery.png](./art-inventory/shots/gallery.png) · [guide.png](./art-inventory/shots/guide.png) · [sticker.png](./art-inventory/shots/sticker.png) | HTML 頁；未見綠框缺圖；貼紙頁有正式稿。圖集空位靠 CSS／未解鎖狀態 | — | 唔急；解鎖格用現有 thumb |

---

## 按畫面速查

### 封面／選單／地圖
- 封面 Logo：[cover-logo.png](./art-inventory/shots/cover-logo.png) — 角色圖 OK；按鈕屬 UI 豁免。
- 主選單：[main-menu.png](./art-inventory/shots/main-menu.png)
- 世界地圖：見表 #14。

### 第1–5關
- 第1：黑坑、驚嘆號（淺）；主體 prop 多已有圖。
- 第2：吊線 1px、黑坑；蜂巢環境圖相對完整。
- 第3：[stage3.png](./art-inventory/shots/stage3.png) — 夜市主視覺多數已有；殘餘燈籠線／蒸氣視情況。
- 第4：遠景 fog 已接；泥堆屬 art-wire-5。推土機泥堆動態仍用同一批。
- 第5：警示帶程式畫。

### 第6–10關
- 第6：雜物／遮陽／平台欄最礙眼（地磚／店擺／電梯扶手屬 art-wire-5）。
- 第7：遠景貨架 Graphics；輸送帶／籠／地磚屬 art-wire-5。
- 第8–10：機關主視覺多已 art-wire-5；坑／UI 豁免項不列。

### 小遊戲／過場
- 自動過場：**場景幾何仍全程式畫**（#1–4）；角色唔重複列。
- 教學火柴公仔：#5。
- Claw／Bike：角色／機體多數已有圖；教學 doll 仍中槍。

### 結局／圖集／攻略／貼紙
- 見 #17–18。

---

## 代碼錨點（方便下一張 art ticket）

| 項目 | 主要檔案 |
|------|----------|
| 自動過場場景 | `src/game/transitAuto.ts`（`autoUmbrella`／`autoKite`／`autoFerry`／`autoStealth`） |
| 教學火柴人 | `src/game/minigameTutorial.ts` ~L177 `ellipse`+`circle` |
| 第6雜物／遮陽／icon | `src/game/stage6World.ts` `buildJunk`；`src/game/mallDecor.ts`；`GameScene.ts` awning loop |
| 第7貨架背景 | `GameScene.ts` exhibit warehouse `bg.fillRect` 段 |
| 第4吊臂 fallback | `GameScene.ts` `drawDepotWorld` |
| 第5警示帶 | `src/game/stage5World.ts` |
| 世界地圖鎖／升吊 | `src/game/WorldMapScene.ts` |
| 舉旗 fallback | `src/game/minigames.ts` `drawBearer`／`drawRef` |
| 細圖 | `public/art/items/jar-*.png` 18×22；`public/art/coin.png` 24×24；`public/art/c2/prop-*.png` |

---

## 截圖清單

| 檔名 | 用途 |
|------|------|
| cover-logo / main-menu / world-map | 封面選單地圖 |
| stage1–stage5 / stage4-cranes / stage6-junk / stage7-shelves-ref / stage8–10 | 關卡 |
| auto-umbrella / kite / ferry / stealth | 自動過場 |
| gacha / tutorial-stick-doll / claw / bike | 小遊戲／教學 |
| ending-c2 / credits / gallery / guide / sticker | 結局與靜態頁 |

重跑截圖：`QA_BASE_URL=http://127.0.0.1:4521/ node scripts/qa/art_inventory.mjs`

---

## 已確認／估計／未驗證

- **已確認事實**：上表各項均有代碼錨點及／或截圖；自動過場角色已 Manus、場景仍 Graphics；教學 doll 係 ellipse；jar／coin／c2 prop 原圖像素＜64。
- **估計**：第6「黃磚雜物」視覺主要來自低解 `c2-prop-*` 放大，而非純 fillRect（fallback 先至 Graphics bin）。
- **未驗證**：逐關每個 x 座標嘅完整肉眼巡場（QA 有 Phaser Text `drawImage` null 導致部分重啟截圖偏黑）；建議人手再掃第7貨架段、第9閘閉合瞬間、圖集解鎖滿頁。
