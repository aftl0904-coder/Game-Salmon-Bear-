# fix-play-7 notes

## 1. ST-06 camera lock (Encounter-1)

- **Lock:** `EncounterController.beginLock` → `cameras.main.setBounds(x0, x1)`.
- **Coords (stage6 Encounter-1):** **x0=2400, x1=3100** (`data/levels/stage6.json`).
- **Cause:** Wave 2 spawns **`s7hop`（跳籠 / HopCage）**. While grounded `airOnly()` → tip「跳起先打！」; if the player never lands mid-air hits, `waveCleared()` never fires and heroes stay clamped in [2400, 3100].
- **Fix:** keep clear-on-wave path; add **45s** auto `finishClear()` while any hero is alive (`ARENA_LOCK_MAX_MS`), destroying remaining tagged enemies and restoring full camera bounds (`destroyTagged` + `clearCameraBounds`).

## 2. s7hop tune

- Species: **`s7hop`**
- Hop travel duration ×2 (280→560 / 420→840) → move speed ×0.5
- Jump interval ×0.8: `HOP_CROUCH_MS` 800→640, `HOP_REST_MS` 900→720
- Other combat numbers unchanged

## 3. 小遊戲練習

- Main menu「小遊戲練習 [P]」→ `PracticeScene`
- 23 games from `minigame-controls.json` names; ↑↓ / tap select; tutorial then play
- Practice discards results — no coins / save / progress

## 4. stall-flag

- Independent red/blue via dedicated pads + `flagPlayerFrame` ignoring mood
- Phone: ignore shared TouchInput ↑↓ for flags (pads only)
- Reaction +1000ms → 2200 / 1900 / 1700; gap +2000ms → 2500 / 2420 / 2360
- Pre-match countdown「3、2、1、開始！」56px / 700ms each
- Mama / Lunbo display ×1.25, clear of pads & cmd text
- QA log: `docs/qa-fix-play-7/report.json` `[flag]` lines + `flag-log`

## 5. stall-pour

- Phone「撳住」pad at top-right `(GAME_W-58, 72)` — clear of mould / jug / bar
- On-screen「撳住＝倒漿　放手＝停」+ arrow hint; `minigame-controls.json` synced
- Phone pour input = attack pad / key only (not whole-screen pointer)

## 6. stall-goldfish

- Centred dark panel (`ui2-panel-dark` or 0.75 fill), stays on-screen
- Question ≥15px, answers ≥14px, word-wrap inside panel
- `answerPlayer` 5800→6800 (+1000ms)

## Evidence

- Phone 844×390: `docs/qa-fix-play-7/*.png`
- Flag independence log: `docs/qa-fix-play-7/report.json`
- `real_flow_s1`: PASS (3/3)
