# fix-play-5 QA (CDP real touch)

- Viewport: 844×390, deviceScaleFactor 3, isMobile + hasTouch
- Input: Playwright CDP `Input.dispatchTouchEvent` only
- Result: **50/50 PASS** (10 cases × 5)

## Cases
| Case | Result |
|------|--------|
| cutscene-advance | 5/5 |
| move-pads | 5/5 |
| hold-jump | 5/5 |
| flag-tutorials | 5/5 |
| flag-pads | 5/5 |
| flag-sides | 5/5 |
| pupu-follow | 5/5 (maxDy 0 grounded) |
| friend-follow | 5/5 |
| pause-button | 5/5 |
| gacha-gold | 5/5 |

Evidence: `docs/qa-fix-play-5/*.png` + `results.json`
