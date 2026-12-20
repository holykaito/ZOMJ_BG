// E2E chat trong phòng: 2 trình duyệt độc lập nhắn qua lại ở phòng chờ và trong trận.
// Cần server đang chạy với PICK_SECONDS=0 (E2E_URL, mặc định http://localhost:3001).
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const BASE = process.env.E2E_URL ?? 'http://localhost:3001';
const OUT = fileURLToPath(new URL('./output/', import.meta.url));
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
const errors = [];
const A = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
const B = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
for (const [n, p] of [['A', A], ['B', B]]) p.on('pageerror', (e) => errors.push(`${n} pageerror: ${e.message}`));
const step = (s) => console.log('•', s);
const send = async (page, text) => {
  if (!(await page.locator('.chat-panel').count())) await page.locator('.chat-launch').click();
  await page.getByLabel('Nội dung tin nhắn').fill(text);
  await page.getByLabel('Nội dung tin nhắn').press('Enter');
};

try {
  step('Tạo phòng + vào phòng');
  await A.goto(BASE);
  await A.getByLabel('Tên người chơi').fill('Seimei');
  await A.getByRole('button', { name: 'Tạo phòng mới' }).click();
  const code = (await A.locator('.room-code').textContent()).trim();
  await B.goto(`${BASE}/?room=${code}`);
  await B.getByLabel('Tên người chơi').fill('Hiromasa');
  await B.getByRole('button', { name: 'Vào phòng' }).click();

  step('Chat ở phòng chờ');
  await send(B, 'Chào chủ phòng!');
  await A.locator('.chat-preview').getByText('Chào chủ phòng!').waitFor();
  await A.locator('.chat-launch .chat-badge').getByText('1').waitFor();
  await A.screenshot({ path: OUT + 'chat-lobby-preview.png' });
  await B.locator('.chat-close').click();
  await B.getByRole('button', { name: 'Sẵn sàng' }).click();
  await A.getByText('Sẵn sàng', { exact: true }).waitFor();
  await A.getByRole('button', { name: 'Bắt đầu trận' }).click();
  await A.locator('.board').waitFor();
  await B.locator('.board').waitFor();

  step('Chat trong trận, có chèn HTML');
  await send(A, '<b>đậm?</b><img src=x onerror="window.__xss=1"> chúc may mắn');
  await B.locator('.chat-preview').getByText('chúc may mắn', { exact: false }).waitFor();
  await B.waitForTimeout(800); // giới hạn tốc độ: 2 tin cùng người cách nhau ≥ 0,7 giây
  await send(B, 'Cảm ơn, chơi vui nhé 🎲');
  await A.locator('.chat-list').getByText('Cảm ơn, chơi vui nhé 🎲').waitFor();
  const xss = await B.evaluate(() => [window.__xss, document.querySelectorAll('.chat-list b, .chat-list img:not(.pawn-img), .chat-preview b').length]);
  if (xss[0] || xss[1]) throw new Error('HTML trong chat bị render: ' + JSON.stringify(xss));
  const avatars = await A.locator('.chat-list .chat-av .pawn-img').count();
  if (avatars < 2) throw new Error('Thiếu avatar token trong chat');
  await A.waitForTimeout(400);
  await A.screenshot({ path: OUT + 'chat-game-1440.png' });
  await B.screenshot({ path: OUT + 'chat-game-1280.png' });

  step('Chặn spam');
  await B.waitForTimeout(800);
  await send(B, 'spam 1');
  await send(B, 'spam 2');
  await B.getByRole('alert').getByText(/quá nhanh/).waitFor();

  if (errors.length) throw new Error(errors.join('\n'));
  console.log('CHAT E2E PASS');
} catch (e) {
  console.error('CHAT E2E FAIL', e);
  await A.screenshot({ path: OUT + 'chat-fail-A.png' }).catch(() => {});
  await B.screenshot({ path: OUT + 'chat-fail-B.png' }).catch(() => {});
  process.exitCode = 1;
} finally {
  await browser.close();
}
