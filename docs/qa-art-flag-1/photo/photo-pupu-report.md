# 噗噗合照姿勢素材報告

`final.png` 是一張透明背景的五格橫向角色圖，總尺寸為 1280 × 352 像素，每格 256 × 352 像素。`preview.png` 是同一張圖在中性灰底上的合成預覽；已檢視一次。

## 由左至右的姿勢

1. 站立，一隻熊掌在臉旁伸出兩隻手指，做 V 手勢。
2. 站立，一隻張開的熊掌舉過頭頂，另一隻熊掌垂下。
3. 站立，雙掌放在腰側，雙肘向外。
4. 雙臂展開，雙腳彎起分開，呈跳躍姿勢；整個角色比站立格上移。
5. 站立，雙掌在胸前相接，兩掌之間形成心形空隙。

各姿勢均由 AI 獨立生成，沒有複製、鏡像、重畫或重新上色其他姿勢。角色全身位於各自畫格內。站立格腳底對齊至約 y=320；跳躍格最低腳部約在 y=290。最終版由各來源圖等比例最近鄰縮放，再放入各自畫格；未進行背景移除。

## 參考與修訂

角色臉部及衣著參考：`public/art/portraits/pupu.png`。身形及動作參考：`public/art/anim/pupu.png`。製作範圍參考：`docs/bible/art-flag-mini-decisions-20261209.md`。其餘四個姿勢亦參考第一格生成圖，以維持角色外觀。

初次生成使用 `gpt-image-2.5`，五張圖均啟用原生透明背景。共作 **1 次** AI 修訂，使用 `generate_image_variation` 和 `gpt-image-2.5`：針對第二格，將原本位於頭旁的舉起熊掌移高至雙耳上方，保留另一手垂下及角色身分。原始版 `raw-02-raise.png` 和修訂版 `revised-02-raise.png` 均已保留；最終圖採用修訂版。

修訂提示詞原文：

> Edit the FIRST attached full-body Pupu sprite. Change ONLY the lifted arm and paw: lift that same arm further so the entire raised open paw is visibly ABOVE the top of both ears, while keeping it comfortably inset within the transparent canvas. Keep the other arm down and both feet on the same baseline. Preserve the same Pupu identity from the references: identical round orange-yellow bear face, tiny tan muzzle and black nose, dark eyes, round ears, chubby body proportions, warm orange-brown long sleeve shirt and matching shorts. Keep the character full-body, front-facing, cheerful, exactly one bear, same crisp 16-bit SNES pixel-art style, palette and pixel texture. True transparent background. Do not add a background, ground, lines, shadow, symbols, text, flags, red shirt, props, or any second character.

## 已見問題

- 第五格的心形空隙是透明的，會透出使用時的背景，而非胸前衣服；雙掌仍可見地組成心形。
- 第二格為容納舉高的手掌，身體和臉比其他站立格略小。各格的臉部細節與原參考並非逐像素一致，生成版的淺色嘴鼻區較明顯。
- 圖片前景最高 alpha 值為 254，而非 255；中性灰底預覽中角色看起來不透明，但對必須使用完全不透明前景像素的工作流程需要留意。

原圖與一次修訂圖保存在本次工作空間，未加入 repo；本素材未接入遊戲。
