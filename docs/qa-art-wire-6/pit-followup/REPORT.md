# Pit follow-up（補 [QA pit screenshot verify] 未完成項）

方法：Playwright（唔再用易斷線嘅 desktop Chrome scroll）

| ID | 項目 | 結果 | 證據 |
|----|------|------|------|
| E1 | Stage1 泥坑 aw6-pit-wall/floor-dirt @x≈700 | PASS | E1-stage1-dirt-pit.png · pit keys 齊 · missing=0 |
| E2 | Stage6 金屬坑 aw6-pit-wall/floor-metal @x=1560 | PASS | E2-stage6-metal-pit.png · pit keys 齊 · missing=0 |
| F1 | 極端連打後仍 play | PASS | F1-extreme-after.png · stillPlay=true |
| G1 | 重開 Stage6 + aw6-bench | PASS | G1-restart-s6.png · hasBench + metal pit |

總結：SUMMARY pass=true
