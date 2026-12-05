# fix-loading-1

## 改動
1. Loading 噗噗改用 `/art/portraits/pupu.png` + `portrait-cell`（同倫寶／琪寶寶）。
2. 蜜糖樽／進度條移去畫面中段；三個主角頭下移；中間朋友讓位，垂直 AABB 唔重疊。
3. 全 repo 遊戲碼只得 `loadingHeads.ts` 用舊 `pupu-portrait.png`（已換）；行路 sprite 唔改。

## 證據
- `loading-desktop.png` / `loading-mobile.png`
- `__SAKE_LOADING_HEADS__` pupu.file = `/art/portraits/pupu.png`

## 唔 deploy
