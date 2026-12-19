// E2E M3: chơi nhiều lượt qua UI thật (2 trình duyệt), gặp và thao tác các ô tương tác.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { playTurnUI } from './lib.mjs';

const BASE = process.env.E2E_URL ?? 'http://localhost:3001';
const OUT = fileURLToPath(new URL('./output/', import.meta.url));
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
const errors = [];
const A = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
const B = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
for (const [n, p] of [['A', A], ['B', B]]) {
  p.on('pageerror', (e) => errors.push(`${n} pageerror: ${e.message}`));
  p.on('console', (m) => m.type() === 'error' && !/Failed to load resource.*(40[0-9])/.test(m.text()) && errors.push(`${n} console: ${m.text()}`));
}
const step = (s) => console.log('•', s);
try {
  await A.goto(BASE);
  await A.getByLabel('Tên người chơi').fill('Seimei');
  await A.getByRole('button', { name: 'Tạo phòng mới' }).click();
  const code = (await A.locator('.room-code').textContent()).trim();
  await B.goto(`${BASE}/?room=${code}`);
  await B.getByLabel('Tên người chơi').fill('Hiromasa');
  await B.getByRole('button', { name: 'Vào phòng' }).click();
  await B.getByRole('button', { name: 'Sẵn sàng' }).click();
  await A.getByText('Sẵn sàng', { exact: true }).waitFor();
  await A.getByRole('button', { name: 'Bắt đầu trận' }).click();
  await A.locator('.board').waitFor();
  await B.locator('.board').waitFor();

  const stats = { OUT };
  const seen = new Set();
  let shots = 0;
  const onDialog = async (page, label) => {
    seen.add(label);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (overflow > 1) throw new Error(`Tràn ngang ${overflow}px trong hộp "${label}"`);
  };
  step('Chơi tối đa 150 lượt qua UI, thách đấu/tuyên chiến khi có thể');
  for (let i = 0; i < 150; i++) {
    await playTurnUI(A, B, { prefer: true, onDialog, stats });
    // chụp ảnh khi có hộp thoại PvP mới
    for (const [n, page] of [['desktop', A], ['mobile', B]]) {
      const d = page.getByRole('dialog', { name: /Sắp xếp đội hình|Kết quả giao tranh|Bị thách đấu/ });
      if ((await d.count()) && shots < 6) { await page.screenshot({ path: OUT + `m3-pvp-${++shots}-${n}.png` }); }
    }
    const done = (stats[String(/Sắp xếp đội hình/)] ?? 0) >= 2 && (stats[String(/Kết quả giao tranh/)] ?? 0) >= 1;
    if (done || (await A.locator('.log li').first().textContent())?.includes('Kết thúc trận')) break;
  }
  step('Thống kê: ' + JSON.stringify({ ...stats, OUT: undefined }));
  if ((stats[String(/Sắp xếp đội hình/)] ?? 0) < 2) throw new Error('Chưa có trận PvP nào diễn ra qua UI');
  const posA = await A.locator('.pawn').evaluateAll((els) => els.map((e) => e.closest('.tile').querySelector('.tile-idx').textContent + ':' + e.title).sort());
  const posB = await B.locator('.pawn').evaluateAll((els) => els.map((e) => e.closest('.tile').querySelector('.tile-idx').textContent + ':' + e.title).sort());
  if (JSON.stringify(posA) !== JSON.stringify(posB)) throw new Error('Lệch vị trí giữa 2 trình duyệt');
  await A.screenshot({ path: OUT + 'm3-game-1440.png' });
  await B.screenshot({ path: OUT + 'm3-game-390.png', fullPage: true });
  for (const [n, p] of [['1440', A], ['390', B]]) {
    const o = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (o > 1) throw new Error(`Tràn ngang ${o}px ở ${n}`);
  }
  if (errors.length) throw new Error('Lỗi console:\n' + errors.join('\n'));
  console.log('E2E M3 PASS');
} catch (e) {
  await A.screenshot({ path: OUT + 'm3-fail-A.png' }).catch(() => {});
  await B.screenshot({ path: OUT + 'm3-fail-B.png' }).catch(() => {});
  console.error('E2E M3 FAIL:', e.message);
  process.exitCode = 1;
} finally {
  await browser.close();
}
