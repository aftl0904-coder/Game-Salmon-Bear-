# 切開的三文魚素材

這是一張獨立遊戲道具圖：同一條三文魚分成左邊魚尾半身和右邊魚頭半身，切面露出橙色魚肉。兩半保存在同一個畫格內。

## 檔案與尺寸

- `final.png`：交付素材，256 × 256 像素，RGBA 透明 PNG。
- `preview.png`：將交付素材合成在中性灰底的 256 × 256 像素預覽；灰底不在交付素材內。
- `raw.png`：AI 原稿，1920 × 1920 像素，RGBA。
- `revision.png`：唯一一次 AI 修訂稿，1920 × 1920 像素，RGBA。

使用 `gpt-image-2.5` 和原生透明背景生成原稿，再以同一模型修訂一次。修訂重點是移除魚身外的橫向雜線，並保持兩半魚的外觀及間隔。最終圖由修訂稿等比例以最近鄰方式縮至 256 × 256；預覽只作中性底色合成。沒有以程式繪圖、去背或修改內容。

## 視覺參考

參考了下列既有素材的輪廓、色彩和像素風格；游動魚的兩張圖用作生成參考。原有素材沒有被修改。

- `public/art/minigames/salmon-half-left.png`
- `public/art/minigames/salmon-half-right.png`
- `public/art/minigames/salmon-swim.png`
- `/tmp/art-flag-1-output/sashimi/salmon-swim/preview.png`
- `docs/bible/art-flag-mini-decisions-20261209.md`

## 已知限制

已檢視一次最終預覽，兩半與切面可辨認，預覽中未見明顯背景雜線。每半各有一個較明顯的背鰭，合起來與真魚的鰭部解剖不完全一致。原成圖的魚頭與魚尾位於同一張圖；另有可獨立移動的兩張裁切衍生檔。Alpha 最大值為 254，而非 255；前景像素最高不透明度約為 99.6%。素材尚未接入遊戲或測試碰撞。

原圖與一次修訂圖保存在本次工作空間，未加入 repo；本素材未接入遊戲。

另從同一成圖於 x=138 的空隙直接裁出 `salmon-half-tail.png` 和 `salmon-half-head.png`；各自保留原 256×256 畫布及原錨點，兩張重疊後所有有 alpha 的像素與原圖相同（完全透明區的 RGB 可能不同）。這是裁切，不是新繪畫。
