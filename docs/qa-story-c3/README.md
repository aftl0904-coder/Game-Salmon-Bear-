# story-c3 劇情插圖及商場圖示

Branch：`manus/story-c3-2612`。全部新素材，每張生成一次；只交圖片及 QA，沒有修改遊戲程式或接線。畫面目視沒有可讀文字或真實品牌。劇情圖均為 960×540 RGB PNG，八個圖示均為 64×64 RGBA PNG。劇情圖從 2560×1440、圖示從 1920×1920 原稿以最近鄰等比例縮小，沒有裁切。

[18 張並排預覽](preview-all-18.png)：前兩行各五張是第 9、10 關劇情圖；第三、四行各四張是商場圖示。每行由左至右，依以下次序對照。

## 第9關

1. [S9_A 籠車向上](../../public/art/story/S9_A_籠車向上.png)：籠車、路軌與籠中大熊；靜態圖片本身不能呈現上升動作。
2. [S9_B 籠舍有水無水](../../public/art/story/S9_B_籠舍有水無水.png)：一排籠，部分碗有藍色水面、部分碗沒有。
3. [S9_C 籠中噗噗與護目鏡](../../public/art/story/S9_C_籠中噗噗與護目鏡.png)：噗噗在籠內，護目鏡放在旁邊。
4. [S9_D 舊紀錄與獄卒影子](../../public/art/story/S9_D_舊紀錄與獄卒影子.png)：有攤開舊本及影子，但書頁幾乎空白，**看不出記錄內容**；按每張畫一次的要求沒有重畫。
5. [S9_E 打開籠門](../../public/art/story/S9_E_打開籠門.png)：門打開，小動物走出。

## 第10關

6. [S10_A 後巷廢液](../../public/art/story/S10_A_後巷廢液.png)：廢液由渠口流出，兩人避開。
7. [S10_B 冷清大堂](../../public/art/story/S10_B_冷清大堂.png)：畫面是亮著的抽象顯示屏及扳手牌；靜態圖不能驗證歡迎畫面播放。
8. [S10_C 升降機戒備](../../public/art/story/S10_C_升降機戒備.png)：升降機開門，兩人戒備。
9. [S10_D 原稿與摘要](../../public/art/story/S10_D_原稿與摘要.png)：左側動物圖有繃帶作傷情提示，右側是簡化圖示；無文字。
10. [S10_E 頂層門前](../../public/art/story/S10_E_頂層門前.png)：Leon 帶獅子象徵站在門前，遠處天色轉亮。

## 商場招牌

11. [時裝](../../public/art/c2/sign-icons/mall-icon-fashion.png)
12. [鞋](../../public/art/c2/sign-icons/mall-icon-shoes.png)
13. [手袋](../../public/art/c2/sign-icons/mall-icon-handbag.png)
14. [玩具](../../public/art/c2/sign-icons/mall-icon-toys.png)
15. [咖啡](../../public/art/c2/sign-icons/mall-icon-coffee.png)
16. [餐廳](../../public/art/c2/sign-icons/mall-icon-restaurant.png)
17. [電器](../../public/art/c2/sign-icons/mall-icon-electronics.png)
18. [書](../../public/art/c2/sign-icons/mall-icon-books.png)

八張圖示均有透明區域，alpha 範圍 0–254，未強制改成全不透明或二值 alpha。各圖示以物件辨識；款式邊框並非完全一樣，時裝與電器牌有吊繩。這些新圖示暫不在遊戲使用。

## 檢查及限制

- `npm run build`（`tsc && vite build`）通過；有 Vite 的 config loader 及 bundle size 提示，見 `build.log`。
- `npm run validate:data`：13 項通過，見 `validate-data.log`。
- `python3 docs/qa-story-c3/checks/verify-images.py`：18 張 PNG 格式與尺寸通過，八圖示有透明區域；見 `verify-images.log` 及 `checks/assets.json`。
- 獨立圖庫桌面滑鼠與 Pixel 7 橫向模擬器純 touch 重試，均載入 18 張並核對原尺寸；詳見 `asset-browser/results.json`、`smoke.log` 和截圖。首次桌面載入 S9 後，切到 S10 按鈕超時；原始記錄保留於 `asset-browser/first-attempt/`。重試改用空白頁建立獨立圖庫，避免先載入遊戲頁；首次超時原因未完全確認。
- 既有遊戲桌面：注入第4關、勝利狀態等，鍵盤移動、跳躍、商店、休息、賭檔、地圖與前往第5關 smoke 通過；`game/desktop.json`、日誌及截圖在 `game/`。測試腳本的 transit／bike 分支沒有在結果 JSON 記錄實際分支。
- 既有遊戲手機：注入第1關及 specialCharges，以 iPhone 13、Pixel 7 及小 Android 橫向模擬器純 touch 測試各項控制及雙指跳，三款通過；iPhone 直向只截旋轉提示。special 按鈕功能未測。詳細操作與限制見 [game/README.md](game/README.md)。舊雙指跳偶發失敗原因未定位，本次通過不代表已修好。
- Vite 遊戲 QA 首次啟動因測試包裝設定中 `__dirname` 缺失而失敗；調整 QA 包裝後重試通過，原始記錄保留。這不是遊戲修復。

未作真人、實機、完整關卡通關、新素材遊戲接線或劇情顯示驗證。PR 保持 draft，沒有部署。
