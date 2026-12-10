// 每日抓取 momo 商品價格。用法：node scrape.mjs
// 價格規則：有「限時折後價」記折後價，沒有才記「促銷價」；另存促銷價與市售價。
// 截圖規則：價格變動、當月第一次抓取、抓取失敗時才截圖。
// 資料：data/<id>.csv　截圖：screenshots/<id>/<YYYY-MM>/<YYYY-MM-DD>.png
import { chromium } from 'playwright';
import fs from 'node:fs/promises';

const HEADER = 'date,price,promo_price,list_price,price_type,status,screenshot';
const RETRIES = 3;          // 第一次 + 重試 2 次
const ALERT_STREAK = 3;     // 連續失敗幾天要通知

const items = JSON.parse(await fs.readFile('items.json', 'utf8'));
const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(new Date()); // YYYY-MM-DD
const month = day.slice(0, 7);
const num = (s) => (s ? Number(s.replace(/,/g, '')) : null);

async function readCsv(file) {
  try {
    const lines = (await fs.readFile(file, 'utf8')).trim().split(/\r?\n/);
    const head = lines[0].split(',');
    return lines.slice(1).filter(Boolean).map((l) => Object.fromEntries(l.split(',').map((v, i) => [head[i], v])));
  } catch { return []; }
}
const toLine = (r) => [r.date, r.price ?? '', r.promo_price ?? '', r.list_price ?? '', r.price_type ?? '', r.status, r.screenshot ?? ''].join(',');

async function launch() {
  const opts = { headless: true, args: ['--disable-blink-features=AutomationControlled'] };
  try { return await chromium.launch({ ...opts, channel: 'chrome' }); }
  catch { return await chromium.launch(opts); }
}
const browser = await launch();
const context = await browser.newContext({
  locale: 'zh-TW', timezoneId: 'Asia/Taipei', viewport: { width: 1366, height: 900 },
  userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
});
await context.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => undefined }));

const alerts = [];
for (const it of items) {
  const csv = `data/${it.id}.csv`;
  const history = (await readCsv(csv)).filter((r) => r.date !== day); // 同一天重跑時覆蓋
  const lastOk = [...history].reverse().find((r) => r.status === 'ok');
  const url = `https://www.momoshop.com.tw/goods/GoodsDetail.jsp?i_code=${it.i_code}`;
  const page = await context.newPage();
  const rec = { date: day, status: 'fail' };
  for (let attempt = 1; attempt <= RETRIES && rec.status !== 'ok'; attempt++) {
    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.waitForTimeout(4000);
      const text = await page.evaluate(() => document.body.innerText);
      const limited = num(text.match(/限時折後價\s*([\d,]+)/)?.[1]);
      const promo = num(text.match(/促銷價\s*([\d,]+)/)?.[1]);
      const list = num(text.match(/市售價\s*([\d,]+)/)?.[1]);
      if (limited || promo) {
        Object.assign(rec, {
          status: 'ok', price: limited || promo, promo_price: promo, list_price: list,
          price_type: limited ? 'limited' : 'promo',
        });
      } else if (attempt < RETRIES) {
        await page.waitForTimeout(5000);
      }
    } catch (e) {
      console.log(`[${it.id}] attempt ${attempt} error: ${String(e.message || e).slice(0, 200)}`);
      if (attempt < RETRIES) await page.waitForTimeout(5000);
    }
  }
  const changed = !lastOk || lastOk.date.slice(0, 7) !== month || Number(lastOk.price) !== rec.price || Number(lastOk.list_price) !== rec.list_price;
  if (rec.status !== 'ok' || changed) {
    rec.screenshot = `screenshots/${it.id}/${month}/${day}.png`;
    await fs.mkdir(`screenshots/${it.id}/${month}`, { recursive: true });
    try { await page.screenshot({ path: rec.screenshot }); } catch { rec.screenshot = ''; }
  }
  await page.close();

  const rows = [...history, rec];
  await fs.mkdir('data', { recursive: true });
  await fs.writeFile(csv, [HEADER, ...rows.map(toLine)].join('\n') + '\n');

  let streak = 0;
  for (let i = rows.length - 1; i >= 0 && rows[i].status !== 'ok'; i--) streak++;
  if (streak >= ALERT_STREAK) alerts.push(`${it.brand} ${it.product}：已連續 ${streak} 天抓不到價格`);
  console.log(`${it.id}\t${rec.status}\t${rec.price ?? '-'}\t(${rec.price_type ?? '-'})\t${rec.screenshot || ''}`);
}
await browser.close();

if (alerts.length) {
  await fs.writeFile('alert.txt', alerts.join('\n') + '\n');
  console.log('ALERT:\n' + alerts.join('\n'));
}
