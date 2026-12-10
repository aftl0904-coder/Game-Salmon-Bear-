# art-wire-5 append (#208 補畫 + #210 素材接入)

Branch: `cursor/art-wire-5-2610`（接在既有 art-wire-5 之上）。只拎 `manus/art-props-2-2612` @ `a2b971c` 同 `manus/story-c3-2612` 素材，**唔 merge** draft PR。

## 已做

1. **#208**：更新 `11-claw-machine.png` / `10-water-surface.png` → `wired/`；水面左右邊平均後 edge MAE=0，平鋪預覽見 `water-seamless-preview.png`；第10關 flood 用 `aw5-water-*` TileSprite。
2. **#210 S9/S10**：十張劇情圖接入 section enter（同 S8 `showStoryStillThen`）；Boss 前亦用 E 圖；圖集 `stories` 已加十項。
3. **#210 招牌**：八個 `public/art/c2/sign-icons/` 取代第6關程式畫圖示（走廊 labels 對齊八種）。

## 截圖

| 檔 | 內容 |
|---|---|
| `story-s9.png` | 第9關 S9_A 劇情過場 |
| `story-s10.png` | 第10關 S10_A 劇情過場 |
| `gallery-stories.png` | 圖集・故事插圖（含 S9/S10） |
| `stage6-mall.png` | 第6關商場招牌圖示 |
| `claw-machine.png` | 夾公仔機機身（#208） |
| `stage10-water.png` | 第10關水面平鋪 |
| `water-seamless-preview.png` | 水面 3× 重複預覽 |

玩法／數值未改；未 deploy。
