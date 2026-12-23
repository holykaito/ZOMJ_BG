// E2E M6: 6 trình duyệt (3 cỡ màn hình), chơi nhiều lượt qua UI, đo tràn ngang 1440/1024/390, bật/tắt âm thanh, refresh giữ phòng, a11y cơ bản.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { playTurnUI, serviceInterrupts } from './lib.mjs';

const BASE = process.env.E2E_URL ?? 'http://localhost:3001';
const OUT = fileURLToPath(new URL('./output/', import.meta.url));
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
const VIEW = [{ width: 1440, height: 900 }, { width: 1024, height: 768 }, { width: 390, height: 844, mobile: true }];
const errors = [];
const step = (s) => console.log('•', s);
const pages = [];
const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
try {
  for (let i = 0; i < 6; i++) {
    const v = VIEW[i % 3];
    const ctx = await browser.newContext({ viewport: { width: v.width, height: v.height }, ...(v.mobile ? { isMobile: true, hasTouch: true } : {}) });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(`P${i} pageerror: ${e.message}`));
    p.on('console', (m) => m.type() === 'error' && !/Failed to load resource.*(40[0-9])/.test(m.text()) && errors.push(`P${i} console: ${m.text()}`));
    pages.push(p);
  }
  const [H, ...rest] = pages;
  await H.goto(BASE);
  await H.getByLabel('Tên người chơi').fill('Chủ phòng');
  await H.getByRole('button', { name: 'Tạo phòng mới' }).click();
  const code = (await H.locator('.room-code').textContent()).trim();
  await H.locator('select').filter({ has: H.locator('option[value="8"]') }).first().selectOption('8');
  for (const [i, p] of rest.entries()) {
    await p.goto(`${BASE}/?room=${code}`);
    await p.getByLabel('Tên người chơi').fill(`Khách ${i + 1}`);
    await p.getByRole('button', { name: 'Vào phòng' }).click();
    await p.getByRole('button', { name: 'Sẵn sàng' }).click({ timeout: 8000 }).catch(async (e) => { await p.screenshot({ path: OUT + 'm6-fail-join.png' }); throw new Error('Khách ' + (i + 1) + ' không thấy nút Sẵn sàng: ' + (await p.locator('body').innerText()).slice(0, 300).replace(/\n/g, ' | ')); });
  }
  await H.locator('.seat-list li, .seats li').first().waitFor().catch(() => {});
  for (const p of pages) { const o = await overflow(p); if (o > 1) throw new Error(`Tràn ngang ${o}px ở sảnh (${p.viewportSize().width}px)`); }
  await H.screenshot({ path: OUT + 'm6-lobby-1440.png' });
  step('Sảnh 6 người không tràn ngang');
  const start = H.getByRole('button', { name: 'Bắt đầu trận' });
  for (let i = 0; i < 40 && !(await start.isEnabled()); i++) await H.waitForTimeout(250);
  await start.click();
  for (const p of pages) await p.locator('.board').waitFor();
  step('Trận bắt đầu trên 6 trình duyệt');

  // Âm thanh: mặc định bật (đợt 21), bật/tắt được, lưu localStorage.
  const snd = pages[0].getByRole('button', { name: /Âm thanh/ });
  if (!(await snd.getAttribute('aria-label')).includes('bật')) throw new Error('Âm thanh phải mặc định bật');
  await snd.click();
  await pages[0].getByRole('button', { name: 'Tắt nhạc nền' }).click();
  await pages[0].getByRole('button', { name: 'Tắt hiệu ứng' }).click();
  if (!(await snd.getAttribute('aria-label')).includes('tắt')) throw new Error('Không tắt được âm thanh');
  if ((await pages[0].evaluate(() => localStorage.getItem('zomj.sound'))) !== '0') throw new Error('Không lưu lựa chọn âm thanh');
  await pages[0].getByRole('button', { name: 'Bật hiệu ứng' }).click();
  await pages[0].getByRole('button', { name: 'Bật nhạc nền' }).click();
  await snd.click();
  step('Bật/tắt âm thanh, lưu lựa chọn');

  const stats = {};
  const widths = new Set();
  for (let t = 0; t < 36; t++) {
    await serviceInterrupts(pages, stats);
    let cur = null;
    for (const p of pages) if ((await p.locator('.turn-card').textContent()).includes('Lượt của bạn')) { cur = p; break; }
    if (!cur) { await H.waitForTimeout(200); continue; }
    await playTurnUI(cur, cur, { prefer: false, stats });
    if (t % 6 === 0) for (const p of pages) {
      const o = await overflow(p);
      widths.add(p.viewportSize().width);
      if (o > 1) { await p.screenshot({ path: OUT + `m6-overflow-${p.viewportSize().width}.png` }); throw new Error(`Tràn ngang ${o}px trong ván (${p.viewportSize().width}px)`); }
    }
  }
  for (const p of pages) await p.screenshot({ path: OUT + `m6-game-${p.viewportSize().width}-${pages.indexOf(p)}.png` });
  step(`Chơi 36 lượt, không tràn ngang ở ${[...widths].join('/')}px`);

  // a11y cơ bản: vùng trạng thái, nút có tên, ảnh có alt.
  const bad = await pages[0].evaluate(() => ({
    noName: [...document.querySelectorAll('button')].filter((b) => !(b.textContent?.trim() || b.getAttribute('aria-label'))).length,
    noAlt: [...document.querySelectorAll('img')].filter((i) => !i.hasAttribute('alt')).length,
    status: !!document.querySelector('[role=status], [aria-live]'),
  }));
  if (bad.noName || bad.noAlt || !bad.status) throw new Error('a11y: ' + JSON.stringify(bad));
  step('a11y cơ bản: nút có tên, ảnh có alt, có vùng thông báo');

  // Refresh giữ phòng
  await pages[3].reload();
  await pages[3].locator('.board').waitFor();
  step('Refresh một khách vẫn giữ trận');
  if (errors.length) throw new Error(errors.join('\n'));
  console.log('E2E M6 PASS');
} catch (e) {
  console.error('E2E M6 FAIL', e.message, (e.stack ?? '').split('\n').slice(1, 4).join(' / '));
  process.exitCode = 1;
} finally {
  await browser.close();
}
