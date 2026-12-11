# story-c3 遊戲 smoke 測試

2026-12-10，測試 worktree 為 `/tmp/salmon-story-c3-2612`，分支 `manus/story-c3-2612`，HEAD 為 `351c52a816df47790ccaf4a178fa3b2515f80ffd`。測試時 worktree 另有未追蹤檔案，結果反映當時的 worktree，不單是該 commit。

桌面第 4 關鍵盤 smoke 通過，三款橫向模擬手機第 1 關純觸控 smoke 均通過。這些是注入狀態後的自動化測試，並非從頭玩至通關。Vite 首次啟動失敗，調整 QA 包裝設定後第二次啟動成功；這是測試環境設定的重試，不是遊戲修復。

## 桌面結果

使用 Playwright Chromium，視窗 1280×720。腳本直接注入第 4 關、normal、1P 和錢包，並在過程中直接呼叫 `win()`、設定角色生命及鏡頭範圍。鍵盤操作與斷言涵蓋 D 移動、G 跳、商店進出、睡覺回血與扣 6 錢、賭檔進出、世界地圖及進入第 5 關。無 `pageerror`，退出碼 0。腳本會視乎當時場景處理 transit 或 bike，但結果 JSON 沒有記錄實際走過哪一種場景。

證據：[桌面日誌](desktop.log)、[結果 JSON](desktop.json)、[第 4 關截圖](desktop-01-stage4.png)、[結算截圖](desktop-02-clear.png)、[地圖截圖](desktop-03-map.png)、[複製的測試腳本](desktop-transit-aware.mjs)。腳本與原檔 SHA-256 同為 `742d9089ad326ead3b8433096f9fbb2250793f99b7f193db6f28b39f87bccc66`，未作修改；透過環境變數指定輸出路徑和網址。

## 模擬手機結果

`scripts/qa/mobile.mjs --controls-only` 使用 Chromium 裝置模擬和 CDP touch 事件，不用鍵盤或滑鼠操作遊戲。每個橫向情境直接注入第 1 關、normal、2P，並注入 `specialCharges = 1` 供切換武器測試。三款均通過左右移動、蹲、跳、攻擊、武器切換、按右同時跳及觸控暫停的腳本斷言。三款的雙指跳最低垂直速度皆為 -360，無記錄到 `pageerror`；按鈕邊界紀錄 `offscreen` 皆為空。原腳本只保留最多三個頁面錯誤，亦沒有以 `offscreen` 作通過條件。

- iPhone 13 橫向，750×342：`passed: true`；[標題](iphone13L-title.png)、[遊戲](iphone13L-play.png)、[暫停](iphone13L-pause.png)。
- Pixel 7 橫向，863×360：`passed: true`；[標題](pixel7L-title.png)、[遊戲](pixel7L-play.png)、[暫停](pixel7L-pause.png)。
- 小 Android 橫向，640×320：`passed: true`；[標題](smallAndroidL-title.png)、[遊戲](smallAndroidL-play.png)、[暫停](smallAndroidL-pause.png)。
- iPhone 13 直向，390×664：腳本只記錄環境和[旋轉提示截圖](iphone13P-title.png)，沒有進行直向玩法或自動斷言。

完整原始輸出見[手機日誌](mobile.log)和[結果 JSON](mobile-controls.json)；退出碼 0。觸控 `special` 按鈕雖列在幾何資料中，腳本沒有實際測試其功能。舊 QA 曾記錄雙指跳偶發失敗、原因未定位；本次三款均通過，並未定位或修復該舊問題。

## 命令與服務

所有命令在 `/tmp/salmon-story-c3-2612` 執行。使用現有 `/tmp/salmon-bear-readonly/node_modules` 和 `/home/ubuntu/.cache/ms-playwright`，沒有安裝或修改共用依賴。開始時 `df -h /home/ubuntu` 顯示可用 416 MB、使用率 100%；`df -i` 顯示根目錄 inode 使用率 23%。

```sh
cd /tmp/salmon-story-c3-2612
df -h /home/ubuntu
df -i
QA="$PWD/docs/qa-story-c3/game"
cp /tmp/salmon-art-props-2-2612/docs/qa-art-props-2/checks/desktop-transit-aware.mjs "$QA/desktop-transit-aware.mjs"
mkdir -p "$QA/tmp" "$QA/xdg-cache" "$QA/xdg-config"
export TMPDIR="$QA/tmp" XDG_CACHE_HOME="$QA/xdg-cache" XDG_CONFIG_HOME="$QA/xdg-config"
export PLAYWRIGHT_BROWSERS_PATH=/home/ubuntu/.cache/ms-playwright
export QA_OUT="$QA" QA_BASE_URL=http://127.0.0.1:5176/
```

使用[只在 QA 目錄內的 Vite 包裝設定](vite-qa.config.mjs)導入原有設定，並將依賴快取指定到 QA 目錄。首次使用 `--configLoader runner` 時，原設定的 `__dirname` 未定義，服務未啟動，HTTP 檢查失敗；兩項均保留在[服務日誌](vite.log)及[健康檢查日誌](health.log)。包裝設定補上原設定所需的 `__dirname` 後，以下第二次啟動成功，HTTP 200：

```sh
node node_modules/vite/bin/vite.js \
  --config docs/qa-story-c3/game/vite-qa.config.mjs \
  --configLoader runner --host 127.0.0.1 --port 5176 --strictPort \
  >> "$QA/vite.log" 2>&1
curl --silent --show-error --fail --output /dev/null \
  --write-out 'HTTP status=%{http_code}, content_type=%{content_type}, remote=%{remote_ip}:%{remote_port}\n' \
  http://127.0.0.1:5176/
```

服務在背景執行；測試依次執行，輸出分別重定向到上述日誌：

```sh
timeout 150s node docs/qa-story-c3/game/desktop-transit-aware.mjs >> "$QA/desktop.log" 2>&1
timeout 210s node scripts/qa/mobile.mjs --controls-only >> "$QA/mobile.log" 2>&1
```

測後確認本次 Vite PID 的命令列，對其發送 `SIGTERM`；5176 不再監聽。僅移除本次在 `game/` 內新建的 `tmp/`、`xdg-cache/`、`xdg-config/`、`vite-cache/` 可重建資料夾。約 19 MB 快取被清理，清理後可用空間 389 MB。細節見[停止及清理日誌](teardown.log)。

## 測試限制

沒有真人手動試玩、實體手機測試、完整關卡通關或部署。腳本只涵蓋所列的遊戲控制和選單，沒有驗證 story-c3 新素材在實際遊戲內的接線、劇情顯示或完整流程。沒有修改遊戲程式或素材，也沒有 commit、push 或操作共享瀏覽器。
