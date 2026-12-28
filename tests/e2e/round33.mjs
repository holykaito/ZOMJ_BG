// E2E đợt 33: phá lãnh địa cấp 1 về cấp 0 (vẫn của chủ cũ), thắng cấp 0 thì chiếm, chưa nâng cấp được trong lượt chiếm.
// Chạy: npm run build && npm run test:e2e:round33
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from '../../apps/server/src/app.ts';
import { CARD_BY_ID, RULES, Rng } from '../../packages/game-core/src/index.ts';

const OUT = process.env.R33_OUT ?? fileURLToPath(new URL('./output/', import.meta.url));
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
let cur;
try {
  await pages[0].getByRole('button', { name: 'Bắt đầu trận' }).click();
  for (const p of pages) await p.locator('.board').waitFor({ timeout: 40000 });
  const rec = app.rooms.rooms.get(code);
  const g = () => app.rooms.getGame(code);
  const push = () => { g().version++; app.rooms.changed(rec); };
  const curId = g().turnOrder[g().currentTurnIndex];
  cur = pages[g().players.findIndex((p) => p.id === curId)];
  const other = pages.find((p) => p !== cur);
  const me = () => g().players.find((p) => p.id === curId);
  const shot = (n) => cur.screenshot({ path: `${OUT}/r33-${n}.png` });
  const arm = (p, defs, kind) => p.cards.slice(0, 3).forEach((c, i) => Object.assign(c, { definitionId: defs[i], runtimePowerBonus: 0, assignment: kind === 'garrison' ? { kind, territorySlot: 0, slot: i } : { kind, slot: i } }));

  const foe = () => g().players.find((p) => p.id !== curId);
  arm(me(), ['hoang-xuyen-chu', 'hoang-xuyen-chu', 'hoang-xuyen-chu'], 'active');
  const raid = async (level) => {
    const s = g();
    Object.assign(s.territories[0], { ownerId: foe().id, level });
    foe().cards.forEach((c) => (c.assignment = { kind: 'reserve' }));
    s.rngState = rngOf(3);
    me().position = 0;
    me().coins = 1000;
    s.phase = 'WAIT_ROLL';
    s.pending = null;
    s.battleUsed = false;
    push();
    await cur.getByRole('button', { name: /Gieo/ }).first().click();
  };
  // Đóng màn kết quả trận (nếu còn) để xem bàn cờ.
  const closeRecap = async () => { for (let i = 0; i < 40; i++) { const b = cur.getByRole('button', { name: /^(Đóng|Tiếp tục|Bỏ qua hoạt ảnh)/ }).first(); if (await b.isVisible().catch(() => false)) await b.click().catch(() => {}); await cur.waitForTimeout(400); if (i > 12 && !(await cur.locator('.modal-backdrop').count())) return; if (await cur.getByRole('button', { name: /^Tiếp quản/ }).count()) return; } };

  await raid(1);
  await cur.getByText(/hạ từ cấp 1 xuống cấp 0/).first().waitFor({ timeout: 40000 });
  await cur.waitForTimeout(1500);
  await shot('1-ket-qua');
  assert(g().territories[0].level === 0 && g().territories[0].ownerId === foe().id, 'cấp 1 thua phải về cấp 0, giữ chủ');
  await closeRecap();
  await cur.locator('[data-tile="3"]').click();
  await cur.locator('.lv-ladder').waitFor();
  assert((await cur.locator('.lv-ladder li').count()) === 4, 'thang cấp phải có 4 mức');
  assert(/0.*1.*3.*5/s.test((await cur.locator('.lv-ladder li span:last-child').allTextContents()).join('|')), 'VP phải là 0/1/3/5');
  await cur.waitForTimeout(500);
  await shot('2-cap-0');

  await raid(0);
  await closeRecap();
  const take = cur.getByRole('button', { name: /^Tiếp quản/ });
  await take.waitFor({ timeout: 40000 });
  await shot('3-tiep-quan');
  await take.click();
  await cur.waitForTimeout(6000);
  assert(g().territories[0].level === 1 && g().territories[0].ownerId === curId, 'chiếm phải thành cấp 1');
  g().phase = 'TURN_MANAGE'; g().pending = null; push();
  await cur.getByRole('button', { name: /^Lãnh địa/ }).first().click();
  await cur.getByText('Vừa sở hữu, lượt sau mới nâng cấp được').waitFor();
  assert(await cur.getByRole('button', { name: /Nâng cấp lên cấp 2/ }).isDisabled(), 'nút nâng cấp phải khóa');
  await shot('4-chua-nang-cap');
  assert(!errors.length, errors.join('\n'));
  console.log('E2E round33 PASS');
} catch (e) {
  await (cur ?? pages[0]).screenshot({ path: `${OUT}/r33-loi.png` });
  throw e;
} finally {
  await browser.close();
  app.http.close();
}
process.exit(0);
