# 小遊戲操作總表（controls-audit）

來源：`data/minigame-medals.json`（20 格）＋ `TUTORIAL_CONTROLS`／`padLayoutFor`／各 mini 實作。  
手機畫面以 landscape phone-play 為準；戰鬥掣（←→蹲／攻跳換絕）喺小遊戲期間必須隱藏（pads-hide）。

**一致欄**：教學頁 glyph 同實際鍵位／手機掣是否一致（Y＝一致／N＝已修／—＝教學自帶圖解）。

| # | id | 名 | 電腦鍵 | 手掣 | 手機畫面掣（位置＋樣子） | padLayout | 教學一致 |
|---|----|----|--------|------|---------------------------|-----------|----------|
| 0 | gacha | 扭蛋 | Space／Enter／Z＝停 | A | 轉盤：右下 96×96「停！」（`tap1`）；金級揀卡：←→＋確定（`pick2`，各≥64） | tap1／pick2 | Y |
| 1 | flag | 舉旗大賽 | 紅 W／S；藍 I／K（2P：1P 同上、2P ↑↓＋O／L） | 十字↑↓＝紅；Y／A＝藍 | **own**：左下紅▲▼、右下藍▲▼（2P：左簇 1P、右簇 2P）；金色描邊色塊 ≥64×48 | own | Y |
| 2 | bike-climb | 單車上斜 | Z／J 踩（2P：→／.） | A（2P：B） | 右下「連撳」＋「跳」；左下 ←→ | mash | Y |
| 3 | pour | 倒雞蛋仔漿 | 空白／Z **撳住**倒 | A | 右下「撳住」（hold）；無跳 | confirm | Y |
| 4 | umbrella | 撐傘送熊下山 | A／← 左；D／→ 右 | ← → | 左下十字＋右下「確定」 | dir4-confirm | Y |
| 5 | lantern | 夜市揀燈籠 | ←→ 揀；Z 打著 | 十字；A | 左下 ←→；右下「確定」 | lr-confirm | Y |
| 6 | kite | 放風箏過海 | W／↑ 上；S／↓ 下 | ↑ ↓ | 左下十字＋右下「確定」 | dir4-confirm | Y |
| 7 | tilt | 斜板滾波 | WASD 傾斜 | 左棍／十字 | 左下十字＋右下「確定」 | dir4-confirm | Y |
| 8 | ferry | 渡海小輪 | ← → 移；Z 跳 | ← →；A | 左下十字＋右下「確定」 | dir4-confirm | Y |
| 9 | sashimi | 切刺身 | Space／Enter 落刀 | A | 右下「落刀」／「確定」；無連撳／跳 | confirm | Y |
| 10 | memory-pics | 砌回憶 | ←→↑↓ 揀；Z 翻 | 十字；A | 左下十字＋右下「確定」 | dir4-confirm | Y |
| 11 | goldfish | 會員搶答 | Z 搶；↑↓＋Z 揀 | A；↑↓＋A | **own**：右側紅圓「搶」（2P：右 P1／左 P2）；中央 A–D 選項列（≥44 高） | own | Y |
| 12 | cage-chase | 追籠車 | W／S 換線；Z 踩 | ↑↓；A | 右下「連撳」＋「跳」；左下 ←→ | mash | Y |
| 13 | memory | 記住每個籠 | ←→↑↓ 揀；Z 確定 | 十字；A | 左下十字＋右下「確定」 | dir4-confirm | Y |
| 14 | stealth | 避燈潛入 | WASD 郁；Z 匿 | 十字；A | 左下十字＋右下「確定」 | dir4-confirm | Y |
| 15 | recipe | 配方配對 | ←→ 揀；Z 放入 | ←→；A | 左下 ←→；右下「確定」 | lr-confirm | Y |
| 16 | coffee-tray | 電視搶答 | Z 搶；↑↓＋Z 揀（2P：P2 .） | A／↑↓（2P：B） | **own**：同會員搶答（TV 皮）；紅圓＋A–D | own | Y |
| 17 | claw | 舊機夾公仔 | ←→ 左右；Z 落爪（2P：↑↓ 前後、. 落） | ←→；A（2P：↑↓；B） | 左下 ←→；右下「確定」 | lr-confirm | Y |
| 18 | photo | 合照 | WASD 移鏡；Z 影 | 十字；A | 左下十字＋右下「確定」 | dir4-confirm | Y |
| 19 | shake | 搖蜜糖 | ←→（或 Space）跟拍 | ←→ | 左下 ←→（無連撳／跳） | lr | Y |

## hotfix-gacha-pick #1 變更（相對上一版）

| id | 改動 |
|----|------|
| **gacha** | 教學 howTo→「轉盤轉緊時，對準目標撳停」；glyph→停！／Space／Enter／Z／A；demo 轉盤＋目標區停；`mash`→`tap1`（96×96「停！」）；金級揀卡用 `pick2` |
| **pour** | 教學 touch「連撳」→「撳住」；padLayout `mash`→`confirm`（標籤撳住） |
| **sashimi** | padLayout `mash`→`confirm`（落刀）；鍵標 Space／Enter |
| **timing**（stall） | padLayout `mash`→`confirm`；鍵標 Space／Enter |
| **shake** | 教學改 ←→；padLayout `mash`→`lr` |

## 共用手機規則

| 項目 | 規格 |
|------|------|
| 最小掣面積 | ≥ **44×44 px**（邏輯座標 640×360） |
| 重疊 | 相鄰掣中心距 ≥ (半寬₁＋半寬₂)，唔准重疊 hitbox |
| pads-hide | `mountMinigamePads`／flag／quiz 期間 UIScene `touch-controls`（蹲攻跳換絕）`visible=false`、`alpha=0` |
| Start「Ⅱ」 | 右上角 ≈ (604, 56)，48×48；暫停／略過流 |
| 教學 ▶開始／略過 | 底列各 128×48 |
| 扭蛋「停！」 | 右下 ≈ (576, 304)，**96×96**（`tap1`） |

## 驗收（手機 touch-only）

見 `docs/qa-controls-audit/RESULTS.md`：每個 slot 1P＋2P，教學→開始→遊玩→評級，**唔注入鍵盤事件**（只准 `touchscreen.tap`／pointer）。
