# art-props-2 兩項補畫（2026-12-10）

Claude 要求在 #208 同一 branch 補畫夾公仔機及水浸水面，各成功生成一次，無重畫。原版仍可從前一 commit 查閱；遊戲程式沒有改動或接線。

[夾公仔機](../../../public/art/art-props-2/11-claw-machine.png)：384×192，左右各一格、每格 192×192。左格是正面機身，玻璃箱內有公仔與吊爪，下面有搖桿及出口；右格是獨立爪。機身圖已含吊爪，獨立爪比機內爪大，日後疊加時需處理大小及避免重複。

[水浸水面](../../../public/art/art-props-2/10-water-surface.png)：154×66，左右各一格、每格 77×66。高度約 64px；為保持一次生成原稿比例而使用 66px。兩格來自同一張連續水體的左右兩半，有不同波紋，並非獨立生成的兩張圖。

[水面重複預覽](water-repeat-preview.png) 把兩格各自水平重複三次。水體覆蓋左右邊和底部，目視無透明斷縫；左右邊並非像素完全一致，第一格在接駁邊的中性背景合成平均 RGB 差約 5.15，內部相鄰像素差約 3.49，第二格分別約 3.63 和 3.33。遊戲內平鋪及兩格波動切換觀感未驗證。

## 自動測試

- `npm run build`：TypeScript 與 Vite 建置通過，原始輸出及警告見 `build.log`。
- `npm run validate:data`：13 項通過，見 `validate-data.log`。
- 全部 37 個 PNG 的 RGBA、尺寸、透明像素和各格非空通過，見 `image-check.log` 及上一層 `checks/image-check.json`。
- 獨立圖庫：桌面滑鼠與 Pixel 7 橫向模擬手機純 touch 均成功載入 37 項及核對尺寸，無頁面或素材 HTTP 錯誤；見 `asset-browser/results.json`、截圖和 `gallery.log`。
- 既有遊戲桌面：注入第4關及勝利狀態；鍵盤移動、跳、過關選單與前往第5關等 smoke 通過，見 `game/desktop.json`、截圖和 `desktop.log`。
- 既有遊戲手機：注入第1關；iPhone 13、Pixel 7 和 640×320 小 Android 三款橫向模擬器純 touch 操作及雙指跳 smoke 通過；iPhone 直向只看轉向提示。見 `game/mobile-controls.json`、截圖和 `mobile.log`。過往雙指跳偶發失敗原因未定位，本次通過不等於已修好。

未作真人、實機、完整關卡通關及素材接入驗證；自動化遊戲測試只覆蓋注入狀態後的列明動作。PR 保持 draft，沒有部署。
