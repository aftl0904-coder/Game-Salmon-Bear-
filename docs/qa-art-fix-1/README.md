# Art-fix-1 QA（2026-12-08，未完成）

分支由最新 main `549728765181360031204f2cfac5b9092632c6d7` 快進開始；本單沒有修改遊戲程式或部署。

## 交付進度與候選預覽

第7關跳籠 `s7hop`（`8b274b5`）、盾兵 `s7shield`（`5830848`）各 20 格、232×114／格、20×1、RGBA，已逐隻提交。旁邊 JSON 是新素材的交接提案，不是既有 runtime 規格；遊戲尚未接入。`two-character-frames.png` 為這兩隻的 20 格預覽。

`preview-draft-color.png` 和 `preview-draft-silhouette.png` 是**十隻候選的第一格試稿**，不是十隻已完成的交付或遊戲畫面；只用作看外形。從左至右：`s7hop`、`s7shield`、`s7can`、`s7trainer`、`s8drone`、`s8tube`、`s8cabinet`、`s9jailguard`、`s9lockbot`、`s10buildingguard`。按各自 res 的邏輯尺寸等比例擺放，沒有為了預覽把所有角色縮成同高。預覽中的後八隻尚未提交圖集或替換現有遊戲資產，亦不能用一格預覽證明動畫品質。

| 未完成角色 | 已發現的主要問題 |
| --- | --- |
| s7can | 行走缺乏清晰交替腳步；兩格擲出前姿勢太相近。 |
| s7trainer | 行走未能清楚交替，部分動作缺牽繩；一個受傷格不清楚。移除橙色特效的修改稿仍未合格。 |
| s8drone | 四支螺旋槳辨識不足；本體僅約佔格高 38–46%，低於約 80% 要求。 |
| s8tube | 行走缺清楚交替步伐，部分姿勢手持試管不清楚。 |
| s8cabinet | 站姿只佔約 46–55% 格高；預警門及衝撞動作不夠清楚。 |
| s9jailguard | 部分格缺警棍或出現多支警棍，動作不一致。 |
| s9lockbot | 步伐不清楚，受傷格似有多餘手臂，部分動作位置跳動。 |
| s10buildingguard | 一格沒有盾，部分對講機不清楚，預警／攻擊及尺寸一致性不足。 |

這些試稿也有不同程度軟邊、多色或低透明度雜點。已保留候選稿與報告，不能因機械分格通過而當成美術合格。`frame-check-four-candidates.json` 只記第7關四份初稿的格數、透明邊界、像素 bounds 及雜湊，並非 runtime 驗收。

## 已驗證

`npm run build`（含 tsc、Vite）exit 0，見 `build.txt`；Vite 有既存的未來版本 configLoader 警告。`npm run validate:data` 13 項通過，見 `validate-data.txt`。這是在兩隻第7關素材放入後測試，並不驗證其餘八份候選。

獨立素材預覽：桌面滑鼠及 640×360 模擬手機以 touch 操作，跳籠和盾兵各 20 格逐一渲染，均有像素及正確格號；見 `asset-preview.json`、`asset-preview.txt` 和 `desktop-*`／`mobile-touch-*` 截圖。首次手機截圖底部被 viewport 截走，保存在 `preview-first/`；重截時先捲動畫面，角色完整。預覽不是遊戲。

現有遊戲桌面 smoke：注入第4關後以鍵盤測移動、跳、結算、商店、休息、賭檔、地圖及跳過轉場到第5關，重測通過，見 `desktop-retest/`。初測在新加入的 transit 教學畫面超時，舊測試只等 bike/play；失敗截圖和 `desktop-run.txt` 保留。重測只更新工作樹外臨時測試腳本，不改遊戲。

現有遊戲手機 smoke：模擬 iPhone 13 橫向 750×342、Pixel 7 橫向 863×360、細 Android 橫向 640×320，以 touch 測移動、跳、攻擊、蹲、切武器、右＋跳雙指及暫停均通過；見 `mobile-run.txt`、`mobile-controls.json` 和截圖。使用自動注入第1關場景，不是由選單自然完成全關。iPhone 直向只拍旋轉提示。

## 未驗證／接入注意

第7關兩隻新圖未接入；獨立預覽不是 Phaser 內的動作、定位或命中判定。第8–10關新圖尚未合格及替換。最新 main 的 `C2_SHEET_DISPLAY_SCALE = 1.55` 放大既有第8–10關素材；若保持此倍率，新 80% 填高的 352px／res4 站姿約為 109 邏輯 px，舊例子 s8drone 約 62、s10buildingguard 約 74。實際尺寸、腳底、碰撞及視覺比例需 Cursor 接線時核對，本單不改程式。

全部測試為電腦模擬，未做真機、真人或完整遊戲通關。歷史第1關細 Android、Pixel 7 雙指跳各曾一次未量到跳躍，重試通過但原因未明；今次通過不代表已修好。

本單未經 Alan 指示不 merge。十隻完成版彩色及黑剪影並排圖仍未有；上述預覽明確只代表候選。
