# hint-fix-1 QA

## Change
Central `notifyMethodBlock` for all method blocks: ding + spark every block; sticky tip ≥2s; 3s debounce; after 8 blocks expose weak side 3s. Tips ≤10 字. BuildingGuard front shield blocks (hit from behind). HP/dmg/speed unchanged.

## Tips
| Enemy | Tip |
|---|---|
| 盾兵 / 龍蝦 / 大廈保安 | 繞去後面打！ |
| 文件櫃 | 等佢開門先打！ |
| 跳跳籠 | 跳起先打！ |
| 鏡影假身 / 假鴞 | 打有倒影！ |
| 攤主 hiding | 打爛個檔！ |
| 機械豬鐵甲 | 打背脊！ |
| 武者節奏擋 | 等破綻先打！ |
| 8 次擋後 | 弱點露出！ |

## Checks
- Front block + tip: PASS (shield/cabinet/guard/lobster/hop)
- Back / open / air correct damage: PASS (1P + 2P girl sword on shield)
- 8-block expose then front damage: PASS
- GIFs under `docs/qa-hint-fix-1/` and `/opt/cursor/artifacts/hint-fix-1-*.gif`
