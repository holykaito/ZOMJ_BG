// E2E M4: kỹ năng bản đồ qua UI thật. Server phải chạy với E2E_START_KEYS=dice_plus_2,merchant_refresh,dice_face_coins
// (Liêm Dứu, Thanh Oa, Truy Nguyệt Thần cho mọi người chơi).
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
  step('Chơi tới khi dùng được chỉnh xúc xắc, thấy Truy Nguyệt Thần +50 và làm mới Thương hội (Thanh Oa)');
  for (let i = 0; i < 120; i++) {
    await playTurnUI(A, B, { prefer: true, onDialog, stats, useSkills: true });
    if ((stats.diceSkill ?? 0) >= 1 && (stats.face ?? 0) >= 1 && (stats.refresh ?? 0) >= 1) break;
    if ((await A.locator('.log li').first().textContent())?.includes('Kết thúc trận')) break;
  }
  step('Thống kê: ' + JSON.stringify({ ...stats, OUT: undefined }));
  for (const k of ['diceSkill', 'face', 'refresh']) if (!stats[k]) throw new Error(`Chưa kích hoạt được kỹ năng UI: ${k}`);
  const logText = (await A.locator('.log').textContent()) ?? '';
  if (!/làm mới danh sách thương hội/.test(logText)) throw new Error('Không thấy log Thanh Oa');
  await A.screenshot({ path: OUT + 'm4-game-1440.png' });
  await B.screenshot({ path: OUT + 'm4-game-390.png', fullPage: true });
  for (const [n, p] of [['1440', A], ['390', B]]) {
    const o = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (o > 1) throw new Error(`Tràn ngang ${o}px ở ${n}`);
  }
  if (errors.length) throw new Error('Lỗi console:\n' + errors.join('\n'));
  console.log('E2E M4 PASS');
} catch (e) {
  await A.screenshot({ path: OUT + 'm4-fail-A.png' }).catch(() => {});
  await B.screenshot({ path: OUT + 'm4-fail-B.png' }).catch(() => {});
  console.error('E2E M4 FAIL:', e.message);
  process.exitCode = 1;
} finally {
  await browser.close();
}
