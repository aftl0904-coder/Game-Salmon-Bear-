# pupu-ground-1 QA

## Change
噗噗 follow uses foot body + `engine/terrain` support tops (same solids as heroes).
Tall steps / pits trigger a kinematic hop; stuck >2s fades and reappears beside owner.

## Checks
- Stages 1–10 (1P): grounded sink ≤6px PASS (prior sweep)
- Stages 2/4/8 (2P): grounded PASS
- Teleport beside owner after stuck: PASS (dx≈52, alpha restored)
- GIF height-step-s2: pet Y 285→~232 arc→261 on step
- GIF pit-jump-s4: pet hop over pit (py dips to ~222 mid-air)
- GIF height-step-s8 (2P): pet lands on step top 265

## Artifacts
- `docs/qa-pupu-ground-1/height-step-s2.gif`
- `docs/qa-pupu-ground-1/pit-jump-s4.gif`
- `docs/qa-pupu-ground-1/height-step-s8.gif`
