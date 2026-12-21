# Coffee Mama flag referee

All five original frames were generated successfully with `gpt-image-2.5` using native transparent backgrounds. The final sprite sheet is `final.png`: 1280 × 320 pixels, RGBA, with five horizontal 256 × 320 cells. `preview.png` is an unlabeled 1280 × 320 RGB contact sheet on a pale blue-gray background; the background is for viewing only.

## Frame order

1. Idle, both flags down — `raw-01-idle.png`.
2. Shouting a command, mouth open and both flags down — `revised-02-command.png`.
3. Red raised, blue lowered — `raw-03-red-up.png`.
4. Red lowered, blue raised — `raw-04-blue-up.png`.
5. Both flags raised — `raw-05-both-up.png`.

In every frame, the red flag is in Coffee Mama’s own left hand, on the viewer’s right. The blue flag is in her own right hand, on the viewer’s left.

## References and revision

Character identity and style references:

- `public/art/portraits/coffee-mama.png`
- `public/art/props/mama.png`
- `docs/bible/art-flag-mini-decisions-20261209.md`

The single focused AI revision softened the angry eyebrows in `raw-02-command.png` while retaining the open shouting mouth and lowered flags. The result is saved as `revised-02-command.png` and used in the final sheet. All five unedited generated images remain in this folder. The source images are each 1664 × 2080 pixels.

The sheet was assembled using proportional nearest-neighbor resizing and positioning. Frames were shifted vertically to align the feet. No background removal, artificial drawing, or duplicated poses were used; the visible subjects are not clipped.

## Remaining limitations

The independently generated poses vary slightly in face, body scale and silhouette, so the character may appear to change size during animation. The raised red flag in frame 3 is about five pixels from the upper cell edge. The sheet has true transparent pixels, but its source-generated subject alpha peaks at 254 rather than 255, making the most opaque pixels fractionally translucent.

原始生成圖與修訂圖僅保存在本次工作空間 `/tmp/art-flag-1-output/flag/coffee-mama/`，沒有加入 repo。此素材尚未接入遊戲。
