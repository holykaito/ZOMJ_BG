// E2E đợt 25: một nút loa, kho thẻ không đè nhau, bảng tên khi triệu hồi, nhạc phát khi ẩn tab, màu thắng/thua.
// Chạy: npm run build && npm run test:e2e:round25
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from '../../apps/server/src/app.ts';
import { CARD_BY_ID, RULES, Rng } from '../../packages/game-core/src/index.ts';

const OUT = process.env.R25_OUT ?? fileURLToPath(new URL('./output/', import.meta.url));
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
    window.els = [];
    const Au = window.Audio;
    window.Audio = function (...a) { const e = new Au(...a); window.els.push(e); return e; };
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
  const shot = (n) => cur.screenshot({ path: `${OUT}/r25-${n}.png` });
  let mseq = 900;
  const mk = (definitionId) => ({ ...structuredClone(me().cards[0]), id: `r25-${mseq++}`, definitionId, assignment: { kind: 'reserve' } });

  // 1. Một nút loa duy nhất, mở bảng nhạc nền + hiệu ứng
  assert((await cur.getByRole('button', { name: /^(Âm thanh|Âm lượng)/ }).count()) === 1, 'Phải còn đúng 1 nút âm thanh');
  await cur.getByRole('button', { name: /^Âm thanh/ }).click();
  assert((await cur.getByRole('dialog', { name: 'Chỉnh âm lượng' }).getByRole('slider').count()) === 2, 'Bảng âm thanh thiếu thanh kéo');
  await shot('audio');
  await cur.keyboard.press('Escape');

  // 2. Kho 26 thẻ: không thẻ nào đè lên thẻ khác, ở máy tính và điện thoại
  const ids = [...CARD_BY_ID.keys()];
  me().cards.push(...ids.slice(0, 23).map(mk));
  push();
  for (const [w, h] of [[1440, 900], [1024, 768], [390, 844]]) {
    await cur.setViewportSize({ width: w, height: h });
    await cur.evaluate(() => [...document.querySelectorAll('button')].find((b) => /^Thức thần/.test(b.textContent.trim()) || /^Thức thần/.test(b.getAttribute('aria-label') ?? '')).click());
    const col = cur.getByRole('dialog', { name: 'Thức thần và đội hình' });
    await col.waitFor();
    await cur.waitForFunction(() => document.querySelectorAll('.collection .hand-grid .art-card').length === 26, null, { timeout: 8000 });
    const overlaps = (sel) => cur.evaluate((q) => {
      const r = [...document.querySelectorAll(q)].map((e) => e.getBoundingClientRect());
      let n = 0;
      r.forEach((a, i) => r.slice(i + 1).forEach((b) => { if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) n++; }));
      return { n, count: r.length, h: r[0]?.height };
    }, sel);
    const grid = await overlaps('.collection .hand-grid .art-card');
    assert(grid.count === 26 && grid.n === 0, `Kho ${w}px: ${grid.n} cặp thẻ đè nhau / ${grid.count} thẻ`);
    await shot(`cards-${w}`);
    await col.getByRole('tab', { name: 'Đội hình' }).click();
    const tray = await overlaps('.collection .dnd-tray .art-card');
    assert(tray.n === 0, `Đội hình ${w}px: thẻ đè nhau`);
    const slot = await overlaps('.collection .dnd-slots .art-card');
    assert(slot.h < 200, `Thẻ đội hình còn to: ${slot.h}px`);
    await shot(`team-${w}`);
    await col.getByRole('button', { name: 'Đóng', exact: true }).click();
  }
  await cur.setViewportSize({ width: 1440, height: 900 });

  // 3. Triệu hồi: bảng tên + độ hiếm dưới thẻ
  for (const id of ['toa-phu', 'yeu-cam-su', 'ngoc-tao-tien']) {
    const def = CARD_BY_ID.get(id);
    g().cardFx.push({ seq: g().cardFxSeq++, kind: 'summon', definitionId: id, toId: curId, fromId: null });
    push();
    const plate = cur.locator('.fx-reveal', { hasText: def.displayName });
    await plate.waitFor({ timeout: 15000 });
    assert((await plate.locator('.fr-rarity b').innerText()) === def.rarity, 'Sai độ hiếm trên bảng tên');
    // Máy vẽ bằng CPU chậm hơn hoạt ảnh: giữ một bản sao đứng ở giây 1,5 để chụp
    await cur.waitForFunction(() => {
      const st = document.querySelector('.fx-card-stage');
      const art = st?.querySelector('canvas.live-art');
      if (!art || art.style.opacity !== '1') return false;
      const c = st.cloneNode(true);
      c.id = 'keep';
      c.style.zIndex = '9999';
      c.querySelectorAll('canvas').forEach((x, i) => { const o = st.querySelectorAll('canvas')[i]; x.width = o.width; x.height = o.height; x.getContext('2d').drawImage(o, 0, 0); });
      st.parentElement.append(c);
      c.getAnimations({ subtree: true }).forEach((a) => { a.pause(); a.currentTime = 1500; });
      return true;
    }, null, { timeout: 3300 });
    await cur.waitForFunction(() => !document.querySelector('.fx-card-stage:not(#keep)'), null, { timeout: 8000 });
    await shot(`summon-${def.rarity}`);
    await cur.evaluate(() => document.getElementById('keep').remove());
    await cur.locator('.fx-card-stage').waitFor({ state: 'detached', timeout: 15000 });
  }

  // 4. Mở tab khác / thu nhỏ: nhạc vẫn phát; trình duyệt tự ngắt thì quay lại phát tiếp
  const hide = (v) => cur.evaluate((h) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); document.dispatchEvent(new Event('visibilitychange')); }, v);
  const audio = () => cur.evaluate(() => ({ s: window.ctxs.at(-1).state, t: window.ctxs.at(-1).currentTime, els: window.els.filter((e) => !e.paused).map((e) => e.currentTime) }));
  await hide(true);
  const a0 = await audio();
  await cur.waitForTimeout(1500);
  const a1 = await audio();
  assert(a1.s === 'running' && a1.t > a0.t && a1.els.length > 0 && a1.els.at(-1) > a0.els.at(-1), `Ẩn tab thì nhạc dừng: ${JSON.stringify([a0, a1])}`);
  await cur.evaluate(async () => { window.els.forEach((e) => e.pause()); await window.ctxs.at(-1).suspend(); });
  await hide(false);
  await cur.waitForTimeout(800);
  const a2 = await audio();
  assert(a2.s === 'running' && a2.els.length > 0, `Quay lại mà nhạc không phát tiếp: ${JSON.stringify(a2)}`);

  // 5. Yêu quái: thua thì không nhắc phần thưởng; W/L trong nhật ký có màu
  me().cards = me().cards.slice(0, 3);
  me().cards.forEach((c, i) => Object.assign(c, { definitionId: 'tam-vy-ho', assignment: { kind: 'active', slot: i } }));
  me().cards.pop();
  me().position = 1;
  g().tableRound = 14;
  g().rngState = rngOf(3);
  push();
  await cur.waitForTimeout(400);
  await cur.getByRole('button', { name: 'Gieo xúc xắc' }).click();
  await cur.getByRole('button', { name: 'Giao tranh', exact: true }).click({ timeout: 30000 });
  await cur.getByRole('button', { name: 'Bỏ qua hoạt ảnh' }).dispatchEvent('click', {}, { timeout: 20000 });
  const recap = cur.getByRole('dialog', { name: 'Kết quả Yêu quái' });
  await recap.locator('.overall').filter({ hasNotText: 'đang' }).waitFor({ timeout: 15000 });
  const res = g().lastMonsterBattle.outcome;
  const txt = await recap.locator('.bs-footer').innerText();
  assert(!/không thưởng|không mất/i.test(txt), `Còn nhắc phần thưởng khi không có: ${txt}`);
  const rgb = await recap.locator('.overall').evaluate((e) => getComputedStyle(e).color);
  assert(rgb === { WIN: 'rgb(61, 220, 132)', LOSS: 'rgb(255, 90, 77)', DRAW: 'rgb(195, 201, 214)' }[res], `Màu ${res}: ${rgb}`);
  await shot('result');
  await recap.getByRole('button', { name: /Đóng/ }).click({ timeout: 8000 }).catch(() => {});
  await cur.locator('.wlt b').first().waitFor({ state: 'attached', timeout: 15000 });
  await cur.waitForTimeout(600);
  await shot('log');
  assert(errors.length === 0, errors.join('\n'));
  console.log('PASS round25', res);
} catch (e) {
  await pages[0].screenshot({ path: `${OUT}/r25-fail.png` }).catch(() => {});
  await pages[1]?.screenshot({ path: `${OUT}/r25-fail2.png` }).catch(() => {});
  console.error('FAIL', e.message, errors.slice(0, 5));
  process.exitCode = 1;
} finally {
  await browser.close();
  app.http.close();
  setTimeout(() => process.exit(), 300);
}
