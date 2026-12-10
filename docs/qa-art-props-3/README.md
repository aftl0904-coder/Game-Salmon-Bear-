# art-props-3 素材清單

[全部並排預覽](preview-all.png)：第一行四張底板；之後各行由左至右依以下清單次序排列。全部 23 張是獨立透明 PNG，新增在 `public/art/art-props-3/`，沒有覆蓋現有素材。每項成功生成一次；首次因速率限制而未成功生成的項目只重試失敗項。沒有修改遊戲程式，也沒有接線。

## A 自動過場

1. [海旁公路與海底板](../../public/art/art-props-3/A1-coast-backplate.png)，640×360。
2. [夜海與燈塔底板](../../public/art/art-props-3/A2-night-sea-backplate.png)，640×360。
3. [落雨山路底板](../../public/art/art-props-3/A3-rain-road-backplate.png)，640×360。
4. [研究中心外牆夜景底板](../../public/art/art-props-3/A4-research-exterior-backplate.png)，640×360。
5. [的士側面](../../public/art/art-props-3/A-taxi.png)，192×96。
6. [渡海小輪](../../public/art/art-props-3/A-ferry.png)，200×80。
7. [雨傘](../../public/art/art-props-3/A-umbrella.png)，96×96。
8. [射燈光錐](../../public/art/art-props-3/A-searchlight-cone.png)，160×160；光錐尺寸原單未指定，這裏參照既有 `fx/glow-cone.png` 畫布。光錐保留半透明 alpha，最大 140。

四張底板無角色及可讀文字。依本單透明 PNG 要求，天空或場景部分有透明區域；要完整顯示時須由接入方安排底色或後景。背景保留原稿多級透明，並非二值 alpha。

## B 第6關

9. [長櫈](../../public/art/art-props-3/B-bench.png)，128×96。
10. [植物](../../public/art/art-props-3/B-plant.png)，96×112。
11. [垃圾桶](../../public/art/art-props-3/B-bin.png)，80×96。
12. [欄杆](../../public/art/art-props-3/B-railing.png)，160×80。
13. [浮空木板 tile](../../public/art/art-props-3/B-floating-plank.png)，64×16。
14. [條紋遮陽篷 tile](../../public/art/art-props-3/B-awning.png)，64×32。

長櫈、植物、垃圾桶及欄杆的畫布短邊均至少 64px；可見物件本身有透明留邊。木板實際圖形約高 4px，遮陽篷約高 10px，其餘為透明留白。

## C 第7關

15. [倉庫貨架](../../public/art/art-props-3/C-warehouse-shelf.png)，96×160。
16. [倉庫牆 tile](../../public/art/art-props-3/C-warehouse-wall.png)，64×64。

## D 全關

17. [真蜜罐](../../public/art/art-props-3/D-real-honey.png)，48×56。
18. [假蜜罐](../../public/art/art-props-3/D-fake-honey.png)，48×56。
19. [四格轉動金幣](../../public/art/art-props-3/D-coin-spin.png)，192×48，橫排 4 格，每格 48×48；圖形實際高約 28px。格序為正面、斜側、邊緣、另一斜側。四格非空且無物件越格，實際播放流暢度未測。

## E 坑

20. [泥土坑壁](../../public/art/art-props-3/E-pit-wall-dirt.png)，32×96。
21. [金屬坑壁](../../public/art/art-props-3/E-pit-wall-metal.png)，32×96。
22. [泥土坑底](../../public/art/art-props-3/E-pit-bottom-dirt.png)，64×64。
23. [金屬坑底](../../public/art/art-props-3/E-pit-bottom-metal.png)，64×64。

## 平鋪和顯示限制

[重複預覽](tile-repeat-preview.png) 次序：木板、遮陽篷、倉庫牆、泥土坑壁、金屬坑壁、泥土坑底、金屬坑底。所有七款相關接駁方向的邊緣都不是像素完全一致；遮陽篷接駁處可見條紋節奏改變。兩款坑壁圖形分別約闊 19px 和 18px，左右有透明留白。泥土坑底約 76% 像素透明、倉庫牆約 25% 像素透明，疊在不同底色上的效果差異大；泥土坑底需要底層支持才像完整泥面。原始數值見 `tile-metrics.json`。按「每樣畫一次」保留現有結果，不重畫，實際遊戲平鋪未驗證。

原稿由圖片工具以大畫布生成，再以最近鄰縮小；故不符合既有 `visual-style.md`「原圖目標尺寸生成」的偏好。除四張場景及半透明光錐外，其他圖做二值 alpha 和不加 dither 的 ≤64 RGBA 色整理；光錐依本單要求保留多級 alpha，場景保留原有色彩及透明漸層。目視未見可讀文字或真實品牌。

## 檢查及未驗證

- `npm run build`（含 TypeScript）和 `npm run validate:data`（13 項）通過；輸出見 `build.log`、`validate-data.log`。
- `python3 docs/qa-art-props-3/verify.py`：23 張 PNG 的畫布尺寸和實際透明區域通過，非場景／非光錐的色數及二值 alpha 通過；金幣四格非空且沒有觸及左右格線。見 `verify.json`、`verify.log` 及 `manifest.json`。
- 獨立素材圖庫：Chromium 桌面（1280×800，滑鼠）及 Pixel 7 橫向模擬（863×360，純 touch）均載入 23 張並核對尺寸。見 `asset-browser/results.json`、`asset-browser/smoke.log` 和 12 張截圖；這不是遊戲接線測試。
- 遊戲 smoke 首次桌面及手機均等待 `logo` 超時，退出碼各 1，記錄保留在 `game/desktop.log`、`game/desktop.json`、`game/mobile.log`、`game/exit-codes.txt`。桌面嘗試儲存失敗截圖時未成功產生檔案。
- 後續啟動診斷在 2 秒時停在 `boot` 40%，之後 Chromium 分頁崩潰；同時記錄 3 個 `ERR_INSUFFICIENT_RESOURCES` 請求，無 `pageerror`。當時可用磁碟約 164 MB，23% inode 使用率；無法斷言崩潰的根本原因。見 `game/boot-diagnostic-steps.json`、`.log`。
- 換用本次專屬 `/dev/shm` 暫存和瀏覽器快取後，獨立診斷於約 10 秒進入 `logo`，40 秒仍在 `logo`；無分頁崩潰、無 `pageerror`、無失敗請求，console 有原有音訊、遮罩及 Canvas／WebGL 效能警告。見 `game/boot-diagnostic-shm.json`、`.log` 及載入截圖。這是改測試環境，沒有修改或修復遊戲。
- 載入畫面截圖 `game/boot-diagnostic-shm-2s.png` 可見部分既有 Q 頭局部缺塊；同時有 WebGL 遮罩警告，但原因及真機表現未查明。這些頭像不是本單素材，沒有修改。
- 遊戲重測退出碼均 0（`game/retry/exit-codes.txt`），只將 QA 副本的瀏覽器快取指向 `/dev/shm`，無改斷言或遊戲程式。桌面 1280×720：注入第4關後用鍵盤測移動、跳、結算、商店／睡覺／賭檔、地圖與前往第5關；中途直接呼叫 `win()`，不是從頭通關。見 `game/retry/desktop.json`、`.log` 及三張 `desktop-*.png`。
- 手機重測：iPhone 13 橫向 750×342、Pixel 7 橫向 863×360、小 Android 橫向 640×320；注入第1關後全部只用 CDP touch，左右、蹲、跳、攻擊、切換武器、按右同時跳及暫停的斷言均通過，三款 `pageerror` 均空。iPhone 13 直向 390×664 只截到旋轉提示，沒有測直向玩法或自動斷言。見 `game/retry/mobile-controls.json`、`mobile.log` 和各裝置截圖。觸控 `special` 列在幾何資料中但沒有測其功能；`offscreen` 有記錄但原腳本沒有用它作通過條件。
- 舊第1關雙指跳曾偶發失敗，這次三款重測通過沒有查明或修復舊問題。沒有真人手動玩、實體手機或完整關卡通關；本單素材未接線，不能視遊戲 smoke 為素材接入驗收。未部署。

## 重測命令與清理

使用原 repo 依賴、Playwright Chromium、臨時本地 Vite（5178）。複製 `desktop-transit-aware.mjs` 與 `scripts/qa/mobile.mjs` 到 `game/retry/`；唯一程式差異為 Chromium 增加 `--disk-cache-dir=/dev/shm/props3qa-2612/http`，不變更動作或斷言。啟動臨時服務後依次執行：

```sh
mkdir -p /dev/shm/props3qa-2612/{tmp,cache,config,http}
export TMPDIR=/dev/shm/props3qa-2612/tmp
export XDG_CACHE_HOME=/dev/shm/props3qa-2612/cache
export XDG_CONFIG_HOME=/dev/shm/props3qa-2612/config
export PLAYWRIGHT_BROWSERS_PATH=/home/ubuntu/.cache/ms-playwright
export QA_OUT="$PWD/docs/qa-art-props-3/game/retry" QA_BASE_URL=http://127.0.0.1:5178/
timeout 150s node docs/qa-art-props-3/game/retry/desktop.mjs
timeout 210s node docs/qa-art-props-3/game/retry/mobile.mjs --controls-only
```

測試後 Vite 服務停止（exit 137），5178 已無監聽；只移除本次 QA 建立的可重建快取及 `/dev/shm/props3qa-2612`。清理前後可用空間 158／176 MB、inode 使用率均 23%；詳見 `game/teardown.log`。
