// E2E tranh lá sự kiện: 2 trình duyệt, rút vài lá sự kiện; popup, hộp chọn, bảng "Lá vừa rút".
// Chạy: npm run build && npm run test:e2e:event-art
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from '../../apps/server/src/app.ts';
import { RULES, Rng } from '../../packages/game-core/src/index.ts';

const OUT = process.env.EVA_OUT ?? fileURLToPath(new URL('./output/', import.meta.url));
mkdirSync(OUT, { recursive: true });
RULES.maxActionSeconds = 240;
const app = createApp({ dbPath: ':memory:', pacing: false, pickMs: 0 });
await new Promise((r) => app.http.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${app.http.address().port}`;
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH ?? '/opt/pw-browsers/chromium' });
const errors = [];
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };
const rngOf = (n) => { for (let s = 1; ; s++) if (new Rng(s).die(6) === n) return s; };
const pages = [];
let code;
for (const n of ['An', 'Binh']) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: Number(process.env.EVA_SCALE ?? 1) });
  await ctx.addInitScript(() => { localStorage.setItem('zomj.fx', 'normal'); localStorage.setItem('zomj.live', 'off'); });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  p.on('response', (r) => r.status() === 404 && errors.push(`404 ${r.url()}`));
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
  const push = () => { g().version++; app.rooms.changed(rec); };
  const plain = ['tam-vy-ho', 'tam-vy-ho', 'tam-vy-ho'];
  for (const id of ['EVT19', 'EVT33', 'EVT35', 'EVT01']) {
    const s = g();
    const curId = s.turnOrder[s.currentTurnIndex];
    const at = s.players.findIndex((p) => p.id === curId);
    const cur = pages[at], other = pages[1 - at], me = s.players[at];
    for (const pl of s.players) { pl.position = 26; pl.cards.slice(0, 3).forEach((c, i) => Object.assign(c, { definitionId: plain[i], assignment: { kind: 'active', slot: i } })); }
    const tile = s.tiles.find((t) => t.type === 'event' && t.index >= 3).index;
    me.position = tile - 3;
    if (id === 'EVT33') s.territories.forEach((t) => Object.assign(t, { ownerId: s.players[1 - at].id, level: 1 }));
    s.eventDeck.drawPile = [id, ...s.eventDeck.drawPile.filter((x) => x !== id)];
    s.phase = 'WAIT_ROLL'; s.pending = null; s.rngState = rngOf(3);
    push();
    await cur.getByRole('button', { name: /Gieo/ }).first().click({ timeout: 20000 });
    if (id === 'EVT33') {
      // Lá phải chọn mục tiêu: hộp chọn (có tranh) hiện trước, popup hiện sau khi chọn.
      await cur.locator('.event-choice-art').waitFor({ timeout: 20000 });
      await cur.screenshot({ path: `${OUT}/eva-${id}-choose.png` });
      await cur.locator('.boss-modal .modal-actions button').first().click();
    }
    for (const [p, who] of [[cur, 'cur'], [other, 'other']]) {
      const img = p.locator('.flow-pop.event .fp-art img').first();
      await img.waitFor({ timeout: 20000 });
      const src = await img.getAttribute('src');
      assert(src.includes(`/events/${id}.webp`), `${id} (${who}): sai ảnh ${src}`);
      assert(await img.evaluate(async (i) => { await i.decode(); return i.naturalWidth > 0; }), `${id}: ảnh không tải được`);
    }
    await cur.waitForTimeout(500);
    await cur.screenshot({ path: `${OUT}/eva-${id}.png` });
    if (id === 'EVT19') {
      await cur.setViewportSize({ width: 390, height: 844 });
      await cur.waitForTimeout(300);
      await cur.screenshot({ path: `${OUT}/eva-${id}-390.png` });
      await cur.setViewportSize({ width: 1440, height: 900 });
    }
    await cur.locator('.flow-pop').first().waitFor({ state: 'detached', timeout: 20000 });
    if (id === 'EVT01') {
      await cur.getByRole('button', { name: /Xem sự kiện đang hoạt động/ }).first().click();
      const n = await cur.locator('.ev-recent .ev-card-art').count();
      assert(n > 0, 'Bảng Lá vừa rút không có tranh');
      await cur.locator('.ev-recent').scrollIntoViewIfNeeded();
      await cur.waitForTimeout(500);
      await cur.screenshot({ path: `${OUT}/eva-recent.png` });
      break;
    }
    // Sang lượt người kế
    g().phase = 'TURN_MANAGE'; g().pending = null; push();
    await cur.getByRole('button', { name: /Kết thúc lượt/ }).click({ timeout: 20000 });
    await cur.waitForTimeout(3000);
  }
  assert(!errors.length, errors.join('\n'));
  console.log('E2E tranh lá sự kiện PASS');
} catch (e) {
  for (const [i, p] of pages.entries()) await p.screenshot({ path: `${OUT}/eva-fail-${i}.png` });
  console.error('FAIL', e.message, errors);
  process.exitCode = 1;
} finally {
  await browser.close();
  app.http.close();
  setTimeout(() => process.exit(), 500);
}
