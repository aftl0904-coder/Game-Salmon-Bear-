# Art-fix-1：八隻候選交審（2026-12-08）

按 Claude 最新指示，每隻最多再修一輪，不以是否完美阻止提交；以下八隻均是**候選，等 Alan／Claude 審核**。本輪每隻各試一次針對性 AI 修圖：七隻新稿未見清楚改善，故保留前一輪候選；試管兵採用新倒地首格。生成原稿保存在本機工作目錄，報告提及的絕對路徑並非 repo 內的檔案。

| 角色 | 獨立 commit | 預覽 | 剩餘問題／未確證 |
| --- | --- | --- | --- |
| 罐頭兵 `s7can` | `6359fdf48e7bdce0f17748972ac591c74d694ab1` | [全動作逐格](s7can/frames.png) · [動畫](s7can/animation.gif) | 擲罐 8→9 格變化較急，原速銜接未確證。 |
| 馴獸師 `s7trainer` | `24f71fb30ce109c6cfd0e1e99cd7c403febb2b0d` | [全動作逐格](s7trainer/frames.png) · [動畫](s7trainer/animation.gif) | 走路左右腳交替不明，部分疲累格牽繩不可辨。 |
| 無人機 `s8drone` | `18f423ee8d1d0541472dd00bfc622f22611a3301` | [全動作逐格](s8drone/frames.png) · [動畫](s8drone/animation.gif) | 正常姿態佔格高約 64.5–67.9%，低於約 80%。 |
| 試管兵 `s8tube` | `9b8d52c6911bc4d625ac7342c32e772f0dd5623e` | [全動作逐格](s8tube/frames.png) · [動畫](s8tube/animation.gif) | 倒地新格與相鄰格的原速銜接尚未確證。 |
| 文件櫃怪 `s8cabinet` | `0101da02e749e07b6ba219e597cf82437c0bfddc` | [全動作逐格](s8cabinet/frames.png) · [動畫](s8cabinet/animation.gif) | 待機佔格高約 67.9–69.9%，低於約 80%。 |
| 獄卒兵 `s9jailguard` | `719adaa5d28aa8203c9686d2efc8423f0f5987d4` | [全動作逐格](s9jailguard/frames.png) · [動畫](s9jailguard/animation.gif) | 走路左右腳交替仍不清，原速未確認。 |
| 鎖匠機械人 `s9lockbot` | `1d652f60adcb92575bc9d21c3a056aa50c882cf4` | [全動作逐格](s9lockbot/frames.png) · [動畫](s9lockbot/animation.gif) | 走路左右腳交替及原速觀感未確證。 |
| 大廈保安 `s10buildingguard` | `b1be5578d124274f786ab7aac3b296f0eaa13067` | [全動作逐格](s10buildingguard/frames.png) · [動畫](s10buildingguard/animation.gif) | 攻擊第 15 格人物比第 14 格縮小。 |

格號均為 0-based。各角色目錄的 `report.json` 保留檢查和修圖紀錄。GIF 依現有或第7關提案索引與 FPS 製作；GIF 10ms 時基有取整誤差，跨動作播放次序不是遊戲狀態機驗證。第8、10關重複索引照原 JSON 保留，不改 JSON 掩飾問題。

## 十隻第一格並排

[彩色預覽](lineup-color.png) · [黑剪影預覽](lineup-silhouette.png)。兩行均由左至右：

1. 跳籠、盾兵、罐頭兵、馴獸師、無人機。
2. 試管兵、文件櫃怪、獄卒兵、鎖匠機械人、大廈保安。

跳籠及盾兵已由 Claude 收貨；餘下八隻只屬待審候選。按各自圖集 `res` 換成相同邏輯尺寸比例，沒有強行縮成一樣高；只看第一格不足以判斷全部動作。

## 本輪回歸與限制

`npm run build`（tsc＋Vite）和 `npm run validate:data`（13 項）均 exit 0。首次桌面在等待 logo scene 逾時；首次手機的 iPhone 橫向已通過，但 Pixel 7 等待 logo scene 逾時，後續機型未執行；失敗紀錄及首次截圖均保留。獨立重測桌面及三款橫向模擬手機 touch 全部 exit 0，逾時原因未定位。詳見 `exit-codes.txt`、`desktop-run.txt`、`mobile-run.txt`、`desktop-retest.txt`、`mobile-retest.txt` 及對應截圖目錄。

遊戲 smoke 是桌面注入第4關、三款橫向模擬手機注入第1關純 touch，並非用新圖完成遊戲；iPhone 直向只截旋轉提示。第7關新圖及 metadata 是素材交接提案，尚未接入；第8–10關原圖同名覆蓋後，1.55 倍顯示縮放、腳底、碰撞及動作狀態機仍需遊戲內核對。真機、真人原速審核和完整遊戲通關均未驗證。

歷史第1關雙指跳偶發未量到跳躍且原因未明；本輪通過與否不能當成已修好。本 PR 保持 draft，不改遊戲程式、不部署、不自行 merge 或 close。
