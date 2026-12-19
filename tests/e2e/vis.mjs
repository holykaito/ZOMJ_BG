// Chụp liên tục để xem hoạt ảnh (công cụ kiểm tra thủ công, không phải test)
import { chromium } from 'playwright-core';
import { playTurnUI } from './lib.mjs';
const BASE = process.env.E2E_URL ?? 'http://localhost:3055';
const OUT = process.env.VIS_OUT ?? '/tmp/vis/';
const MAXS = Number(process.env.VIS_SECS ?? 150);
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
const p = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
await p.goto(BASE);
await p.getByLabel('Tên người chơi').fill('Toan');
await p.getByLabel('Số bot').selectOption('2');
await p.getByRole('button', { name: 'Chơi demo với bot' }).click();
await p.locator('.board').waitFor();
let n = 0;
const seen = new Set();
const snap = async () => {
  const flags = await p.evaluate(() => ['flow-pop.arrive', 'flow-pop.event', 'fx-card-stage', 'fx-war', 'fx-gain', 'fx-loss', 'bs-intro', 'bs-verdict', 'boss-tense', 'clash', 'flow-banner'].filter((c) => document.querySelector('.' + c)).join('+'));
  if (!flags) return;
  const k = flags;
  const cnt = [...seen].filter((x) => x === k).length;
  if (cnt >= 2) return;
  seen.add(k);
  await p.screenshot({ path: `${OUT}${String(++n).padStart(3, '0')}-${flags}.png` });
};
const t0 = Date.now();
let busy = false;
const timer = setInterval(() => { if (!busy) { busy = true; snap().finally(() => (busy = false)); } }, 450);
while (Date.now() - t0 < MAXS * 1000) {
  const txt = await p.locator('.turn-card').textContent().catch(() => '');
  if (txt.includes('Lượt của bạn')) await playTurnUI(p, p, { prefer: true }).catch(() => {});
  else await p.waitForTimeout(300);
}
clearInterval(timer);
console.log('shots', n, 'errors', errs.slice(0, 5));
await browser.close();
