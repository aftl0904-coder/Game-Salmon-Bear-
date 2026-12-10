# art-wire-6 ACCEPT-16（Alan 逐項 · 前／後對照）

鐵則：無程式畫方塊、無重疊字、無浮空角色。

| # | 項目 | 結果 | Before | After |
|---|------|------|--------|-------|
| 1 | 風箏 kite.png + 線（非紅三角） | PASS | before/01-kite.png | after/01-kite.png |
| 2 | 渡輪角色放大（約船高 1.2–1.5×） | PASS | before/02-ferry-scale.png | after/02-ferry-scale.png |
| 3 | 電梯貼牆、接地面／上層 | PASS | before/03-escalator-wall.png | after/03-escalator-wall.png |
| 4 | 渡輪腳底對齊甲板 | PASS | before/04-ferry-feet.png | after/04-ferry-feet.png |
| 5 | 遮喺頭頂、倫寶可見 | PASS | before/05-umbrella-head.png | after/05-umbrella-head.png |
| 6 | 拎走啡色籃方塊 | PASS | before/06-umbrella-basket.png | after/06-umbrella-basket.png |
| 7a | 雜物→真圖、無「雜物」字 | PASS | before/07a-junk.png | after/07a-junk.png |
| 8b | 台階地磚／木板 tile | PASS | before/08b-floor-tiles.png | after/08b-floor-tiles.png |
| 9c | 商場金屬坑 | PASS | before/09c-mall-pit.png | after/09c-mall-pit.png |
| 10d | 單電梯、無盆栽疊上 | PASS | before/10d-escalator-clean.png | after/10d-escalator-clean.png |
| 11e | 提示字錯開 | PASS | before/11e-tips.png | after/11e-tips.png |
| 12f | 倉庫牆 tile + 遮罩 + 貨架 | PASS | before/12f-warehouse-wall.png | after/12f-warehouse-wall.png |
| 13g | 無半空斜線／切半紫塊 | PASS | before/13g-no-slash.png | after/13g-no-slash.png |
| 14h | Manus 動物籠 | PASS | before/14h-cages.png | after/14h-cages.png |
| 15i | 招牌完整清楚 | PASS | before/15i-sign.png | after/15i-sign.png |
| 16j | 倉庫金屬坑 | PASS | before/16j-warehouse-pit.png | after/16j-warehouse-pit.png |

## Probe 摘要（after 實跑）
- S6：`雜物`=false；metal pit keys 存在；missing=0
- S6 電梯：`aw5-escalator`；plantOnEsc=false；扶手(1920,257)／會員(1510,181) 錯開
- S7：wall=true；skyVis=false；cage=true；sign=森友展銷中心・夜；shelves missing=0

## 本輪額外修正
- 不透明 bake 倉庫牆（清透明漏紫天）
- 金屬坑冷色 bake
- `__MISSING__` sweep 加強；display-stand 來源尺寸檢查
- 吊籠無人機／落地籠改 Manus 籠圖（唔再用灰長方）
- 維修門只保留近距單一 tip（唔疊永久字）
- showIntro body null-guard（防 QA restart crash）
