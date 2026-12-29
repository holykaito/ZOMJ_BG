// E2E đợt 37: Nhất Mục Liên đặt lá chắn và khóa 1 thẻ của đội tấn công; Khôi Lỗi Sư đẩy người khác vào Thương hội và chính người đó mua.
// Chạy: npm run build && npm run test:e2e:round37
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from '../../apps/server/src/app.ts';
import { RULES } from '../../packages/game-core/src/index.ts';

const OUT = process.env.R37_OUT ?? fileURLToPath(new URL('./output/', import.meta.url));
mkdirSync(OUT, { recursive: true });
RULES.maxActionSeconds = 240; // vẽ bằng CPU rất chậm: đừng để hết giờ giữa chừng
const app = createApp({ dbPath: ':memory:', pacing: false, pickMs: 0 });
await new Promise((r) => app.http.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${app.http.address().port}`;
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH ?? '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };
const pages = [];
let code;
for (const n of ['An', 'Binh']) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => localStorage.setItem('zomj.fx', 'fast'));
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  await p.goto(pages.length ? `${BASE}/?room=${code}` : BASE);
  await p.getByLabel('Tên người chơi').fill(n);
  if (!pages.length) {
    await p.getByRole('button', { name: 'Tạo phòng mới' }).click();
    code = (await p.locator('.room-code').textContent()).trim();
  } else {
    await p.getByRole('button', { name: 'Vào phòng' }).click();
    await p.getByRole('button', { name: 'Sẵn sàng' }).click();
  }
  pages.push(p);
}
try {
  await pages[0].getByRole('button', { name: 'Bắt đầu trận' }).click();
  for (const p of pages) await p.locator('.board').waitFor({ timeout: 40000 });
  const rec = app.rooms.rooms.get(code);
  const g = () => app.rooms.getGame(code);
  const curId = g().turnOrder[g().currentTurnIndex];
  const cur = pages[g().players.findIndex((p) => p.id === curId)];
  const other = pages.find((p) => p !== cur);
  const me = () => g().players.find((p) => p.id === curId);
  const foe = () => g().players.find((p) => p.id !== curId);
  me().cards.slice(0, 2).forEach((c, i) => Object.assign(c, { definitionId: ['nhat-muc-lien', 'khoi-loi-su'][i], cooldowns: {}, assignment: { kind: 'active', slot: i } }));
  foe().cards.slice(0, 3).forEach((c, i) => Object.assign(c, { definitionId: ['ha-dong', 'co-doc-su', 'khieu-de'][i], assignment: { kind: 'active', slot: i } })); // cố định: Lý Ngư Tinh ngẫu nhiên sẽ miễn bị đẩy
  Object.assign(g().territories[0], { ownerId: curId, level: 1 });
  me().position = 4;
  Object.assign(foe(), { position: 5, coins: 900 });
  g().version++;
  app.rooms.changed(rec);

  const bar = cur.locator('.map-skills');
  await bar.getByText('Lá chắn').waitFor({ timeout: 20000 });
  await cur.screenshot({ path: `${OUT}/r37-1-skills.png` });
  await bar.locator('.ms-row', { hasText: 'Lá chắn' }).locator('button').first().click();
  await cur.waitForFunction(() => !document.querySelector('.map-skills')?.textContent.includes('Lá chắn'));
  assert(g().territories[0].shield?.ownerId === curId, 'server chưa ghi lá chắn');

  await bar.getByRole('button', { name: `${foe().name} ▶` }).click();
  const shop = other.getByRole('dialog').filter({ hasText: 'Thương hội' });
  await shop.waitFor({ timeout: 30000 });
  await other.screenshot({ path: `${OUT}/r37-3-pushed.png` });
  await cur.getByText(/bị đẩy, đang xử lý ô/).waitFor({ timeout: 10000 });
  await cur.screenshot({ path: `${OUT}/r37-4-pusher.png` });
  assert((await cur.getByRole('dialog').filter({ hasText: 'Thương hội' }).count()) === 0, 'người đẩy không được thấy hộp Thương hội');
  const n = foe().cards.length;
  await shop.getByRole('button', { name: /Mua/ }).first().click();
  await other.waitForTimeout(800);
  assert(foe().cards.length === n + 1, 'người bị đẩy phải mua được thẻ');
  if (g().guest) await shop.getByRole('button', { name: /Rời/ }).click();
  await cur.getByText('Lượt của bạn').waitFor({ timeout: 20000 });
  assert(!g().guest && g().phase === 'WAIT_ROLL', 'lượt phải về người đẩy');

  // Đẩy đối thủ vào lãnh địa có trấn thủ: đội tấn công bị khóa ngẫu nhiên 1 thẻ, chỉ người tấn công thấy tên trước trận.
  me().cards.find((c) => c.definitionId === 'khoi-loi-su').cooldowns = {};
  me().cards[2].assignment = { kind: 'garrison', territorySlot: 0, slot: 0 };
  foe().position = 2;
  g().version++;
  app.rooms.changed(rec);
  await bar.getByRole('button', { name: `${foe().name} ▶` }).click({ timeout: 20000 });
  await other.getByRole('button', { name: /Khóa đội/ }).first().waitFor({ timeout: 40000 });
  assert(g().statuses.some((x) => x.sourceEventId === 'NHAT_MUC_LIEN'), 'server chưa khóa thẻ tấn công');
  await other.screenshot({ path: `${OUT}/r37-2-sealed.png` });
  for (const p of [other, cur]) await p.getByRole('button', { name: /Khóa đội/ }).first().click({ timeout: 40000 });
  await cur.getByText(/Nhất Mục Liên khóa/).first().waitFor({ timeout: 60000 });
  await cur.screenshot({ path: `${OUT}/r37-5-result.png` });
  await cur.getByText('Lượt của bạn').waitFor({ timeout: 60000 });
  const roll = cur.getByRole('button', { name: 'Gieo xúc xắc' });
  await roll.click({ timeout: 20000 });
  await cur.waitForTimeout(500);
  assert(g().lastRoll?.playerId === curId, 'người đẩy phải gieo tiếp được');
  assert(!errors.length, errors.join('\n'));
  console.log('E2E đợt 37: PASS');
} catch (e) {
  await Promise.all(pages.map((p, i) => p.screenshot({ path: `${OUT}/r37-fail-${i}.png` }).catch(() => {})));
  console.error('E2E đợt 37: FAIL', e, errors);
  process.exitCode = 1;
} finally {
  await browser.close();
  app.http.close();
  setTimeout(() => process.exit(), 500).unref();
}
