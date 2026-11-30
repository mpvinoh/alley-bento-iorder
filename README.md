# 日和木盒便當｜iOrder 巷弄便當線上訂餐與 LINE 官方帳號快取系統

- 📱 **顧客線上點餐網址**：https://mpvinoh.github.io/alley-bento-iorder/
- 📟 **店家接單後台網址**：https://mpvinoh.github.io/alley-bento-iorder/kitchen.html

專為**巷弄內便當店**打造的輕量、好找餐、免下載線上預訂系統，採用業界轉換率最高的**「公開搜尋網頁 ＋ LINE 官方帳號（LIFF 選單與推播通知）」雙入口共用架構**，並內建 **LINE Pay Online API v3** 線上收款與**店面／傳單專屬 QR Code 立牌產生器**。

## 核心功能亮點

### 1. 🌐 顧客線上點餐端（`/` — 同時相容一般瀏覽器與 LINE LIFF 內嵌開啟）
- **極簡溫潤介面**：留白清爽、高清實拍木盒便當圖卡、單排情境分類（全部／人氣推薦／現炸酥脆／經典滷香／清爽少油）與摺疊式關鍵字快搜。
- **熟客留存雙引擎**：
  - **買 10 送 1 數位集點卡**：綁定手機／LINE 自動累計便當數（幫室友代訂也能一起累點），滿 10 點一鍵 0 元兌換「招牌黃金滷排骨木盒」。
  - **上次點過一鍵再訂** ＋ **明日配菜許願微問卷**（首次投票送 +1 點熟客章）。
- **雙軌防棄單結帳**：
  - **LINE Pay 線上支付**：免驗證秒進單，到店走快取免找零。
  - **到店取餐付款**：首次手機驗證（或綁定 LINE 免驗證），單筆滿 3 個便當（或滿 NT$ 350）自動限制僅開放線上支付防棄單。
- **取餐憑證與巷弄指引**：內建「巷口 7-ELEVEN 轉角實景路線照」與「一鍵綁定 LINE 接收餐點完成推播通知」。

### 2. 📟 店家廚房接單平板後台（`/kitchen.html` — 四分頁清爽設計）
1. **即時接單看板**：Server-Sent Events (SSE) 毫秒級推播新單＋和弦提示音；按「通知顧客可取餐」時自動透過 LINE Messaging API 推播取餐卡片給顧客；現場單須按「收款並入點」才會發放點數。
2. **餐點供應與產能**：主餐一鍵「今日售完」即時同步顧客端；每 10 分鐘時段產能護欄自動分流不爆單。
3. **LINE 整合與傳單 QR 海報產生器**：內建「巷口引流立牌」、「大學生宿舍傳單」、「店內櫃檯立牌」三種一碼雙效向量 QR Code 海報，支援一鍵列印 A5/A4 立牌。
4. **配菜許願與引流統計**：即時統計附近學生與住家最想吃的配菜排行，以及各掃碼／搜尋管道進單佔比。

---

## 本機啟動方式

```bash
npm install
npm start
```
- 顧客點餐頁：`http://localhost:3000/`
- 店家接單後台：`http://localhost:3000/kitchen.html`

---

## 正式串接 LINE 官方帳號與 LINE Pay 步驟

複製 `.env.example` 為 `.env`（或直接於店家後台「💬 LINE 整合與傳單 QR」分頁設定）：

```env
PORT=3000
PUBLIC_BASE_URL=https://你的正式網址

# 1. LINE 官方帳號整合（0元免費申請 LINE Official Account + LINE Developers）
LINE_LIFF_ID=你的LIFF_ID
LINE_CHANNEL_ACCESS_TOKEN=你的Messaging_API_Token
LINE_OA_ADD_FRIEND_URL=https://lin.ee/你的加好友連結

# 2. LINE Pay Online API v3 線上金流（向台灣 LINE Pay 申請合作商店取得）
LINE_PAY_CHANNEL_ID=你的ChannelID
LINE_PAY_CHANNEL_SECRET=你的ChannelSecret
LINE_PAY_ENV=production
```
*(未填寫金鑰時，系統會自動啟用內建的 LINE Pay Sandbox 模擬授權頁與 LINE 推播通知模擬橫幅，方便直接測試完整閉環流程。)*
