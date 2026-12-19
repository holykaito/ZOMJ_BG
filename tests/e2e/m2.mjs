// E2E M2: chơi nhiều lượt qua UI thật (2 trình duyệt), gặp và thao tác các ô tương tác.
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

  const seen = new Set();
  const shot = new Set();
  let managed = false;
  const onDialog = async (page, label) => {
    const key = label.replace(/[^\p{L}]+/gu, '').slice(0, 14);
    seen.add(key);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (overflow > 1) throw new Error(`Tràn ngang ${overflow}px trong hộp "${label}"`);
    if (!shot.has(key)) {
      shot.add(key);
      await page.screenshot({ path: OUT + `m2-${shot.size}-${page === A ? 'desktop' : 'mobile'}.png` });
    }
  };
  step('Chơi tối đa 60 lượt qua UI, thao tác các hộp thoại ô');
  for (let i = 0; i < 60; i++) {
    await playTurnUI(A, B, { prefer: true, onDialog });
    if (!managed && i >= 2) {
      // Mở bảng quản lý đội/lãnh địa ở lượt của ai đó (WAIT_ROLL)
      await A.waitForTimeout(400);
      const txt = await A.locator('.turn-card').textContent();
      const page = txt.includes('Lượt của bạn') ? A : B;
      const btn = page.getByRole('button', { name: /^Lãnh địa/ });
      if ((await btn.count()) && (await btn.isEnabled().catch(() => false))) {
        await btn.click({ timeout: 3000 }).catch(() => {});
        if (!(await page.getByRole('dialog', { name: /Quản lý/ }).count())) continue;
        const dlg = page.getByRole('dialog', { name: /Quản lý/ });
        await dlg.waitFor();
        await page.screenshot({ path: OUT + 'm2-manage.png' });
        // Kéo thả thẻ từ khay vào vị trí 3 của đội (cùng handler setTeam)
        const trayCard = dlg.locator('.dnd-tray .dnd-card').first();
        if (await trayCard.count()) {
          const before = await dlg.locator('.dnd-slots').first().locator('.dnd-slot.filled').count();
          await trayCard.dragTo(dlg.locator('.dnd-slots').first().locator('.dnd-slot').nth(2));
          await page.waitForTimeout(600);
          const after = await dlg.locator('.dnd-slots').first().locator('.dnd-slot.filled').count();
          if (after < before) throw new Error('Kéo thả làm mất thẻ khỏi đội');
          step(`Kéo thả đội hình: ${before} -> ${after} slot có thẻ`);
        }
        await dlg.getByRole('button', { name: 'Đóng' }).click();
        managed = true;
      }
    }
    if ((await A.locator('.log li').first().textContent())?.includes('Kết thúc trận')) break;
    if (i > 15 && seen.size >= 4 && managed) break;
  }
  step(`Hộp thoại đã gặp: ${[...seen].join(', ')}`);
  if (!managed) throw new Error('Chưa mở được bảng quản lý');
  if (seen.size < 3) throw new Error('Gặp quá ít loại tương tác: ' + [...seen]);
  await A.waitForTimeout(800); // chờ socket đồng bộ cả 2 bên trước khi so sánh
  const posA = await A.locator('.pawn').evaluateAll((els) => els.map((e) => e.closest('.tile').querySelector('.tile-idx').textContent + ':' + e.title).sort());
  const posB = await B.locator('.pawn').evaluateAll((els) => els.map((e) => e.closest('.tile').querySelector('.tile-idx').textContent + ':' + e.title).sort());
  if (JSON.stringify(posA) !== JSON.stringify(posB)) throw new Error('Lệch vị trí giữa 2 trình duyệt');
  await A.screenshot({ path: OUT + 'm2-game-1440.png' });
  await B.screenshot({ path: OUT + 'm2-game-390.png', fullPage: true });
  for (const [n, p] of [['1440', A], ['390', B]]) {
    const o = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (o > 1) throw new Error(`Tràn ngang ${o}px ở ${n}`);
  }
  if (errors.length) throw new Error('Lỗi console:\n' + errors.join('\n'));
  console.log('E2E M2 PASS');
} catch (e) {
  await A.screenshot({ path: OUT + 'm2-fail-A.png' }).catch(() => {});
  await B.screenshot({ path: OUT + 'm2-fail-B.png' }).catch(() => {});
  console.error('E2E M2 FAIL:', e.message);
  process.exitCode = 1;
} finally {
  await browser.close();
}
