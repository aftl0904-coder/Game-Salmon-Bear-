# transit-trim RESULTS

## 已確認事實
- 可玩保留：1→2 單車上斜、5→6 砌回憶、6→7 追籠車（BikeScene）、9→10 合照（仍開教學）。
- 自動過場（約 5.2s，可略過）：2→3 撐傘、3→4 風箏、4→5 小輪、7→8 避燈、8→9 端咖啡。
- 舊 `umbrellaGame` / `kiteGame` / `ferryGame` / `stealthGame` / `coffeeTrayGame` 仍在 `transitMinigames.ts`，TransitScene 唔再叫。
- 略過／睇完自動過場 → gold → 紀念章 unlock（gallery 數量照舊）。
- 1P／2P／手機 smoke：transit scene 可開。

## 證據
- `docs/qa-transit-trim/auto-*.png`（5 張）
- `docs/qa-transit-trim/results.json`（fails: 0）

## 估計
- 世界地圖→過場→入關與既有 `WorldMapScene`／`TRANSIT_BY_LEG` 路徑一致。

## 未驗證
- 人手由世界地圖連續打完 1→10 全過場。
