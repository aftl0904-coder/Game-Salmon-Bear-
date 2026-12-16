# fix-play-8b QA evidence

## Checks (local)
- `npx tsc --noEmit` — PASS
- `npm run validate:data` — PASS (14 validators)
- `npm run build` — PASS

## Screenshots (844×390)

| Item | Path | Notes |
|------|------|-------|
| 1 Umbrella leaf/branch | `umbrella-leaf-branch.png`, `umbrella-t30s.png` | Boot preload; branch/leaf sprites |
| 2 Boss vacuum frames | `boss-idle-debug.png`, `boss-suck-debug.png`, `boss-hurt-debug.png` | vacuum-boss-3f @0.5, arcade debug |
| 3 Ferry 5/15/30s | `ferry-t05s.png`, `ferry-t15s.png`, `ferry-t30s.png` | 3 hearts AFK; float-crate / float-log; warn ring |
| 4 Tilt R2/R3 | `tilt-round2.png`, `tilt-round3.png` | R2: 2 blocks; R3: 3 blocks + traps |
| 5 Lantern | `lantern-watch.png`, `lantern-pick.png` | Dim 0.55; own-colour aura; ×1.4 |
| 6 Quiz wrap | `quiz-long-1.png` … `quiz-long-3.png` | advancedWrap + shrink |
| 7 Pause title | `pause-title.png` | 「暫停」above 繼續 |
| 8 Mall walk | `mall-walk/positions.json`, `mall-walk/summary.json` | KeyD; maxDx 59; 0 teleports |

## Mall walk (§8b)
- Method: Playwright `keyboard.down('KeyD')`, sample every 0.5s, **no** `body.reset`
- `maxDx = 59`, teleports = 0
- Path: x≈272 → ≈1489 (continuous; no jumps)

## Boot / art
- Removed duplicate `wind-4f` from `ART_WIRE_8` (was stalling Phaser COMPLETE)
- Hazard stills preload via `preloadArtWire8` in BootScene

## Branch
`cursor/fix-play-8-2610` — see `git log -1 --oneline`
