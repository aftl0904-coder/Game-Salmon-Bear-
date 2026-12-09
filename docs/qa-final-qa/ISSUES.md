# final-qa 問題清單

## 已修（真 bug）

1. **高 · `storyDepth.ts` 對白 skip／銷毀後 `drawImage` null**  
   略過或銷毀對話盒時，pending tick 仍 `setText`，Phaser 4 Text 內部 canvas 已空 → `Cannot read properties of null (reading 'drawImage')`（第8關 S8 對白重現率高）。  
   修法：`show()` 加 active／root 檢查 + try/catch。

## 已確認唔係 bug／測試通過

- 第1→10關＋結局（1P／2P）：可 boot、可操作、無黑畫面／軟鎖；結局 `ending-c2` 可開。
- 20 個小遊戲：教學 UI、略過→bronze、完成→gold＋紀念章解鎖、live start 通過。
- 舊存檔第7關「待續」：`migrateC3Progress` → `maxStage≥8`、`nextStage=8`，可入第8關；圖集既有解鎖唔會清。
- 打完第10關（`maxStage=10` + `c2-cleared`）：圖集敵人 23/23、Boss 10/10、場景 10/10、插圖／故事 32/32。
- README production URL 已改 `salmonbearv3.vercel.app`。
- 手機橫向（iPhone 13／Pixel 7）：第1、5關雙指跳（右＋跳）通過；第8／10關出生點可能被關／環境卡住（鍵盤亦郁唔到），向前移開後可操作——屬關卡設計非控制失效。
- Transit：略過教學（Enter）→ 評級 → 入下一關可完成（需等評級自動／撳 Enter）。

## 問題清單結論

除上述已修嘅 `storyDepth` crash 外：**冇**其他要改數值／故事／美術嘅真 bug。
