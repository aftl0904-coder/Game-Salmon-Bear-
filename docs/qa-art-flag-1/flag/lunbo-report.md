# Lunbo flag-game contestant sheet

- Final: `/tmp/art-flag-1-output/flag/lunbo/final.png` — RGBA PNG, 1536 × 352 pixels, six horizontal 256 × 352 cells.
- Preview: `/tmp/art-flag-1-output/flag/lunbo/preview.png` — unlabeled and pixel-identical to the final sheet.
- References: `public/art/portraits/lunbo.png`, `public/art/anim/lunbo.png`, and `docs/bible/art-flag-mini-decisions-20261209.md`.
- Generated with `gpt-image-2.5`, using native transparent PNG output. Six separate generated frames were resized proportionally with nearest-neighbor sampling to 234 × 312 and placed within equal cells with feet approximately aligned. No pose was copied or mirrored to create another.
- One AI revision: `/tmp/art-flag-1-output/flag/lunbo/revised-06.png`, based on `raw-06.png`, targeted the small pole nubs protruding past the outer edges of the two lowered flags. The revised image is used for frame 6. Original images `raw-01.png` through `raw-06.png` and the revision are retained in this directory. Revision count: **1**.

## Frame order and remaining defects

Character-relative left and right apply throughout: red is in Lunbo's left hand (viewer right), blue in his right hand (viewer left). All six frames are present and both flags are visible.

| Cell | Intended and observed state | Remaining defects |
| --- | --- | --- |
| 1 | Both flags down; neutral. | No apparent flag-state or hand-side defect. |
| 2 | Red up, blue down. | No apparent flag-state or hand-side defect. |
| 3 | Red down, blue up. | No apparent flag-state or hand-side defect; the raised blue fabric has an angular rather than perfectly rectangular silhouette. |
| 4 | Both flags up. | No apparent flag-state or hand-side defect. |
| 5 | Correct/happy, both flags down. | No apparent flag-state or hand-side defect. |
| 6 | Wrong/embarrassed, both flags down; revised. | No apparent flag-state or hand-side defect; the expression can also read as worried or sad. |

Across the strip, independently generated proportions and head positions vary slightly despite the aligned feet. Native alpha is not binary: the sheet contains low-alpha pixels and has a maximum alpha of 254, so faint edge/halo artifacts may remain. A rendering in the inspection tool displayed horizontal color bands, but sampled cell-edge pixels are fully transparent; inspect in the target game's normal alpha compositor if concerned. The artwork was not programmatically cleaned or overpainted.

透明度用淺色底 alpha 合成檢查：存入本目錄的 `lunbo-preview.png` 沒有呈現檢視器中的橫紋。素材尚未在遊戲內驗證。原圖和修訂圖保存在本次工作空間 `/tmp/art-flag-1-output/flag/lunbo/`，沒有加入 repo。
