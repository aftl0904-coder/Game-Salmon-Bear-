# Kibobo flag-game contestant sheet

`final.png` is a 1536 × 352 RGBA PNG with six equal 256 × 352 cells, left to right. `preview.png` is the same unlabeled strip. Every pose was generated separately; no pose was copied or mirrored. The original generated frames are `raw-01.png` through `raw-06.png`.

The character and style references were `public/art/portraits/kibobo.png` and `public/art/anim/kibobo.png`. The pose and hand requirements came from `docs/bible/art-flag-mini-decisions-20261209.md`.

## Frame order and remaining defects

1. **Both down** — blue is viewer-left, red is viewer-right. No missing or swapped flag seen. The lowered flags have pointed rather than strictly rectangular silhouettes.
2. **Red up, blue down** — red is viewer-right, blue is viewer-left. No missing or swapped flag seen. The flag shapes and sizes differ slightly from frame 1.
3. **Red down, blue up** — red is viewer-right, blue is viewer-left. No missing or swapped flag seen. The lowered red flag is larger than in frame 1.
4. **Both up** — red is viewer-right, blue is viewer-left. No missing or swapped flag seen. The hands and flag sticks are small at final resolution.
5. **Correct / happy** — both flags are down, blue viewer-left and red viewer-right. No missing or swapped flag seen. The figure and lowered flags differ slightly in proportions from frame 1.
6. **Wrong / embarrassed** — both flags are down, blue viewer-left and red viewer-right. No missing or swapped flag seen. The expression reads as worried and blushing, with a closed rather than an open mouth.

The single AI revision targeted facial-identity drift in the embarrassed pose: `raw-06.png` was edited using `raw-01.png` as the face reference, producing `revised-06.png`, which is used in the strip. Revision count: **1**. The frames were proportionally resized with nearest-neighbor sampling and placed into equal cells; no background removal, drawing, overpainting, or mirroring was performed.

The read-tool preview displayed horizontal colored streaks across apparently transparent regions. Spot checks in those regions found alpha-zero pixels in the saved PNG; the cause of the display is unconfirmed. Check the sheet in the target renderer before integration. The generated alpha also contains low-alpha pixels around the artwork. No frame is missing.

透明度以淺色底 alpha 合成檢查：存入本目錄的 `kibobo-preview.png` 沒有呈現檢視器中的橫紋。素材尚未在遊戲內驗證。原圖和修訂圖保存在本次工作空間 `/tmp/art-flag-1-output/flag/kibobo/`，沒有加入 repo。
