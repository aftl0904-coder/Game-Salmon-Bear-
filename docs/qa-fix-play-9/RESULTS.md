# fix-play-9 QA Results

Viewport: 844×390. Evidence under `docs/qa-fix-play-9/`.

## A — Mall camera follow
- `camera-log.json`: 124 samples, outOfBand=0, screenX in [330, 380.3], lastBoyX=4513 (boss door).
- Shots: `mall-cam-1.png` … `mall-cam-5.png`
- Pass: boy screen-x stayed in [160, GAME_W-260] outside boss.

## B — Pupu follow
- Steps: `pupu-step-1.png` … `pupu-step-3.png`
- Teleport smoke: `pupu-teleport-smoke.png`

## C — Float tips
- Covered by mall run + Stage7 tip clamp in code (24px above head, ≤ GAME_W-280).

## D — Flag race
- Shots: `flag-cmd.png`, `flag-raise-red.png`, `flag-lower-blue.png`, `flag-stats-console.png`
- Console: `movePct=80%` (dealt=20/40 move=16 stay=4) — in 75–85% band.

## E — Bike climb
- Success ~76.9s: `bike-success.png` (+ progress log in `fix-play-9-bike-umb` run)
- AFK ~85s idle (進度 0%, timer 5): `bike-afk-fail.png`
- Rock: `bike-rock.png`, `bike-hit-rock.png`

## F — Umbrella
- Success ~78.7s: `umb-success.png`
- AFK wet fail ~12.5s: `umb-afk-fail.png`
- Hazards: `umb-cloud.png`, `umb-wind.png`, `umb-branch-stun.png`, `umb-puddle.png`

## Build gates
- `npx tsc --noEmit` — pass
- `npm run -s validate:data` — pass
- `npm run -s build` — pass
