# art-wire-5 RESULTS

Manus `art-props-2` wired via `public/art/art-props-2/wired/` (seamless floors/conveyor/water, solid closed gate, mud scaled). Auto cutscenes + coffee-tray stick figures use #204 Manus character sheets. Collision / gameplay numbers unchanged.

## Screenshots

| shot | path |
|------|------|
| stage4 | `docs/qa-art-wire-5/stage4.png` |
| stage6 | `docs/qa-art-wire-5/stage6.png` |
| stage6-escalator | `docs/qa-art-wire-5/stage6-escalator.png` |
| stage7 | `docs/qa-art-wire-5/stage7.png` |
| stage8 | `docs/qa-art-wire-5/stage8.png` |
| stage9 | `docs/qa-art-wire-5/stage9.png` |
| stage10 | `docs/qa-art-wire-5/stage10.png` |
| stage10-elev | `docs/qa-art-wire-5/stage10-elev.png` |
| stall-tilt | `docs/qa-art-wire-5/stall-tilt.png` |
| stall-lantern | `docs/qa-art-wire-5/stall-lantern.png` |
| stall-memory | `docs/qa-art-wire-5/stall-memory.png` |
| stall-claw | `docs/qa-art-wire-5/stall-claw.png` |
| auto-umbrella | `docs/qa-art-wire-5/auto-umbrella.png` |

Artifacts also copied under `/opt/cursor/artifacts/art-wire-5-*.png`.

## textures (post-Boot rest pack)

All `aw5-*` keys + `s6-floor-*` / `s7-floor-*` aliases present after Boot `COMPLETE` (QA waits for `aw5-floor-mall` + floor aliases + `aw5-char-lunbo`).

## Notes

- Claw cabinet uses Manus sheet when loaded; ticket notes Manus may still redraw claw.
- Warehouse floors no longer overwrite Manus tiles (`makeWarehouseFloors` skips existing keys).
- QA: `QA_BASE_URL=http://127.0.0.1:4521/ node scripts/qa/art_wire_5.mjs`
