// 抓 momo 商品價格與截圖。用法：node scrape.mjs
import { chromium } from 'playwright';
import fs from 'node:fs/promises';

const items = JSON.parse(await fs.readFile('items.json', 'utf8'));
const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Taipei' }));
const day = now.toISOString().slice(0, 10);

await fs.mkdir(`screenshots/${day}`, { recursive: true });
await fs.mkdir('data/daily', { recursive: true });
await fs.mkdir('debug', { recursive: true });

const num = (s) => (s ? Number(s.replace(/,/g, '')) : null);

async function launch() {
  const opts = { headless: true, args: ['--disable-blink-features=AutomationControlled'] };
  try { return await chromium.launch({ ...opts, channel: 'chrome' }); }
  catch { return await chromium.launch(opts); }
}

const browser = await launch();
const context = await browser.newContext({
  locale: 'zh-TW',
  timezoneId: 'Asia/Taipei',
  viewport: { width: 1366, height: 900 },
  userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
});
await context.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => undefined }));

const results = [];
for (const it of items) {
  const url = `https://www.momoshop.com.tw/goods/GoodsDetail.jsp?i_code=${it.i_code}`;
  const page = await context.newPage();
  const rec = { id: it.id, brand: it.brand, product: it.product, bundle: it.bundle, i_code: it.i_code, url, date: day, ok: false };
  try {
    const resp = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    rec.httpStatus = resp?.status();
    await page.waitForTimeout(4000);
    const text = await page.evaluate(() => document.body.innerText);
    rec.title = await page.title();
    const promo = text.match(/促銷價\s*([\d,]+)/);
    const list = text.match(/市售價\s*([\d,]+)/);
    rec.price = num(promo?.[1]);
    rec.listPrice = num(list?.[1]);
    if (rec.price) {
      rec.ok = true;
      rec.unitPrice = Math.round((rec.price / it.units) * 10) / 10;
      rec.piecePrice = it.pieces ? Math.round((rec.price / it.pieces) * 100) / 100 : null;
      rec.discount = rec.listPrice ? Math.round((1 - rec.price / rec.listPrice) * 1000) / 10 : null;
    } else {
      await fs.writeFile(`debug/${it.id}.txt`, text.slice(0, 5000));
    }
    rec.screenshot = `screenshots/${day}/${it.id}.png`;
    await page.screenshot({ path: rec.screenshot, fullPage: false });
  } catch (e) {
    rec.error = String(e.message || e).slice(0, 300);
  }
  await page.close();
  results.push(rec);
  console.log(JSON.stringify(rec));
}

await browser.close();
await fs.writeFile(`data/daily/${day}.json`, JSON.stringify(results, null, 2));
if (!results.some((r) => r.ok)) process.exitCode = 1;
