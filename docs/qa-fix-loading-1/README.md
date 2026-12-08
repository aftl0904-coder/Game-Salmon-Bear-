# fix-loading-1

## 改動
1. Loading 噗噗改用 `/art/portraits/pupu.png` + `portrait-cell`（同倫寶／琪寶寶）。
2. 蜜糖樽／進度條移去畫面中上（jar y≈148、進度字 y≈196）；三個主角頭再下移（y≈334–348）；垂直空隙 ≥60px，唔重疊。
3. 遊戲碼已無引用 `pupu-portrait.png`（只剩 docs／scripts 舊 QA 紀錄）；行路 sprite 唔改。

## 證據
- `loading-desktop.png` / `loading-mobile.png`
- `__SAKE_LOADING_HEADS__` pupu.file = `/art/portraits/pupu.png`

## 唔 deploy
