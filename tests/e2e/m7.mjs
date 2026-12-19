// E2E M7: bot & demo offline qua UI thật (desktop + mobile): thêm/xóa bot ở sảnh, demo 1 người + bot, bot tự chơi lượt, người chơi chơi lượt của mình.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { playTurnUI } from './lib.mjs';

const BASE = process.env.E2E_URL ?? 'http://localhost:3001';
const OUT = fileURLToPath(new URL('./output/', import.meta.url));
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
const errors = [];
const step = (s) => console.log('•', s);
const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
try {
  const mk = async (viewport, mobile) => {
    const p = await (await browser.newContext({ viewport, ...(mobile ? { isMobile: true, hasTouch: true } : {}) })).newPage();
    p.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    p.on('console', (m) => m.type() === 'error' && !/Failed to load resource.*(40[0-9])/.test(m.text()) && errors.push(`console: ${m.text()}`));
    return p;
  };
  // 1) Sảnh: thêm/xóa bot
  const P = await mk({ width: 1440, height: 900 });
  await P.goto(BASE);
  await P.getByLabel('Tên người chơi').fill('Chủ phòng');
  await P.getByRole('button', { name: 'Tạo phòng mới' }).click();
  await P.getByRole('button', { name: 'Thêm bot' }).click();
  await P.getByText('Bot', { exact: true }).first().waitFor();
  await P.getByRole('button', { name: 'Thêm bot' }).click();
  await P.waitForFunction(() => [...document.querySelectorAll('.seat .tag')].filter((t) => t.textContent === 'Bot').length === 2, null, { timeout: 8000 });
  await P.getByRole('button', { name: /^Xóa Bot/ }).first().click();
  await P.waitForFunction(() => [...document.querySelectorAll('.seat .tag')].filter((t) => t.textContent === 'Bot').length === 1);
  step('Sảnh: thêm/xóa bot');
  await P.getByRole('button', { name: 'Bắt đầu trận' }).click();
  await P.locator('.board').waitFor();
  step('Bắt đầu trận với bot (không cần bot bấm sẵn sàng)');

  // 2) Demo trên mobile
  const M = await mk({ width: 390, height: 844 }, true);
  await M.goto(BASE);
  await M.getByLabel('Tên người chơi').fill('Solo');
  if ((await overflow(M)) > 1) throw new Error('Trang chủ tràn ngang ở 390px');
  await M.getByLabel('Số bot').selectOption('3');
  await M.getByRole('button', { name: 'Chơi demo với bot' }).click();
  await M.locator('.board').waitFor();
  step('Demo 1 người + 3 bot vào thẳng bàn chơi');
  const names = new Set();
  for (let t = 0; t < 30; t++) {
    const txt = await M.locator('.turn-card').textContent();
    if (txt.includes('Lượt của bạn')) await playTurnUI(M, M, { prefer: false });
    else { const m = txt.match(/Lượt của (Bot [^·]+)/); if (m) names.add(m[1].trim()); await M.waitForTimeout(400); }
    if (names.size >= 2) break;
  }
  if (names.size < 1) throw new Error('Không thấy bot tự chơi lượt');
  step(`Bot tự chơi lượt: ${[...names].join(', ')}`);
  if ((await overflow(M)) > 1) throw new Error('Tràn ngang khi chơi demo ở 390px');
  await M.screenshot({ path: OUT + 'm7-demo-390.png' });
  if (errors.length) throw new Error(errors.join('\n'));
  console.log('E2E M7 PASS');
} catch (e) {
  console.error('E2E M7 FAIL', e.message);
  process.exitCode = 1;
} finally {
  await browser.close();
}
