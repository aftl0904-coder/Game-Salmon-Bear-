# art-fix-2 朋友熊交接

分支 `manus/art-fix-2-2612`；[PR #201](https://github.com/aftl0904-coder/Game-Salmon-Bear-/pull/201) 保持 draft。每隻原創新畫並修訂一輪，收貨與否由 Alan／Claude 決定。

[11 隻彩色並排](lineup.png) 取各角色開心格，左至右次序與下表相同。[全部 44 個動作格](all-poses.png) 每行一個角色、上下次序與下表相同；由左至右為困籠待機、救出開心、揮手、坐低。這是逐格靜態總覽，每個動作只有一格，不是連續動畫。預覽圖由實際交付圖格排出，沒有額外繪畫角色。

| 角色 | Commit | 每格尺寸 px | 個別四格預覽及紀錄 | 主要待審問題 |
| --- | --- | --- | --- | --- |
| huihui 熊仔 | `e403008` | 360×384 | [預覽](huihui/preview.png)／[紀錄](huihui/README.md) | 揮手像摸頭；籠內熊較小並受遮擋。 |
| guard 英國熊 | `c89e80a` | 320×512 | [預覽](guard/preview.png)／[紀錄](guard/README.md) | 籠較原圖窄長，四格胸飾與臉有少量差異。 |
| denim 小熊仔 | `3a66fbd` | 320×448 | [預覽](denim/preview.png)／[紀錄](denim/README.md) | 無籠姿勢吊帶褲偏鮮藍、雙扣與原圖不同；揮手似舉拳。 |
| brownie 招積熊 | `892fae4` | 448×448 | [預覽](brownie/preview.png)／[紀錄](brownie/README.md) | 開心格雙手未完全高過頭；腳底位置比初稿高 15px。 |
| shiba 柴柴 | `64b3761` | 344×368 | [預覽](shiba/preview.png)／[紀錄](shiba/README.md) | 揮手改成坐著舉爪，仍略擬人化。 |
| snowcat 北極熊 | `0d79c4d` | 448×440 | [預覽](snowcat/preview.png)／[紀錄](snowcat/README.md) | 揮手靠近嘴部，歡呼格掌墊仍較明顯。 |
| ginger 薑餅 | `75a9652` | 336×368 | [預覽](ginger/preview.png)／[紀錄](ginger/README.md) | 困籠蝴蝶結仍較小，針織感不足。 |
| fleecy 大 pat 熊 | `58056bf` | 304×368 | [預覽](fleecy/preview.png)／[紀錄](fleecy/README.md) | 籠遮住部分身體；揮手有動作線，站姿由 AI 推演。 |
| kuro 喵仔 | `c0c08ab` | 416×560 | [預覽](kuro/preview.png)／[紀錄](kuro/README.md) | 鬚仍偏短、表情較鮮明，揮手有極淡殘點。 |
| gnome 聖誕伯伯 | `ad4f767` | 416×448 | [預覽](gnome/preview.png)／[紀錄](gnome/README.md) | 籠欄與鎖遮腰帶，帽尖貼近籠頂，雙手抓欄。 |
| tigercub 虎仔 | `5fe8b3e` | 360×384 | [預覽](tigercub/preview.png)／[紀錄](tigercub/README.md) | 圓耳大多被帽遮住，藍帽偏鮮；未完全符合原造型。 |

原圖在 `public/art/friends/`，原圖未覆蓋。新圖與交接 JSON 在 `public/art/friends-hd/<id>.png` 及同名 `.json`，未接遊戲或角色集。每格畫布另留籠子及動作空間，並非指定遊戲 runtime 尺寸。PNG 是真透明 RGBA，但各圖最高 alpha 都是 254，部分有極淡殘點；接線時須檢查。各圖格的尺寸、alpha 和 SHA-256 見 [量度結果](measurements.json)。

噗噗原 22 格 commit `cd80238`；額外兩格 commit `060903d`。[22 格預覽](../pupu/preview.png)、[原動作播放](../pupu/actions.gif)及[跳起／落地預覽](../pupu/jump-land-preview.png)。新增跳起／落地兩格按 Alan 確認暫不接線，原 JSON 未改。

## 驗證與限制

全部素材加入後，`npm run build`（tsc＋Vite）及 `npm run validate:data`（13 項）通過；build 保留既有 Vite 警告。[測試紀錄及截圖](final-qa/) 附有退出碼和原始 log。

桌面以注入第 4 關場景後的鍵盤操作測試移動、跳躍、結算及轉場。三款橫向模擬手機以純 touch 檢查控制、雙指跳及暫停；直向只檢查轉向提示。另有桌面鍵盤及模擬手機觸控的獨立素材預覽，成功載入 11 張新圖與 JSON，並從困籠切至坐姿；這不是遊戲內接線測試。

未驗證實機、真人完整通關或各新朋友圖在遊戲中的效果。第 1 關雙指跳曾偶發未量到，原因未定位，不視為已修好。
