// Smoke test 2 trình duyệt độc lập (2 browser context) với Playwright.
// Cần server đang chạy (npm run build && npm start) — URL qua E2E_URL.
// Chrome: đặt CHROME_PATH hoặc cài `npx playwright install chromium`.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { playTurnUI } from './lib.mjs';

const BASE = process.env.E2E_URL ?? 'http://localhost:3001';
import { fileURLToPath } from 'node:url';
const OUT = fileURLToPath(new URL('./output/', import.meta.url));
mkdirSync(OUT, { recursive: true });
const launch = { headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) };

const browser = await chromium.launch(launch);
const errors = [];
const ctxA = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const ctxB = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const A = await ctxA.newPage();
const B = await ctxB.newPage();
for (const [n, p] of [['A', A], ['B', B]]) {
  p.on('pageerror', (e) => errors.push(`${n} pageerror: ${e.message}`));
  p.on('console', (m) => m.type() === 'error' && errors.push(`${n} console: ${m.text()}`));
}
const step = (s) => console.log('•', s);

try {
  step('Host tạo phòng');
  await A.goto(BASE);
  await A.getByLabel('Tên người chơi').fill('Seimei');
  await A.getByRole('button', { name: 'Tạo phòng mới' }).click();
  const code = (await A.locator('.room-code').textContent()).trim();
  step(`Mã phòng ${code}`);

  step('Khách vào phòng bằng link mời');
  await B.goto(`${BASE}/?room=${code}`);
  await B.getByLabel('Tên người chơi').fill('Hiromasa');
  await B.getByRole('button', { name: 'Vào phòng' }).click();
  await B.getByRole('button', { name: 'Sẵn sàng' }).click();
  await A.getByText('Sẵn sàng', { exact: true }).waitFor();
  await A.screenshot({ path: OUT + 'lobby-1440.png' });

  step('Host bắt đầu trận');
  await A.getByRole('button', { name: 'Bắt đầu trận' }).click();
  await A.locator('.board').waitFor();
  await B.locator('.board').waitFor();
  const tiles = await A.locator('.tile').count();
  const zones = await A.locator('.zone').count();
  if (tiles !== 28 || zones !== 4) throw new Error(`Board sai: ${tiles} ô, ${zones} vùng`);
  const brokenImgs = await A.evaluate(() => [...document.images].filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.src));
  if (brokenImgs.length) throw new Error('Ảnh lỗi: ' + brokenImgs.join(', '));

  const pages = { Seimei: A, Hiromasa: B };
  const playOneTurn = () => playTurnUI(A, B, { prefer: false });

  step('Chơi trọn 1 vòng bàn (2 lượt)');
  await playOneTurn();
  await playOneTurn();
  await A.getByLabel('Vòng 2 trên 20').waitFor();
  await B.getByLabel('Vòng 2 trên 20').waitFor();

  step('Gieo thêm 1 lần để chụp trạng thái giữa lượt');
  const txt = await A.locator('.turn-card').textContent();
  const cur = txt.includes('Lượt của bạn') ? A : B;
  await cur.getByRole('button', { name: 'Gieo xúc xắc' }).click();
  await A.waitForTimeout(1500);
  await A.screenshot({ path: OUT + 'game-1440.png' });
  await B.screenshot({ path: OUT + 'game-390.png', fullPage: true });

  step('Đồng bộ: cả 2 bên thấy cùng vị trí token');
  const posA = await A.locator('.pawn').evaluateAll((els) => els.map((e) => e.closest('.tile').querySelector('.tile-idx').textContent + ':' + e.title).sort());
  const posB = await B.locator('.pawn').evaluateAll((els) => els.map((e) => e.closest('.tile').querySelector('.tile-idx').textContent + ':' + e.title).sort());
  if (JSON.stringify(posA) !== JSON.stringify(posB)) throw new Error(`Lệch vị trí ${posA} vs ${posB}`);

  step('Refresh trang khách vẫn giữ phòng + thẻ');
  await B.reload();
  await B.locator('.board').waitFor();
  await B.getByRole('button', { name: /^Thức thần/ }).click();
  const cards = await B.locator('.hand .card').count();
  if (cards < 3) throw new Error(`Sau refresh có ${cards} thẻ`);
  await B.screenshot({ path: OUT + 'game-390-cards.png', fullPage: true });

  step('Tablet 1024');
  await A.setViewportSize({ width: 1024, height: 768 });
  await A.waitForTimeout(300);
  await A.screenshot({ path: OUT + 'game-1024.png' });

  step('Kiểm tra tràn ngang');
  for (const [n, p] of [['1024', A], ['390', B]]) {
    const overflow = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (overflow > 1) throw new Error(`Tràn ngang ${overflow}px ở ${n}`);
  }

  step('Mở chi tiết thẻ');
  await A.setViewportSize({ width: 1440, height: 900 });
  // Đợt 8: lượt gieo thêm có thể đang mở hộp thoại ô (thương hội, chỉnh xúc xắc…): bỏ qua trước khi mở kho thẻ.
  for (let i = 0; i < 10 && (await A.locator('.modal-backdrop').count()); i++) {
    const b = A.locator('.modal-backdrop').last().getByRole('button', { name: /^(Bỏ qua|Không mua|Không gửi|Giữ nguyên|Đóng|Tiếp tục|Đánh Boss|Bỏ qua hoạt ảnh)$/ });
    if (await b.count()) await b.first().click({ timeout: 3000 }).catch(() => {});
    await A.waitForTimeout(500);
  }
  await A.getByRole('button', { name: /^Thức thần/ }).click();
  await A.locator('.hand .card').first().click();
  await A.getByRole('dialog').last().waitFor();
  await A.screenshot({ path: OUT + 'card-detail.png' });
  await A.getByRole('button', { name: 'Đóng' }).last().click();
  await A.getByRole('button', { name: 'Đóng' }).last().click();

  if (errors.length) throw new Error('Lỗi console:\n' + errors.join('\n'));
  console.log('E2E PASS — ảnh chụp tại', OUT);
} catch (e) {
  await A.screenshot({ path: OUT + 'fail-A.png' }).catch(() => {});
  await B.screenshot({ path: OUT + 'fail-B.png' }).catch(() => {});
  console.error('E2E FAIL:', e.message, errors);
  process.exitCode = 1;
} finally {
  await browser.close();
}
