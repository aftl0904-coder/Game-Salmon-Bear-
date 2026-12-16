# fix-play-8 QA evidence

## Checks
- `npx tsc --noEmit` PASS
- `npm run validate:data` PASS
- `npm run build` PASS

## Screenshots (844×390 phone + keyboard)
Under `docs/qa-fix-play-8/` and `/opt/cursor/artifacts/fix-play-8/`:

| Item | Phone | Keyboard |
|------|-------|----------|
| Umbrella play / pause 4-btn | `phone-umbrella-play2.png`, `phone-umbrella-pause2.png` | `kb-umbrella-*` |
| Ferry survival (3♥, ~120s 易) | `phone-ferry-play.png` | `kb-ferry-*` |
| Tilt + pause | `phone-tilt-play.png`, `phone-tilt-pause.png` | `kb-tilt-*` |
| Lantern dim/glow | `phone-lantern-play.png` | `kb-lantern-*` |

## §8b mall walk (1 frame ≈ 1 step)
- `mall-walk/mall-s00.png` … `mall-s44.png` + `positions.json`
- Path 220 → ~2573, **0 teleport anomalies** (dx stays ~52; escalator raises Y near x≈1890)

## §1 duration table
See `docs/fix-play-8-duration-table.md` (includes placeholder art list for Claude).

## Notes
- Practice Esc no longer aborts mid-mini (opens pause instead).
- Real deviceorientation permission is iOS-gated; desktop falls back to arrows.
- New art still pending: leaf/branch/tilt-block/float-*/wave, vacuum-boss-3f, wind-pillar (fallbacks in place).
