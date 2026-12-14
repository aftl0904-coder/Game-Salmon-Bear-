# bike-climb-1 QA (Review 2 redo)

Viewport: 844×390, CDP `Input.dispatchTouchEvent`.

## Practice「單車上斜」— 5 consecutive good taps

| shot | bike x | bike y | barW | note |
|------|--------|--------|------|------|
| before | 115.2 | 286.4 | 0 | start at GAME_W×0.18 |
| tap-1 | 149.3 | 282.2 | 18 | good 1/12 |
| tap-2 | 183.5 | 272.2 | 36 | good 2/12 |
| tap-3 | 217.6 | 268.6 | 54 | good 3/12 |
| tap-4 | 251.7 | 256.1 | 72 | good 4/12 |
| tap-5 | 285.9 | 253.2 | 90 | good 5/12 |

Bike moves right+up each good; progress bar fills with same ratio `good/(CLIMB_PER_SEG×3)`.

## Map 1→2

`map-1to2-transit-bike.png` — transit scene「去第二關」單車上斜.

## Code

`bikeClimbGame`: visual climb tween only; CLIMB_PER_SEG / CLIMB_WIND / pedal scoring untouched.
