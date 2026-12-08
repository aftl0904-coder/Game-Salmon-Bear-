# art-fix-2 素材與 QA

- Base：`main` `7e5a5e4d357c0fa591de5806248a9732c0b3a01c`。
- 噗噗：以 `public/art/portraits/pupu.png` 為新版造型參考，原圖集為 `public/art/anim/pupu.png`。保留 `data/anim/pupu.json` 的橫排 22 格、每格 116×126 及現有動作格序。
- 現有動作依次為 idle 3、walk 4、cute-pose 3、tackle 4、hollow-idle 3、wake-up 5；沒有 jump 或 land。`GameScene` 找不到 `pupu-jump` 時會用 walk。Alan 確認另外畫跳起及落地兩格，暫時不接線；不更改 JSON 或遊戲程式。
- 11 隻朋友按原有 `public/art/friends/` 外形重畫，每隻 4 格、附 JSON；不改現有單格貼圖的接線。新圖集只有後續接線後才會在遊戲中動起來。
- `baseline/` 是修改素材之前在上述 main 做的基準測試，並非新素材驗收。建置及資料檢查的結果見 build、validate-data logs。電腦以注入方式進入第 4 關再用鍵盤操作；手機用模擬觸控測試，截圖及 logs 同目錄。不是實機或真人完整通關。完成素材後需另跑驗收。
- 不修改遊戲程式，不部署；PR 保持 draft。
