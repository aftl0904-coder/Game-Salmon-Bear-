# fix-play-9 QA Results

Viewport: 844×390. Evidence under `docs/qa-fix-play-9/`.

## A1 — Encounter cam pan + walls (replaces original A)
- `camera-log.json`: true-flow mall walk into Encounter-1 (2400–3100) and clear.
- outOfBand=0 (excluding pan windows), bigJump=0, hadLock/hadPan=true.
- Shots: `a1-cam-lock-enter.png`, `a1-cam-locked.png`, `a1-cam-unlock.png`
- Code: `beginEncounterCamLock` / `endEncounterCamLock` pan ~0.8s then setBounds; invisible walls; enemy spawn inside [x0,x1]; 45s auto-clear keeps pan unlock.

## A2 — Invisible platforms / hanging tips
- Debug (hitbox + terrain overlay): `a2-debug-entry.png`, `a2-debug-quiz.png`, `a2-debug-pillar.png`
- Solids dump: `a2-solids-dump.json` (hanging boards decoOnly / no body; orphanArcade=0)
- Jump under tips: `a2-jump-quiz-sign.png` (lands floor, stuckOnTip=false), `a2-jump-pillar-sign.png` (upper-deck with art at 2010, not tip float)
- Removed escalator-overhang invisible collision / orphan bridge; membership coin platform moved off stall hanging tip.

## A3 — Non-lock camera band
- Outside lock/pan: boy screen-x in [160, GAME_W-260]; hard scroll (no deadzone lag).

## B — Pupu follow
- `pupu-step-1.png` … `pupu-step-3.png`, `pupu-teleport-smoke.png`

## C — Float tips
- Stage7 tip clamp + max 3 LIVE_FLOATS (prior commit).

## D — Flag race
- `flag-cmd.png`, `flag-raise-red.png`, `flag-lower-blue.png`, `flag-stats-console.png`
- movePct ≈ 80% in 75–85% band.

## E — Bike climb
- `bike-success.png`, `bike-afk-fail.png`, `bike-rock.png`, `bike-hit-rock.png`

## F — Umbrella
- `umb-success.png`, `umb-afk-fail.png`, `umb-cloud.png`, `umb-wind.png`, `umb-branch-stun.png`, `umb-puddle.png`

## Build gates
- `npx tsc --noEmit` — pass
- `npm run -s validate:data` — pass
- `npm run -s build` — pass
