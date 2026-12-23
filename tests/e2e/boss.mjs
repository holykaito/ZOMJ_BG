// E2E Boss: server thật chạy trong tiến trình (tsx), 2 trình duyệt Chrome độc lập.
// Server được "sắp xếp" để lần gieo kế tiếp dừng ở ô Boss (chỉ trong test, không có backdoor ở production).
// Chạy: npm run build && npx tsx tests/e2e/boss.mjs   (CHROME_PATH tùy chọn)
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from '../../apps/server/src/app.ts';
import { RULES, Rng } from '../../packages/game-core/src/index.ts';

const OUT = fileURLToPath(new URL('./output/', import.meta.url));
mkdirSync(OUT, { recursive: true });
RULES.board.bonusRollFaces = []; // ra 1/6 thì được gieo thêm, làm bước "Kết thúc lượt" lỗi ngẫu nhiên
const app = createApp({ dbPath: ':memory:' });
await new Promise((r) => app.http.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${app.http.address().port}`;
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
const errors = [];
const A = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
const B = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
for (const [n, p] of [['A', A], ['B', B]]) { p.on('pageerror', (e) => errors.push(`${n}: ${e.message}`)); p.on('console', (m) => m.type() === 'error' && errors.push(`${n}: ${m.text()}`)); }
const step = (s) => console.log('•', s);
let code = 1;
try {
  await A.goto(BASE); await A.getByLabel('Tên người chơi').fill('Seimei');
  await A.getByRole('button', { name: 'Tạo phòng mới' }).click();
  const room = (await A.locator('.room-code').textContent()).trim();
  await B.goto(`${BASE}/?room=${room}`); await B.getByLabel('Tên người chơi').fill('Hiromasa');
  await B.getByRole('button', { name: 'Vào phòng' }).click(); await B.getByRole('button', { name: 'Sẵn sàng' }).click();
  await A.getByText('Sẵn sàng', { exact: true }).waitFor();
  await A.getByRole('button', { name: 'Bắt đầu trận' }).click();
  await A.locator('.board').waitFor(); await B.locator('.board').waitFor();

  step('Sắp xếp để người đang lượt dừng ở ô Boss (BOSS04)');
  const g = app.rooms.getGame(room);
  const die = new Rng(g.rngState).die(6);
  const cur = g.players.find((p) => p.id === g.turnOrder[g.currentTurnIndex]);
  cur.position = (7 - die + 28) % 28;
  g.bosses.find((b) => b.tileIndex === 7).definitionId = 'BOSS04';
  const page = cur.name === 'Seimei' ? A : B, other = page === A ? B : A;

  await page.getByRole('button', { name: 'Gieo xúc xắc' }).click();
  // M4: thẻ chỉnh xúc xắc có thể mở bước ROLL_MODIFIER -> giữ nguyên
  const keep = page.getByRole('dialog', { name: /Chỉnh xúc xắc/ }).getByRole('button', { name: /Giữ nguyên/ }).first();
  if (await keep.waitFor({ timeout: 2500 }).then(() => true, () => false)) await keep.click();
  const dlg = page.getByRole('dialog', { name: /Gặp Boss/ });
  await dlg.waitFor();
  const dlgText = await dlg.textContent();
  if (!dlgText.includes('Thận Khí Lâu') || !dlgText.includes('ẩn')) throw new Error('Thiếu thông tin Boss/mặt nạ ảo ảnh');
  await page.screenshot({ path: OUT + 'boss-encounter.png' });
  const html = await other.content();
  if (/hiddenMirage/.test(html)) throw new Error('Lộ bí mật');
  // Đợt 9: người chơi khác vào màn đánh Boss NGAY, cùng lúc (không chờ người tới Boss đánh xong).
  const odlg = other.getByRole('dialog', { name: /Gặp Boss/ });
  await odlg.waitFor({ timeout: 8000 });
  await other.screenshot({ path: OUT + 'boss-raid-simultaneous.png' });

  step('Người bị ép gửi đội TRƯỚC, rồi người tới Boss; xem recap ở cả 2 bên');
  await odlg.getByRole('button', { name: 'Đánh Boss' }).click();
  await other.getByText(/Đang chờ kết quả Boss/).waitFor({ timeout: 8000 });
  await dlg.getByRole('button', { name: 'Đánh Boss' }).click();
  await page.getByRole('dialog', { name: /Kết quả giao tranh Boss/ }).waitFor();
  await other.getByRole('dialog', { name: /Kết quả giao tranh Boss/ }).waitFor();
  await page.screenshot({ path: OUT + 'boss-recap-1440.png' });
  await other.screenshot({ path: OUT + 'boss-recap-390.png', fullPage: true });
  for (const p of [A, B]) { const o = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); if (o > 1) throw new Error(`Tràn ngang ${o}px`); }
  // Đợt 7b: màn kết quả tự đóng sau khi trình diễn xong -> bấm Đóng nếu còn, rồi chờ đóng hẳn.
  for (const p of [page, other]) {
    await p.getByRole('button', { name: 'Đóng', exact: true }).click({ timeout: 1500 }).catch(() => {});
    await p.getByRole('dialog', { name: /Kết quả giao tranh Boss/ }).waitFor({ state: 'detached', timeout: 20000 });
  }

  step('Chọn ô Boss để xem thông tin; kết thúc lượt');
  await page.locator('.tile-boss').first().click();
  await page.getByText('Chiến lực:').first().waitFor();
  await page.screenshot({ path: OUT + 'boss-tile-1440.png' });
  await page.getByRole('button', { name: 'Kết thúc lượt' }).click();
  await A.waitForFunction(() => document.querySelector('.turn-card')?.textContent?.length > 0);
  if (errors.length) throw new Error('Lỗi console:\n' + errors.join('\n'));
  console.log('BOSS E2E PASS'); code = 0;
} catch (e) {
  await A.screenshot({ path: OUT + 'boss-fail-A.png' }).catch(() => {}); await B.screenshot({ path: OUT + 'boss-fail-B.png' }).catch(() => {});
  console.error('BOSS E2E FAIL:', e.message, errors);
} finally { await browser.close(); await app.close(); process.exit(code); }
