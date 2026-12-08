# 鮭鮭熊項目狀態（2026-11-03）

## Art-fix-2：噗噗與朋友熊（2026-12-09，進行中）
- 由 main `7e5a5e4d357c0fa591de5806248a9732c0b3a01c` 開 `manus/art-fix-2-2612`，先重畫噗噗，再畫 11 隻朋友；每隻獨立 commit，最多修訂一輪。只交美術及資料，不改遊戲程式、不部署，PR 保持 draft。
- 噗噗跟新版 `public/art/portraits/pupu.png`，保留 `data/anim/pupu.json` 的 116×126、22 格及現有格序。現有 JSON 有 idle、walk、cute-pose、tackle、hollow-idle、wake-up，沒有 jump／land；遊戲在空中會 fallback 到 walk。Alan 已確認另外畫跳起及落地兩格，暫不接線；不改 JSON 或遊戲程式。
- 補充圖 `public/art/anim/pupu-jump-land.png` 左跳右落、各 116×126；獨立候選沒有接入，暫時不會改變遊戲跳躍畫面。跳躍笑嘴比站立稍大，邊緣有半透明；詳見 `docs/qa-art-fix-2/pupu/`。
- 噗噗原有 22 格已完成一次修訂並交 draft：格序、尺寸及透明邊界已量度；build、資料驗證、桌面及三款橫向模擬手機純 touch smoke 通過，記錄與逐格預覽見 `docs/qa-art-fix-2/pupu/`。顏色超過舊限色規格，邊緣有半透明及極淡殘點，呼吸／步姿變化較含蓄，灰轉金較突然；未真機或完整逐動作接線驗證。
- 11 隻朋友熊各自新畫四格、做一輪修訂並獨立 commit；新圖與交接 JSON 放 `public/art/friends-hd/`，原單圖不覆蓋，未接入遊戲。每動作只有一張靜格。已知未完全符合：huihui 揮手似摸頭、denim 褲色較鮮、tigercub 圓耳受帽遮；其他差異、各 commit 與尺寸見 `docs/qa-art-fix-2/friends/README.md`，候選由 Alan／Claude 審核。
- 所有新朋友熊圖集真透明，alpha 範圍 0–254，部分有極淡殘點；尺寸含籠及留白，不代表 runtime 尺寸。彩色並排及 44 格預覽在 `docs/qa-art-fix-2/friends/`。
- 全部素材加入後 tsc＋Vite build、13 項資料驗證通過；桌面鍵盤注入式遊戲 smoke、三款橫向模擬手機純 touch 控制 smoke，以及 11 圖獨立預覽的桌面／模擬手機觸控檢查均通過，證據在 `docs/qa-art-fix-2/friends/final-qa/`。未真機、真人完整通關或新朋友素材遊戲內接線驗證。歷史第1關雙指跳偶發未量到，原因仍未定位。

> 第8關更新：#157 已 merge，Claude 選 B 接受現有板比例差異；下方 M8「draft／尚未完成」字句是舊狀態。後補決定及 QA 見 PR #172。

## M9／M10 五隻新敵人美術（`manus/m9-m10-enemies-2611`；2026-11-25）
- 已按新確認 brief 從頭畫獄卒兵：`public/art/stage9/enemies/s9jailguard.{png,json}`，24 格包括舉棍預警；build、13 項資料檢查、逐格驗證、桌面及模擬手機純 touch 預覽及現有遊戲 smoke 通過，見 `docs/qa-m910-art/jailguard/`。未接入遊戲、未真機；現行程式有另畫嘅警棍佔位，接入時避免雙棍。
- 鎖匠機械人 `s9lockbot.{png,json}` 已完成：24 格，待機可見高度約 55–56 邏輯 px，擲鏈預警及攻擊圖完整。圖格為 88×88 邏輯 px（闊於小兵格）；build、13 項資料、獨立素材預覽及桌面遊戲 smoke 通過。手機首次細 Android 雙指跳躍未通過，獨立重試三款橫向模擬器通過；首次原因未查明，紀錄均保留 `docs/qa-m910-art/lockbot/`，不能當已修好。素材未接入、未真機。
- 首席獄卒 `s9chief.{png,json}`：48 格，三組獨立預警、甩匙弱點及開籠手勢；build、13 項資料、逐格、桌面／模擬手機純 touch 素材預覽及現有遊戲 smoke 通過。動作直接切格，弱點黃光較細、開籠無籠圖，實際遊戲內識別度和接線未驗證；詳見 `docs/qa-m910-art/chief/`。未真機。
- 第10關大廈保安 `s10buildingguard.{png,json}`：24 格，藍制服及膠盾，有衝撞預警；build、13 項資料、逐格、桌面／模擬手機純 touch 預覽及既有遊戲 smoke 通過。行走有跨步／收腳變化，但左右腳交替未能確定；預警／衝撞直接切格，未接入及真機，見 `docs/qa-m910-art/buildingguard/`。
- Leon `s10leon.{png,json}`：48 格，包括三組預警、衝後喘氣弱點發光及開鎖手勢；build、13 項資料、逐格、桌面／模擬手機素材預覽及桌面遊戲 smoke 通過。手機遊戲首測 Pixel 7 雙指跳躍失敗（`dx=38`、`jumpMinVy=0`），三機獨立重試通過；原因未明，見 `docs/qa-m910-art/leon/`。未接入、未真機。
- **手機首版優先跟進：**鎖匠批次細 Android 與 Leon 批次 Pixel 7 的現有第1關注入式雙指 smoke 各出現一次未跳起；雖後續重試通過，仍未定位是遊戲、場景狀態或自動化問題，不可當已修好。
- 五隻已按次序提交；確認 brief 見 `docs/bible/stage9-10-enemy-art-decisions.md`。本分支只交美術及資料，不改遊戲玩法；PR 維持 draft。

## Quiz-home-1（`cursor/quiz-home-1-2610`；2026-11-24）
- 第6關會員中心搶答：每次玩第一次開搶答，Q1 固定由 `developer`（地產發展）`normal` 簡單題池抽取；排除按揭／買樓／睇樓／供樓；之後開搶答照舊隨機。
- 第7／8關唔受影響（pin 只在 `stageNo === 6`）。
- QA 1P／2P：`docs/qa-quiz-home-1/`（含題目 id 截圖）。draft／compare，等 Alan merge。

## M8 第8關「配方控制中心」美術（`manus/m8-art-2611`；2026-11-25）
- 五段遠景 `public/art/stage8/bg-{reception,pipes,machine,records,control}.png`：各 640×360，build、10 項資料驗證及桌面／模擬手機獨立素材預覽通過，見 `docs/qa-m8-art/backgrounds/`。由 2560×1440 等比例縮小，未接入遊戲或真機。
- 管道正常／震／噴、閥門正常／破、機櫃平台、移動書架及手推車外觀已交 `public/art/stage8/props/`。尺寸係暫定素材畫布，並非碰撞規格；由大圖縮小，狀態轉換可能跳動，書架移動及手推車傾斜尚未接入。build、10 項資料檢查與桌面／模擬手機純 touch 獨立預覽通過，見 `docs/qa-m8-art/props/`；未遊戲或真機驗證。
- 無人機、試管兵動畫初稿已交；各 24 格、12×2 atlas、二值透明與 ≤64 色。待機紅燈亦亮及縮圖輪廓未完整驗證，見 `docs/qa-m8-art/enemies-drone-tube/`；build、10 項資料驗證、桌面／模擬手機純 touch 的獨立預覽通過，未接入遊戲或真機。
- 文件櫃怪 `s8cabinet-draft`：按最新確認刪格，JSON 用 `[8,9,9,9]` 半開門預警 → `[14,15,15,15]` 直接撞前及保持末姿勢；排除 10–13 問題格，未用格留在圖集。跳格是已確認的直接切，不代表轉場變流暢；靜畫面停頓不保證遊戲世界位移／攻擊判定停住。見 `docs/qa-m8-art/drop-frames-20261125/`。
- 主任研究員 `s8researcher-draft`：JSON 舉板預警保持 `[7,7,7,7]` 後直接接橫掃 `[8,9,10,11]`，不採用補畫過渡格。腳底素材基準與第7關現用佔位圖對齊，但交原稿等格的板與人物比例未按預警格統一，**尚未完成**。scale 1 本體仍約 71 邏輯 px，低於 Boss 128px+；遊戲內比例、碰撞及真機未驗證。
- 歷史失敗試驗見 `docs/qa-m8-art/revision-20261125/`、`retry-20261125/`；原先須補畫平滑中間格的要求已由確認的刪格直切方案取代。新方案及剩餘阻塞見 `docs/qa-m8-art/drop-frames-20261125/`。
- Claude 已確認劇情圖按故事檔畫足 8 張，不限制畫面顏色，見 `docs/bible/stage8-art-decisions.md`。8 張 1280×720 已交；噗噗離開原稿在監視器外、不合格，已修成在監視器內並保留失敗紀錄。build、10 項資料驗證及桌面／模擬手機獨立預覽通過，見 `docs/qa-m8-art/story-batch1/`、`story-final/`；尚未接入遊戲或真機。
- 本分支只交美術，無遊戲程式改動；第8關不屬聖誕首版。
- `#157` 仍為 draft：主任板與人物比例尚未按預警格統一；不能只憑 JSON 更新轉 ready。兩份 JSON 現以 `frames` 為唯一格號清單，既有 runtime 只讀 `start/count`，Cursor 接入時須支援；未 merge 或 close。

## Polish-1（`cursor/polish-1-2610`；2026-11-24）
- M6 壽司／榴槤／營地三件／蜜腳印已接入；榴槤原尺寸 18×22 場上可辨；蜜腳印用 sprite alpha 漸淡（strip 第 3 格空白）。
- 第1–7關 `signs:[{x,text}]` 提示牌（第1關4 + 第2–7關19）；只顯示唔阻路。
- 第7關噗噗離隊蜜腳印；kenMemo 後兩句對白；C1／C11／C11_PERFECT 野餐 still 疊腳印。
- P0：射燈場上≥2活躍敵人只示警唔增援；輸送帶 2080–2360 末 40px 唔推人。
- transition-6to7：BikeScene「追籠車」（臨時 s6/c2 圖）；可跳過；撞只慢。
- QA：`docs/qa-polish-1/`、`docs/qa-transition-6to7/`。draft PR，等 Alan merge。

## M7 第6→7關單車過場（`manus/m7-bike-c2-2611`；2026-11-24）
- 遠景 `public/art/bike-c2/far.png`：1280×720、64 色；build、10 項資料驗證及桌面／模擬手機獨立素材預覽通過，見 `docs/qa-m7-bike-c2/far/`。圖片先以 2560×1440 生成再縮細，並非原生尺寸；未接入遊戲或真機。
- 中景 `public/art/bike-c2/mid.png`：1280×302、二值透明，左右邊緣像素相同；三張並排檢查及 build、10 項資料驗證、桌面／模擬手機獨立預覽通過，見 `docs/qa-m7-bike-c2/mid/`。原圖等比例縮小，使用少量同圖路緣補接；未在遊戲實際捲動或真機驗證。
- 側門 `public/art/bike-c2/goal.png`：320×240、二值透明，招牌留白；build、10 項資料驗證及桌面／模擬手機獨立預覽通過，見 `docs/qa-m7-bike-c2/goal/`。原圖等比例縮小，未接入遊戲、疊字或真機驗證。
- 三張已逐張交付；本 branch 只交美術，遊戲接入由 Cursor 跟進。

## M6 補畫（`manus/m6-art-supplement-2611`；2026-11-24）
- 六件素材已交付並由 polish-1 接入；獨立預覽見 `docs/qa-m6-art/`。

## #88 B／C 中景局部接線 checkpoint（2026-11-04；仍 draft）
- #91 已複驗的 `4dab1f198e2342201d54acdccf6bd0d518be92f6` 走廊／訓練場兩張中景已按各自實際尺寸 nearest 派生 560×360／318×360、≤64 色，接入第7關 B/C；只修改本 branch，來源、雜湊、處理及可重製腳本見 `public/art/stage7/mid-manifest.json`、`docs/qa-c2s2/README.md`。A/D/E 依視野與世界段落裁切，B/C 平鋪依世界起點定位；裁去可視範圍內原圖地台／欄杆以減少地形誤認，沒有改碰撞、AI、固定物或鏈網。
- **局部接線，未經瀏覽器驗收，不代表完成。** build 和 10 項資料檢查 exit 0；純幾何短測覆蓋 10,121 個相機位置、輸出 byte-for-byte 重製，但不能證明 Phaser 實際圖層、接縫、坑、角色可讀性或玩法。已存桌面／模擬手機短測腳本及方案；按指示等通知才跑瀏覽器，不跑長測。鏈網時間／扣血次序及背景模擬失敗、原有長測等仍保留，不 merge／close／部署。

## #88 前景狀態機嘗試 checkpoint（2026-11-04；仍 draft）
- **未能安全落實，保留遊戲原碼、800／1500 ms 及傷害。** 已查 Phaser 4.2.1 事件次序並製作獨立合成狀態機模型；它不是遊戲修復。長 stall 的 1.5 秒期限與下一次 physics 碰撞機會仍需整合設計和驗證，`POST_RENDER` 亦不證明螢幕顯示。第6關共用 Boss 未改，完整回歸未做。
- 桌面 2P 及模擬手機 1P 經注入局部單序重測仍失敗：兩組真實扣血均在首次 active scene render 前；桌面安全位置另一角色未扣血。人工 scene pause 有紀錄但不等於真正背景。切頁、最小化和獨立背景探針均無 hidden 事件，不能當 hidden／resume 通過。量到約 12–15 FPS，機器負載較高，非低負載基準；所有原始 trace、截圖和失敗保留，詳見 `docs/qa-c2s2/README.md`。
- tsc + Vite build 及 10 項資料驗證 exit 0；模型合成斷言通過不代表 runtime 通過。測試 server 已關閉；沒有重跑 600 秒、沒有 merge／close／部署，#88 保持 draft。

## #88 逐幀安全 checkpoint（2026-11-04；仍 draft）
- **阻塞，未改遊戲原碼或 800／1500 ms 設計。** 桌面注入站位的新 trace 顯示鏈網角色實際扣血發生在同一 frame 首次 active 場景 render callback 之前；畫面有可能同 frame 同時顯示網與扣血，不能據此聲稱已看到獨立無網扣血畫面，但單純更換 timer 仍不足以證明 pause／背景／物理與可見期間安全同步。
- 本輪逐幀、位置注入、pause／背景模擬嘗試、可用設備模式、負載及失敗詳見 `docs/qa-c2s2/README.md`。既有對白保留；不降設計時長、不停傷害、不放寬斷言，尚未證明一影格界限或實機可見性。`frame-build.txt`、`frame-validate-data.txt` 記錄重新 build／10 項資料驗證。未重跑 600 秒，#88 不 merge／close／部署。

## 最新 #88 checkpoint（2026-11-04）
- 2026-11-08：無法證明 Alan 逐字批准第7關三項文案（只證明 2026-11-04「15 is B」＝授權擬稿）。Runtime 已改返「待補」。D 只反應、Boss 後離隊，主支線與旗標邏輯不變。
- 鏈網嚴格時間仍阻塞。已用逐影格 trace 證明 Phaser Timer 的平滑／限幅 delta 與事件 RAF timestamp 及 wall clock 不同；手機單次 1500 ms timer 實際 wall 約 1451.5 ms，受控主執行緒 stall 又令預警或活動延長。舊極端樣本無逐影格資料，不能確認每次歷史異常同源；未改時間、未放寬斷言，暫不冒險改遊戲計時。負載、frame resolution、P2/P3、安全位、失敗原檔及下一步詳見 `docs/qa-c2s2/README.md`。
- 文案接入後 build 及 10 項資料驗證通過；桌面／模擬手機正常選單入口，後注入 D 反應、Boss 卡／擊敗、待續與地圖局部通過，2P 支線注入擊敗不改主線亦通過。非真機或真人／自然 Boss 全關；外層 shell 狀態捕獲失敗、各 JSON 結果分別保存。沒有重跑 600 秒。PR 保持 draft，不 merge／close／部署。

以下屬歷史狀態，與上述最新對白批准、鏈網診斷衝突之處以最新 checkpoint 為準。

## 首版確認跟進（2026-11-04；#88 draft）
- 桌面鍵盤／模擬手機純 touch 均通過第6關正常新檔入口；第7關使用預置第6關已過存檔，正常入口後注入擊敗，重測結算→待續→返回地圖通過。支線使用預置 `nextStage=8,puffLeft=true` 主線、正常選單 2P 後注入擊敗，觀察一次離隊、主線快照不變及返回地圖通過。不是實機、真人或完整 Boss 戰；首輪測試失敗原檔保留。
- 鏈網嚴格時間未通過，並行負載實測 P2 1300.0／1749.8 ms、P3 1233.2／1433.4 ms；原因尚未確定，不得宣稱通過。原支線 pageerror／timeout 在正常 Boot 及正常選單新測中沒有重現，但舊錯誤無堆疊，不能斷言產品 race 已全排除。詳見 `docs/qa-c2s2/README.md`。
- Alan 已確認首版公開大陸2：第6關選單新局或第5關順序接續；第7關 Boss→離隊→結算→待續→返回地圖，第8關不可玩。現有第8關主線預期存檔保留、不跳轉；支線返回主線而不寫離隊旗標及大陸2完整結局旗標。細節及驗證請以 `docs/qa-c2s2/README.md` 最新區段為準；本 PR 不包含另行實作的成長系統。
- 三項第7關故事文字仍為「待補」，授權擬稿不是批准上線。維持六張既有素材及其他佔位，#91 不合格動畫沒有接入。素材接入後未重跑 600 秒或 2P 全關；不宣稱真人或實機驗收。
- 下方有關 `?c2=1` 測試閘之描述為歷史狀態，以上次首版確認取代。
## 2026-11-04：大陸1第5關 Boss 公平度（draft，未完成驗收）

- Alan 批准修復 TriBoss 重播羽毛：至少兩個可到達安全空位、充足預警及每根羽毛落點閃動陰影；第3關 MirrorOwl 和第6關 SecurityDirector 不是同一 Boss。細節見 `docs/bible/c1-stage5-boss-fairness.md`。
- 舊手機 1P 真實失血及舊 2P 假陽性全部保留。最新注入場景短測：手機兩名角色及 P1 touch／P2 鍵盤的雙人個案均實際走到安全區、止步並 0 傷；2P 真實羽毛命中對照扣 1 血；檢查了入射／落地的碰撞中心。只證明所列起點、模擬手機及受控環境，不是真機、真人或完整對戰；詳見 `docs/qa-c1-boss/README.md`。
- Alan 已確認飛鏢是第5關 Boss 水平 `bolt/throwKnife`。僅其獨立視覺放大 1.6 倍；桌面及模擬手機比對原 10×8 命中框與 1 血碰撞不變，其他關使用共用 helper 不放大。`npm run build` 和九項資料驗證通過；第6關未來獨立洗地機不在本 PR。維持 draft，未完成真人／真機及完整 Boss 戰驗收。

## 1. 現況

- 本次第7關 draft 基於 `main` `077af8b`（#83、#85、#86 已合併）。
- 已合併：#65 商場、#67 大陸2地圖美術、#68 大陸2地圖程式、#69 狀態文件、#70 第4關修復、#72 經文斷行、#73 電風扇美術、#74 雙人落台 QA、#75 電風扇 QA、#76 地圖預覽 QA、#77 地圖雙人風扇、#78 窿辨識、#80 主選單 PR1、#81 存檔方案、#82 存檔實作、#83 大陸2第2關 brief、#85 大陸2結局素材、#86 結局圖 QA。
- [#71](https://github.com/aftl0904-coder/Game-Salmon-Bear-/pull/71) 窿辨識方案草稿已按 Alan 確認關閉，branch 保留。[#78](https://github.com/aftl0904-coder/Game-Salmon-Bear-/pull/78) 已合併（`eb91ae3`）；build、資料驗證、六關模擬手機／桌面自動 QA 通過，未真機或完整通關。
- #68 的 `markC2Cleared()` 尚未接第10關。#70 未真機及完整泥鬃戰測試。#73 獨立 `fan-glide` 未喺遊戲驗證。#74 未測真機及完整對戰。

## 2. 分工同 branch

- Alan：決定設計同合併；遊戲完成前不親自試玩。
- Manus：寫 code、跑自動化 QA、開獨立 branch／PR。
- Claude：對 diff 審 PR、記錄設計決定及寫 brief；唔寫 code。
- Cursor：地圖雙人風扇 #77 已合併；`cursor/` branch 凍結，改內容須先經 Alan 批准。一條 branch 只由一個人改。

## 3. 已確認決定

- 大陸2完成旗標：`sake-kuma-c2-cleared-v1`；`markC2Cleared()` 待第10關完成時接駁。
- 只認 Alan 親口講「merge PR #N」先合併指定 PR；唔直接 commit 去 `main`，亦唔自行 close PR。
- Alan 確認可跑自動化手機／電腦測試；唔自行做手動試玩。
- 手機 2P：Alan 唔會兩人同機用手機玩，**唔做 P2 touch 控制**。
- 第1至6關窿辨識：採用 #71 的 A＋B；窿內加深、兩側高對比邊線、地面頂邊連續亮邊但窿口中斷。只改外觀，不改碰撞、坑寬、平台或敵人。
- 第7至10關新增窿時，沿用 #78 `drawTerrainFeatures()` 的深色窿、兩側邊線及在窿口中斷嘅地面頂邊亮線；以 #78 合併後版本為基線。

## 4. 下一步次序

1. **主選單及存檔**：#80、#82 已合併；成長點數另開 PR，細節不清楚須先確認。
2. **大陸2第2關（森友展銷中心）**：Claude 整理 A–E 已確認 brief 並交代來源，Cursor 做原創美術，Manus 實作；欠缺或未確認嘅設計先由 Alan 決定。
3. **大陸2第3–5關 brief**：Claude 整理故事及分關 brief，Alan 確認未決設計，Cursor 做原創美術，Manus 按關卡次序實作；第10關完成時接現有 `markC2Cleared()`。

## 5. 主選單兩階段（Alan 已確認）

- PR1：[#80](https://github.com/aftl0904-coder/Game-Salmon-Bear-/pull/80) 已按 Alan 指示合併；第10關完成旗標尚未接線，未真機或完整通關。
- PR2：方案 [#81](https://github.com/aftl0904-coder/Game-Salmon-Bear-/pull/81) 及實作 [#82](https://github.com/aftl0904-coder/Game-Salmon-Bear-/pull/82) 已合併（#82 `1f29d26`）。⚪ 只用於兩個大陸第一關開新局，✅ 順序延續，🚫 直接揀其他關及重玩舊關不帶；支線裝備、金幣與 HP 用記憶體隔離。**請只開一個分頁**：兩個分頁同時寫入仍可能互相覆蓋；未真機及完整通關。成長點數另開 PR。細節見 `docs/bible/menu-save-decisions.md`。
- 大陸2第2關（內部第7關）A–E brief 原文及問題清單在 [#83](https://github.com/aftl0904-coder/Game-Salmon-Bear-/pull/83)，已合併（`c6654ef`）；Alan 已確認 Claude 答覆第3–9項同噗噗離隊旗標方案。細節見 `docs/bible/c2-stage2-answers.md`。
- 噗噗第7關 D 段只反應，擊敗 Boss 後離隊；旗標跟主線本局，支線事件不寫存檔。**返隊時間待 Alan 日後決定，第7關不實作返隊**。噗噗台詞、馴獸師 Boss 卡和離隊提示文字均待 Alan 拍板，不可自行補寫。

## 6. 大陸2結局圖

- Cursor 素材 [#85](https://github.com/aftl0904-coder/Game-Salmon-Bear-/pull/85) 已合併；包含結局十圖、人物與底圖、trailer 和 logo 草稿。Alan 已同 Cursor 確認圖片，唔再等佢揀；凍結 Cursor branch 並維持一人一 branch。
- 獨立 QA [#86](https://github.com/aftl0904-coder/Game-Salmon-Bear-/pull/86) 已合併，只含測試證據，沒有重複 #85 素材。以 #83 merge `c6654ef` 加 #85 head `ccbc100` 在 detached worktree 合併預覽，無衝突；build、9 項資料驗證以及 Playwright 桌面鍵盤／模擬手機 touch 逐張重溫 1–10 通過。測試透過 localStorage 直接解鎖，並非真人完整通關或真機測試；第10關完成時仍要接 `markC2Cleared()` 自動解鎖。證據在 `docs/qa-ending-c2/preview-qa/`。
- 預告片 #87 按 Alan 指示暫停製作，不因結局圖 QA 通過而視為獲接納。

## 7. 大陸2第2關實作（draft，2026-11-04）

- 獨立 branch `manus/c2-stage2-20261104`，#88 保持 draft，不 merge／close。從未合併 #91 head `7b198f735ebebfa14c5d07aa7388681745ade7e5` 只接入 A/D/E 遠景及固定網、空白籠號牌、招牌共六張衍生圖；來源／腳本／雜湊／處理和證據見 `docs/qa-c2s2/README.md`。動物籠尺寸不符原牌座標、空籠用途不符、橫向鏈不適合既有直鏈，均保留原佔位；B/C 中景接縫、角色／FX 切格及兩張警示軸向問題仍不合格，未接入。三項文案仍「待補」，返隊不實作。
- 接入後 build 及 10 項資料驗證通過；桌面 2P 鍵盤、模擬手機 1P touch 從正常入口進第7關及短操作，六張圖片 HTTP 200、無 runtime error／404；A–E 視覺和 28 個無 body 固定物前後比對使用注入位置／隔離敵人，不是全關。舊 2P 鍵盤 bot 正常入口全關、兩坑及旗標等記錄屬**素材接入前**，接入後未重跑；詳見 `docs/qa-c2s2/README.md`。
- 鏈網事件已隔離，但並行負載下 P2／P3 實測時長有超出嚴格容差，保留失敗紀錄、不可當穩定通過；第6關共用 Boss 模板獨立回歸、真機及真人完整通關未驗證。1P 自動前段 600 秒只在**素材接入前**通過（非全關），接入後按指示未重跑；旗標短測中主線注入及重載已觀察，支線啟動出現 pageerror 與 timeout，成因未判定，舊檔、新局及支線未驗證。
- 成長系統不在此 PR 實作；只保留空 `clearRank` hook，支線不發點。**第10關 `markC2Cleared()` 尚未接駁**，維持待辦。
## 7. 大陸2第1關已確認開場（本分支待審）
- Alan 確認第6關入商場前的野餐與到達商場十句原文，見 `docs/bible/story.md` 第9節。使用現有遊戲過場與原有素材，不生成新美術；第1大陸結局／片尾及存檔流程不改。
- 保安造型、清潔機器人 Boss 仍在討論；第7關三項文字仍待補，未改動第7關。
- 本分支 build、9 項資料驗證、桌面鍵盤／模擬手機純 touch 直接入口逐句 QA，以及順序接駁入口跳過 QA 通過。順序接駁測試注入第1–4關存檔並以第5關勝利捷徑進入原有結局／片尾，不是完整通關；未真機、未完整檢查所有結局及存檔分支。詳見 `docs/qa-c2-intro/README.md`；未經 Alan 指示不合併。
## 8. 大陸1已確認結局對白（#98；合 #103 停留後）

- Alan 確認此前交給他的兩組文字可用；普通結局 1 句、完美結局 7 句及字卡逐字原文和決定見 `docs/bible/c1-approved-ending-dialogue-20261104.md`。只替換相應佔位，不改故事流程、判定或其他演出。
- #103 合照停留五秒已在 main；本 branch 保留 `holdMs:5000` 並接入 Alan／Claude 定稿對白（含蜂蜜香旁白）。#90 開場已合主線。
- QA 及原始紀錄見 `docs/qa-c1-approved-ending/`。測試以明確標示的注入場景進入，只測結局演出，不是假稱自然通關；真機及真人完整通關均未驗證。
