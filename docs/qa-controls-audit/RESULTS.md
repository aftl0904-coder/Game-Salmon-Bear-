# controls-audit RESULTS

1P PASS **20/20** · 2P PASS **20/20**

手機測試：只准 touch（Playwright `touchscreen.tap` / `TouchInput.pulse`），唔注入 keyboard。  
pads-hide：互動小遊戲期間戰鬥掣（蹲攻跳換絕）隱藏；auto 過場（umbrella／kite／ferry／stealth）無專用小遊戲掣。  
pad 規格：≥44×44、無重疊（dir4 改 diamond 佈局）。

| # | id | 1P | 2P | shot |
|---|----|----|----|------|
| 0 | gacha | PASS | PASS | shots/00-gacha-1p.png |
| 1 | flag | PASS | PASS | shots/01-flag-1p.png |
| 2 | bike-climb | PASS | PASS | shots/02-bike-climb-1p.png |
| 3 | pour | PASS | PASS | shots/03-pour-1p.png |
| 4 | umbrella | PASS | PASS | shots/04-umbrella-1p.png |
| 5 | lantern | PASS | PASS | shots/05-lantern-1p.png |
| 6 | kite | PASS | PASS | shots/06-kite-1p.png |
| 7 | tilt | PASS | PASS | shots/07-tilt-1p.png |
| 8 | ferry | PASS | PASS | shots/08-ferry-1p.png |
| 9 | sashimi | PASS | PASS | shots/09-sashimi-1p.png |
| 10 | memory-pics | PASS | PASS | shots/10-memory-pics-1p.png |
| 11 | goldfish | PASS | PASS | shots/11-goldfish-1p.png |
| 12 | cage-chase | PASS | PASS | shots/12-cage-chase-1p.png |
| 13 | memory | PASS | PASS | shots/13-memory-1p.png |
| 14 | stealth | PASS | PASS | shots/14-stealth-1p.png |
| 15 | recipe | PASS | PASS | shots/15-recipe-1p.png |
| 16 | coffee-tray | PASS | PASS | shots/16-coffee-tray-1p.png |
| 17 | claw | PASS | PASS | shots/17-claw-1p.png |
| 18 | photo | PASS | PASS | shots/18-photo-1p.png |
| 19 | shake | PASS | PASS | shots/19-shake-1p.png |

## 修正摘要（本 ticket）

- `minigamePads`／`TouchControls`：Ⅱ／↓ 等掣 ≥44×44；dir4 改 diamond 防重疊
- 教學 ▶開始／略過：128×48
- 會員／電視搶答 A–D 列高 44、間距 48
- 教學文案：旗戰 W／S·I／K；goldfish＝會員搶答（同實作一致）
- 腳本：`scripts/qa/controls_audit.mjs`
