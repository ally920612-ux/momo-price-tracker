# Fish Oil MOMO Price Tracker

每天自動抓取 momo 上指定魚油品項的價格與截圖，並在網頁上比較各月份的漲跌。

網頁：https://ally920612-ux.github.io/momo-price-tracker/

## 檔案

- `items.json`：追蹤清單（品牌、品項、組數、每組入數、每入粒數、momo 品號）。網頁上的預設順序就是這裡的順序。
- `scrape.mjs`：抓價程式（Playwright）。有「限時折後價」記折後價，沒有才記「促銷價」；另存促銷價與市售價。
- `.github/workflows/scrape.yml`：每天台灣時間 12:00 自動執行；也可在 GitHub 的 Actions 頁面手動執行。
- `data/<id>.csv`：每個品項的每日價格（組合總價）。
- `screenshots/<id>/<YYYY-MM>/<YYYY-MM-DD>.png`：價格變動、當月第一次抓取、抓取失敗時的截圖。
- `index.html`：dashboard 網頁（GitHub Pages）。

## 新增品項

在 `items.json` 加一筆，`id` 用英文小寫與連字號，`units` 是組合的入數、`perUnit` 是每入粒數、`i_code` 是 momo 品號。
