// E2E đợt 24: gặp mặt ở Linh Khố, nhạc trận từ lúc thông báo, chuyển tab vẫn phát, màn Lãnh địa gọn, chữ nổi trong thông báo nhanh,
// vùng lãnh địa chuyển động, thẻ thức thần không cong ảnh. Server thật chạy trong tiến trình.
// Chạy: npm run build && npm run test:e2e:round24
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from '../../apps/server/src/app.ts';
import { RULES, Rng } from '../../packages/game-core/src/index.ts';

const OUT = process.env.R24_OUT ?? fileURLToPath(new URL('./output/', import.meta.url));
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
    localStorage.setItem('zomj.fx', 'normal'); localStorage.setItem('zomj.live', 'full');
    window.ctxs = [];
    const AC = window.AudioContext;
    window.AudioContext = class extends AC { constructor(...a) { super(...a); window.ctxs.push(this); } };
  });
  const p = await ctx.newPage();
  p.audio = [];
  p.on('request', (r) => { const m = /audio\/(\w+)\.m4a/.exec(r.url()); if (m) p.audio.push(m[1]); });
  p.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  p.on('console', (m) => ['error', 'warning'].includes(m.type()) && /Tranh động|Ô động|Error/.test(m.text()) && errors.push(m.text()));
  await p.goto(pages.length ? `${BASE}/?room=${code}` : BASE);
  await p.getByLabel('Tên người chơi').click();
  await p.getByLabel('Tên người chơi').fill(n);
  if (!pages.length) {
    await p.getByRole('button', { name: 'Tạo phòng mới' }).click();
    code = (await p.locator('.room-code').textContent()).trim();
    assert(p.audio.includes('lobby'), 'Sảnh chờ không phát nhạc lobby');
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
  await cur.waitForTimeout(1500);
  assert(cur.audio.includes('calm'), 'Trong trận không phát nhạc nền');

  const music = (p) => p.evaluate(() => document.documentElement.dataset.music);
  const roll = async (p, n) => {
    g().rngState = rngOf(n);
    push();
    await p.waitForTimeout(400);
    await p.getByRole('button', { name: 'Gieo xúc xắc' }).click();
  };

  // Đội không có thẻ chỉnh xúc xắc để lần gieo đi thẳng
  g().players.forEach((p) => p.cards.forEach((c, i) => (c.definitionId = ['bat-nha', 'tam-vy-ho', 'tuyet-nu'][i % 3])));
  push();

  // 1. Vùng lãnh địa: ảnh trong bàn cờ chuyển động
  const zones = () => cur.evaluate(() => [...document.querySelectorAll('.zone canvas.live-art')].map((c) => ({ on: c.style.opacity, d: [...c.getContext('2d').getImageData(0, 0, c.width, c.height).data] })));
  await cur.waitForFunction(() => { const c = [...document.querySelectorAll('.zone canvas.live-art')]; return c.length === 4 && c.every((x) => x.style.opacity === '1'); }, null, { timeout: 20000 });
  const a = await zones();
  await cur.waitForTimeout(700);
  const b = await zones();
  a.forEach((z, k) => {
    let n = 0;
    for (let i = 0; i < z.d.length; i += 4) if (Math.abs(z.d[i] - b[k].d[i]) + Math.abs(z.d[i + 1] - b[k].d[i + 1]) + Math.abs(z.d[i + 2] - b[k].d[i + 2]) > 18) n++;
    const pc = Math.round((n / (z.d.length / 4)) * 100);
    console.log(`Vùng ${k}: ${pc}% điểm ảnh thay đổi`);
    assert(pc >= 1, `Vùng ${k} gần như đứng yên`);
  });

  // 2. Màn Lãnh địa: 2 lãnh địa, tab, chạm thẻ là vào ô trống
  g().territories.slice(0, 2).forEach((t, i) => Object.assign(t, { ownerId: curId, level: i + 1 }));
  me().cards.push(...['thanh-co', 'bi-ngan-hoa', 'luong-dien-phat', 'tuyet-nu'].map((definitionId, i) => ({ ...structuredClone(me().cards[0]), id: `e2e-${i}`, definitionId, assignment: { kind: 'reserve' } })));
  push();
  await cur.getByRole('button', { name: /^Lãnh địa/ }).first().click();
  const dlg = cur.getByRole('dialog', { name: 'Quản lý lãnh địa' });
  await dlg.waitFor();
  assert((await dlg.getByRole('tab').count()) === 2, 'Thiếu tab lãnh địa');
  assert(!/Chạm thẻ bên dưới|Kéo thẻ/.test(await dlg.innerText()), 'Còn chữ hướng dẫn ở ô trống');
  await dlg.getByRole('tab').nth(1).click();
  await dlg.locator('.dnd-tray .art-card').first().click();
  await dlg.locator('.dnd-slot.filled').first().waitFor({ timeout: 5000 });
  await cur.waitForTimeout(600);
  await cur.screenshot({ path: `${OUT}/r24-territory.png` });
  await dlg.getByRole('button', { name: 'Đóng' }).click();

  // 3. Thẻ hai hệ khi rê chuột
  await cur.getByRole('button', { name: /^Thức thần/ }).first().click();
  const card = cur.locator('.art-card', { hasText: 'Thanh Cơ' }).first();
  await card.hover();
  await card.locator('canvas.live-art').waitFor({ state: 'attached', timeout: 4000 });
  await cur.waitForFunction(() => document.querySelector('.art-card canvas.live-art')?.style.opacity === '1', null, { timeout: 10000 });
  await cur.waitForTimeout(900);
  await cur.screenshot({ path: `${OUT}/r24-hover.png` });
  await cur.keyboard.press('Escape');
  await cur.waitForTimeout(300);
  if (await cur.locator('.modal-backdrop').count()) await cur.getByRole('button', { name: /Đóng/ }).first().click();

  // 3b. Thông báo nhanh: tên người chơi, thức thần, độ hiếm, vùng, số linh thạch đều nổi
  const say = async (text, sel, file) => {
    g().log.push({ seq: Math.max(...g().log.map((l) => l.seq)) + 1, round: 1, text, playerId: curId });
    push();
    await cur.locator(`.flow-banner.note ${sel[0]}`).first().waitFor({ timeout: 8000 });
    const has = await cur.evaluate((q) => q.every((x) => document.querySelector(`.flow-banner.note ${x}`)), sel);
    assert(has, `Thông báo nhanh thiếu chữ nổi: ${sel}`);
    // Máy vẽ chậm hơn thời gian hiện thông báo: chụp bản sao đứng yên
    await cur.evaluate(() => {
      const d = document.createElement('div');
      d.id = 'keep';
      d.className = 'flow-banners';
      d.append(document.querySelector('.flow-banner.note').cloneNode(true));
      d.firstChild.style.animation = 'none';
      document.body.append(d);
    });
    await cur.locator('#keep .flow-banner').screenshot({ path: `${OUT}/${file}.png` });
    await cur.evaluate(() => document.getElementById('keep').remove());
  };
  await say(`${me().name} triệu hồi được Ngọc Tảo Tiền (SSR).`, ['.hl-card.r-SSR', '.hl-rar.r-SSR', '.log-name'], 'r24-note1');
  await say(`${me().name} mua Minh Phủ, trả 200 linh thạch.`, ['.hl-region', '.log-name', '.hl-num'], 'r24-note2');

  // 4. Linh Khố: xử lý ô xong vẫn được gặp mặt; thách đấu → cả hai có nhạc trận
  const foe = () => g().players.find((p) => p.id !== curId);
  me().position = 5;
  foe().position = 9;
  await roll(cur, 4);
  await cur.getByRole('button', { name: /Gửi 100\b/ }).first().click({ timeout: 20000 });
  const meet = cur.getByRole('dialog', { name: 'Gặp mặt người chơi' });
  await meet.waitFor({ timeout: 15000 });
  await cur.screenshot({ path: `${OUT}/r24-meet.png` });
  await meet.getByRole('button', { name: 'Thách đấu' }).click();
  await other.waitForFunction(() => document.documentElement.dataset.music === 'battle', null, { timeout: 8000 });
  await cur.waitForFunction(() => document.documentElement.dataset.music === 'battle', null, { timeout: 8000 });
  await other.screenshot({ path: `${OUT}/r24-challenged.png` });
  await other.getByRole('button', { name: /Từ chối/ }).click();
  await cur.locator('.flow-banner.note .log-name').first().waitFor({ timeout: 15000 });
  await cur.screenshot({ path: `${OUT}/r24-note.png` });
  await cur.waitForFunction(() => document.documentElement.dataset.music === 'calm', null, { timeout: 8000 });

  // 5. Chuyển tab: âm thanh vẫn phát (đợt 25, thay luật đợt 24)
  const hide = (v) => cur.evaluate((h) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') }); document.dispatchEvent(new Event('visibilitychange')); }, v);
  const states = () => cur.evaluate(() => window.ctxs.map((c) => c.state));
  await hide(true);
  await cur.waitForTimeout(700);
  assert((await states()).some((s) => s === 'running') && (await cur.evaluate(() => document.documentElement.dataset.music)) === 'calm', 'Chuyển tab thì mất nhạc');
  await hide(false);
  await cur.waitForTimeout(700);
  assert((await states()).some((s) => s === 'running'), 'Quay lại tab mà không có âm thanh');

  // 6. Boss: nhạc từ lúc popup, giữ tới hết trận, ở cả hai người
  await cur.getByRole('button', { name: 'Kết thúc lượt' }).click();
  await other.waitForTimeout(3200);
  foe().position = 4;
  await roll(other, 3);
  await other.locator('.flow-pop.arrive').waitFor({ timeout: 15000 });
  await other.waitForTimeout(500);
  assert((await music(other)) === 'boss' && (await music(cur)) === 'boss', `Popup Boss chưa đổi nhạc: ${await music(other)} / ${await music(cur)}`);
  await other.screenshot({ path: `${OUT}/r24-boss-popup.png` });
  const fight = other.getByRole('button', { name: 'Đánh Boss', exact: true });
  await fight.waitFor({ timeout: 25000 });
  assert((await music(other)) === 'boss', 'Màn xếp đội Boss mất nhạc');
  await fight.dispatchEvent('click'); // nút phập phồng: khi vẽ bằng CPU, click thường chờ "đứng yên" tới hết giờ
  await other.locator('.bs').waitFor({ timeout: 20000 });
  await other.waitForTimeout(1500);
  assert((await music(other)) === 'boss', 'Giao tranh Boss không có nhạc');
  assert(errors.length === 0, errors.join('\n'));
  console.log('PASS round24');
} catch (e) {
  await pages[0].screenshot({ path: `${OUT}/r24-fail.png` }).catch(() => {});
  await pages[1]?.screenshot({ path: `${OUT}/r24-fail2.png` }).catch(() => {});
  console.error('FAIL', e.message, errors.slice(0, 5));
  process.exitCode = 1;
} finally {
  await browser.close();
  app.http.close();
  setTimeout(() => process.exit(), 300);
}
