# fix-play-9d 舉旗高度量度

來源：`flagRace().measure()` → `docs/qa-fix-play-9d/flag-measure.json`

公式：`PLAYER_H = REF_H × 0.85 × (REF_FILL / PLAYER_FILL) × 1.05`  
- `REF_FILL` = 155/160（裁判 sheet alpha bbox）  
- `PLAYER_FILL` = 286/352（lunbo sheet alpha bbox）  
- `1.05×`：補償 lunbo 相對肥熊裁判嘅視覺瘦削

| | 裁判 | 玩家 |
|---|---|---|
| Display height | 137px | 146px |
| 估計可視高度 | 133px | 119px |
| 可視比（玩家／裁判） | — | **≈ 0.89（~85% 目標，含 1.05 視覺補償）** |

手／旗桿底：四張 `flag-*.png` 紅點重疊（`leftHand` ≡ `flagRedBase`，`rightHand` ≡ `flagBlueBase`）。
