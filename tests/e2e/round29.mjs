// E2E đợt 29: Hoa Điểu Quyển hóa 2 ô thành Suối (hình ô + dấu 🌸 + ghi chú), Nhật Hòa Phường giữ lãnh địa khi thua 1-2.
// Chạy: npm run build && npm run test:e2e:round29
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from '../../apps/server/src/app.ts';
import { CARD_BY_ID, RULES, Rng } from '../../packages/game-core/src/index.ts';

const OUT = process.env.R29_OUT ?? fileURLToPath(new URL('./output/', import.meta.url));
mkdirSync(OUT, { recursive: true });
RULES.maxActionSeconds = 240; // vẽ bằng CPU rất chậm: đừng để hết giờ giữa chừng
const app = createApp({ dbPath: ':memory:', pacing: false, pickMs: 0 });
await new Promise((r) => app.http.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${app.http.address().port}`;
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH ?? '/opt/pw-browsers/chromium', args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };
const rngOf = (n) => { for (let s = 1; ; s++) if (new Rng(s).die(6) === n) return s; };
const pages = [];
let code;
for (const n of ['An', 'Binh']) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => {
    localStorage.setItem('zomj.fx', 'fast');
  });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  p.on('console', (m) => ['error', 'warning'].includes(m.type()) && /Tranh động|Ô động|Error/.test(m.text()) && errors.push(m.text()));
  await p.goto(pages.length ? `${BASE}/?room=${code}` : BASE);
  await p.getByLabel('Tên người chơi').click();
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
  const push = () => { g().version++; app.rooms.changed(rec); };
  const curId = g().turnOrder[g().currentTurnIndex];
  const cur = pages[g().players.findIndex((p) => p.id === curId)];
  const other = pages.find((p) => p !== cur);
  const me = () => g().players.find((p) => p.id === curId);
  const shot = (n) => cur.screenshot({ path: `${OUT}/r29-${n}.png` });
  const arm = (p, defs, kind) => p.cards.slice(0, 3).forEach((c, i) => Object.assign(c, { definitionId: defs[i], runtimePowerBonus: 0, assignment: kind === 'garrison' ? { kind, territorySlot: 0, slot: i } : { kind, slot: i } }));

  // 1. Hoa Điểu Quyển: qua lượt đối thủ rồi về lượt mình thì có 2 ô 🌸.
  const foe = () => g().players.find((p) => p.id !== curId);
  arm(me(), ['hoa-dieu-quyen', 'tam-vy-ho', 'tam-vy-ho'], 'active');
  const end = () => { g().phase = 'TURN_MANAGE'; g().pending = null; push(); };
  end();
  await cur.getByRole('button', { name: /Kết thúc lượt/ }).click();
  await cur.waitForTimeout(500);
  end();
  await other.getByRole('button', { name: /Kết thúc lượt/ }).click();
  await cur.locator('.tile .tile-bloom').first().waitFor({ timeout: 15000 });
  const blooms = g().tiles.filter((t) => t.bloom);
  assert(blooms.length === 2 && (await cur.locator('.tile.tile-spring .tile-bloom').count()) === 2, `Số ô suối tạm: ${blooms.length}`);
  assert((await other.locator('.tile .tile-bloom').count()) === 2, 'Người khác không thấy ô suối tạm');
  await cur.waitForTimeout(3000);
  await cur.locator(`[data-tile="${blooms[0].index}"]`).click();
  await cur.getByText(/Hoa Điểu Quyển của .* biến ô/).waitFor({ timeout: 8000 });
  await shot('bloom');

  // Hết lượt của chủ thẻ: 2 ô trở lại như cũ; về lượt mình lại có ô mới.
  end();
  await cur.getByRole('button', { name: /Kết thúc lượt/ }).click();
  await cur.locator('.tile .tile-bloom').first().waitFor({ state: 'detached', timeout: 15000 });
  assert(blooms.every((b) => g().tiles[b.index].type === b.bloom.was), 'Ô không trở lại sau khi hết lượt');

  // 1b. Giao tranh trực tiếp thua 1-2: người thắng không được cộng VP.
  arm(foe(), ['hoang-xuyen-chu', 'hoang-xuyen-chu', 'toa-phu'], 'active');
  arm(me(), ['toa-phu', 'toa-phu', 'nhat-hoa-phuong'], 'active');
  me().position = foe().position = 1;
  const vp0 = foe().achievementVP;
  g().phase = 'OPTIONAL_ENCOUNTER';
  push();
  await other.getByRole('button', { name: /Thách đấu/ }).first().click({ timeout: 40000 });
  await cur.getByRole('button', { name: /Chấp nhận/ }).click({ timeout: 40000 });
  for (const p of [cur, other]) await p.getByRole('button', { name: /Khóa/ }).first().click({ timeout: 40000 });
  await cur.getByText(/thua 1-2 nên người thắng không được cộng/).waitFor({ timeout: 40000 });
  await shot('close-loss-direct');
  assert(foe().achievementVP === vp0 && g().lastPvpBattle.closeKept, 'Người thắng vẫn được cộng VP');
  await cur.waitForTimeout(4000);
  end();
  await other.getByRole('button', { name: /Kết thúc lượt/ }).click({ timeout: 40000 });
  await cur.waitForTimeout(500);

  // 2. Nhật Hòa Phường trấn thủ, thua 1-2: màn kết quả nói rõ lãnh địa được giữ.
  const t = g().territories[0];
  Object.assign(t, { ownerId: foe().id, level: 2, regionId: t.regionId });
  arm(me(), ['hoang-xuyen-chu', 'hoang-xuyen-chu', 'toa-phu'], 'active');
  arm(foe(), ['toa-phu', 'toa-phu', 'nhat-hoa-phuong'], 'garrison');
  me().position = 0;
  g().rngState = rngOf(3);
  push();
  await cur.waitForTimeout(400);
  await cur.getByRole('button', { name: 'Gieo xúc xắc' }).click();
  for (const p of [cur, other]) await p.getByRole('button', { name: /Khóa/ }).first().click({ timeout: 40000 });
  await cur.getByText(/Nhật Hòa Phường giữ nguyên lãnh địa/).waitFor({ timeout: 40000 });
  await shot('close-loss');
  assert(g().territories[0].level === 2 && g().territories[0].ownerId === foe().id && g().lastPvpBattle.closeKept, 'Lãnh địa không được giữ');
  assert(errors.length === 0, errors.join('\n'));
  console.log('PASS round29');
} catch (e) {
  await pages[0].screenshot({ path: `${OUT}/r29-fail.png` }).catch(() => {});
  await pages[1]?.screenshot({ path: `${OUT}/r29-fail2.png` }).catch(() => {});
  console.error('FAIL', e.message, errors.slice(0, 5));
  process.exitCode = 1;
} finally {
  await browser.close();
  app.http.close();
  setTimeout(() => process.exit(), 300);
}
