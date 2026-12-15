# art-wire-8 notes

## D2 sign choice
Uses **`sign-board.png`** (board + post in one). Does **not** add `deco-sign-post` when `sign-board` is present. Falls back to `sign-hanging` + ropes + `deco-sign-post` only if `sign-board` is missing.

## F practice mapping
- **扭蛋 (`gacha`)** launches `GachaScene` (wheel stop /「停！」). It is **not** `timingGame`（睇火候／火爐條）. Medal kind is `timing` in data, but the scene UI is the gacha wheel, not the fire bar.
- **追籠車 (`bike-cage-chase`)** launches `BikeScene` with `{ to: 7 }` (chase mode).
- Both set `practiceReturn` and return to PracticeScene without writing charm/coin progress.

## C shop icons
Gear **劍** is `who: 'girl'` only; **三文魚槍** is `who: 'boy'` only. A 1P boy shop shows 5 rows (heart / gun / armour / boots / charm) — sword appears when shopping as 琪寶寶. `gear-shield.png` unused (no stock).

## Missing props
All ticket B props found (`umbrella`, `kite`, `ferry`, `cutting-board`, lantern colours). No extra gameplay objects invented.
